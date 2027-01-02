import { sql } from "drizzle-orm";
import type {
  PharmacologyIdentityClassification,
  PharmacologyIngestionInconsistency,
  PharmacologyMatchConfidence,
  PharmacologyNameHistoryEntry,
  PharmacologyQuarantineStatus,
  PharmacologyRegulatoryHistoryEntry,
} from "@/db/schema/pharmacology";

// ============================================================================
// F-04 — Reconciliacao rigorosa ANVISA 9 digitos x CMED x DCB
// Regra central: na duvida, NAO confirmar. Nunca usar firstSubToken ou campo vazio.
// ============================================================================

const PHARMACEUTICAL_SALT_AND_FORM_STOPWORDS = new Set<string>([
  "acido",
  "acetato",
  "anidra",
  "anidro",
  "besilato",
  "benzoato",
  "bicarbonato",
  "bissulfato",
  "bitartarato",
  "brometo",
  "bromidrato",
  "calcica",
  "calcico",
  "carbonato",
  "citrato",
  "cloreto",
  "cloridrato",
  "da",
  "das",
  "de",
  "diacetato",
  "dicloridrato",
  "diidratada",
  "diidratado",
  "dihidratada",
  "dihidratado",
  "dinitrato",
  "dipropionato",
  "dissodica",
  "dissodico",
  "do",
  "dos",
  "embonato",
  "estolato",
  "etilsuccinato",
  "fosfato",
  "fumarato",
  "furoato",
  "gliconato",
  "gluconato",
  "hemifumarato",
  "hemitartarato",
  "hexaidratada",
  "hexaidratado",
  "hexahidratada",
  "hexahidratado",
  "hiclato",
  "hidratada",
  "hidratado",
  "hidrobrometo",
  "hidrocloreto",
  "hidroxido",
  "iodeto",
  "lactato",
  "magnesio",
  "maleato",
  "mesilato",
  "monocloridrato",
  "monoidratada",
  "monoidratado",
  "monohidratada",
  "monohidratado",
  "mononitrato",
  "nitrato",
  "oxalato",
  "palmitato",
  "pamoato",
  "pentaidratada",
  "pentaidratado",
  "pentahidratada",
  "pentahidratado",
  "pivalato",
  "potassica",
  "potassico",
  "propionato",
  "sesquiidratado",
  "sesquiidratada",
  "sesquihidratado",
  "sesquihidratada",
  "sodica",
  "sodico",
  "succinato",
  "sulfato",
  "tartarato",
  "tosilato",
  "triidratada",
  "triidratado",
  "trihidratada",
  "trihidratado",
  "valerato",
]);

function normalizeTextBasic(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+/.,;()\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Decompoe uma declaracao de substancia (simples ou associacao) em componentes individuais
 * normalizados, preservando sal/forma quimica para comparacao exata.
 */
export function decomposeSubstanceComponents(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const cleaned = raw
    .replace(/\(port\.?\s*344\/98[^)]*\)/gi, " ")
    .trim();
  if (!cleaned) return [];

  // Em CMED associacoes usam ';'; na ANVISA Dados Abertos usam ',' ou '+' ou ';'.
  const parts = cleaned
    .split(/[;+,]+/)
    .map((part) => normalizeTextBasic(part).replace(/-/g, " ").replace(/\s+/g, " ").trim())
    .filter((part) => part.length > 0);

  return Array.from(new Set(parts)).sort();
}

/**
 * Extrai a assinatura do radical molecular ativo removendo exclusivamente stopwords
 * conhecidas de sais, esteres, hidratos e preposicoes.
 * NUNCA usa apenas o primeiro token.
 */
export function extractActiveMoietySignature(normalizedComponent: string): string {
  const collapsedHydrates = normalizedComponent
    .replace(/-/g, " ")
    .replace(
      /\b(mono|di|tri|tetra|penta|hexa|hepta|sesqui|hemi)\s+(hidratad[ao])\b/g,
      "$1$2",
    );
  const tokens = collapsedHydrates
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !PHARMACEUTICAL_SALT_AND_FORM_STOPWORDS.has(t));

  return tokens.sort().join(" ").trim();
}

export type AnvisaCmedAgreementStatus =
  | "exact_match"
  | "missing_anvisa_active_ingredient"
  | "salt_or_form_divergence"
  | "substance_conflict"
  | "dcb_anvisa_conflict";

export interface AnvisaCmedAgreementResult {
  readonly status: AnvisaCmedAgreementStatus;
  readonly matchConfidence: PharmacologyMatchConfidence;
  readonly quarantineStatus: PharmacologyQuarantineStatus;
  readonly reason: string | null;
  readonly inconsistencyCode: string | null;
}

export interface DcbLookupLike {
  readonly dcbCode: string;
  readonly dcbName: string;
}

/**
 * Avalia concordancia entre CMED (SUBSTANCIA), ANVISA Dados Abertos (PRINCIPIO_ATIVO)
 * e, quando disponivel, a Lista Consolidada Oficial da DCB.
 *
 * Regras inegociaveis (F-04):
 * 1. Campo PRINCIPIO_ATIVO vazio/insuficiente -> NUNCA confirmar (unconfirmed + quarantined).
 * 2. Nunca usar firstSubToken (ex.: "cloridrato") como prova de identidade.
 * 3. Associacoes exigem correspondencia de TODOS os componentes.
 * 4. Divergencia de sal/ester/hidrato com mesmo radical ativo -> probable_text_match + quarantined
 *    (nao promover automaticamente a confirmacao oficial).
 * 5. Substancias distintas -> conflicting + quarantined.
 */
export function evaluateAnvisaCmedSubstanceAgreement(params: {
  readonly reg9: string;
  readonly cmedRawSubstance: string;
  readonly anvisaRawActiveIngredient: string | null | undefined;
  readonly anvisaProductName: string;
  readonly holderName: string;
  readonly officialDcbIndex?: ReadonlyMap<string, DcbLookupLike>;
}): AnvisaCmedAgreementResult {
  const cmedComponents = decomposeSubstanceComponents(params.cmedRawSubstance);
  const anvisaComponents = decomposeSubstanceComponents(params.anvisaRawActiveIngredient);

  if (anvisaComponents.length === 0 || anvisaComponents.every((c) => c.length < 2)) {
    return {
      status: "missing_anvisa_active_ingredient",
      matchConfidence: "unconfirmed",
      quarantineStatus: "quarantined",
      inconsistencyCode: "ANVISA_EMPTY_ACTIVE_INGREDIENT",
      reason: `Campo PRINCIPIO_ATIVO vazio ou insuficiente no registro ANVISA ${params.reg9} para "${params.cmedRawSubstance}" (produto ANVISA="${params.anvisaProductName}", titular="${params.holderName}"). Mantido em quarentena (na dúvida, não confirmar).`,
    };
  }

  if (cmedComponents.length === 0) {
    return {
      status: "substance_conflict",
      matchConfidence: "conflicting",
      quarantineStatus: "quarantined",
      inconsistencyCode: "CMED_EMPTY_SUBSTANCE",
      reason: `Substância CMED insuficiente no registro ANVISA ${params.reg9}.`,
    };
  }

  // Se houver DCB oficial fornecida, verifica se a substancia CMED consta na DCB e se ha divergencia com ANVISA
  const joinedCmedNorm = cmedComponents.join(" + ");
  const joinedAnvisaNorm = anvisaComponents.join(" + ");
  const exactComponentMatch =
    cmedComponents.length === anvisaComponents.length &&
    cmedComponents.every((comp, idx) => comp === anvisaComponents[idx]);

  if (exactComponentMatch) {
    return {
      status: "exact_match",
      matchConfidence: "official_id_confirmed",
      quarantineStatus: "none",
      inconsistencyCode: null,
      reason: null,
    };
  }

  // Extrai assinatura de radicais moleculares ativos de cada componente
  const cmedMoieties = cmedComponents
    .map(extractActiveMoietySignature)
    .filter((m) => m.length >= 2)
    .sort();
  const anvisaMoieties = anvisaComponents
    .map(extractActiveMoietySignature)
    .filter((m) => m.length >= 2)
    .sort();

  const sameMoietySet =
    cmedComponents.length === anvisaComponents.length &&
    cmedMoieties.length === cmedComponents.length &&
    anvisaMoieties.length === anvisaComponents.length &&
    cmedMoieties.every((m, idx) => m === anvisaMoieties[idx]);

  if (sameMoietySet) {
    const cmedDcb = params.officialDcbIndex?.get(joinedCmedNorm) ?? null;
    const anvisaDcb = params.officialDcbIndex?.get(joinedAnvisaNorm) ?? null;
    if (cmedDcb && anvisaDcb && cmedDcb.dcbCode !== anvisaDcb.dcbCode) {
      return {
        status: "dcb_anvisa_conflict",
        matchConfidence: "conflicting",
        quarantineStatus: "quarantined",
        inconsistencyCode: "DCB_ANVISA_CODE_CONFLICT",
        reason: `Conflito entre códigos DCB no registro ANVISA ${params.reg9}: CMED="${params.cmedRawSubstance}" (DCB ${cmedDcb.dcbCode}) vs ANVISA="${params.anvisaRawActiveIngredient}" (DCB ${anvisaDcb.dcbCode}). Mantido em quarentena.`,
      };
    }

    return {
      status: "salt_or_form_divergence",
      matchConfidence: "probable_text_match",
      quarantineStatus: "quarantined",
      inconsistencyCode: "SALT_OR_FORM_DIVERGENCE_ANVISA_CMED",
      reason: `Divergência de sal/éster/hidrato no registro ANVISA ${params.reg9}: CMED informa "${params.cmedRawSubstance}", enquanto ANVISA Dados Abertos informa "${params.anvisaRawActiveIngredient}" (mesmo radical ativo, produto ANVISA="${params.anvisaProductName}"). Mantido em quarentena para revisão farmacêutica.`,
    };
  }

  return {
    status: "substance_conflict",
    matchConfidence: "conflicting",
    quarantineStatus: "quarantined",
    inconsistencyCode: "SUBSTANCE_CONFLICT_ANVISA_CMED",
    reason: `Divergência documental no registro ANVISA ${params.reg9}: CMED informa "${params.cmedRawSubstance}", enquanto ANVISA Dados Abertos informa "${params.anvisaRawActiveIngredient}" (produto ANVISA="${params.anvisaProductName}", titular="${params.holderName}").`,
  };
}

// ============================================================================
// F-02 & F-08 — Merge idempotente, preservacao de decisoes humanas/DCB e historicos
// ============================================================================

export interface ExistingIngredientSnapshot {
  readonly id: string;
  readonly slug: string;
  readonly normalizedName: string;
  readonly displayName: string;
  readonly dcbName: string | null;
  readonly dcbCode: string | null;
  readonly matchConfidence: string;
  readonly identityClassification: PharmacologyIdentityClassification;
  readonly identityVerificationMethod: string | null;
  readonly identitySourceVersion: string | null;
  readonly identityVerifiedAt: Date | null;
  readonly nameHistory: readonly PharmacologyNameHistoryEntry[];
}

export interface IncomingIngredientSnapshot {
  readonly displayName: string;
  readonly dcbName: string | null;
  readonly dcbCode: string | null;
  readonly matchConfidence: PharmacologyMatchConfidence;
  readonly identityClassification: PharmacologyIdentityClassification;
  readonly identityVerificationMethod: string;
  readonly identitySourceVersion: string;
}

export interface MergedIngredientResult {
  readonly displayName: string;
  readonly dcbName: string | null;
  readonly dcbCode: string | null;
  readonly matchConfidence: string;
  readonly identityClassification: PharmacologyIdentityClassification;
  readonly identityVerificationMethod: string | null;
  readonly identitySourceVersion: string | null;
  readonly identityVerifiedAt: Date | null;
  readonly nameHistory: readonly PharmacologyNameHistoryEntry[];
  readonly changed: boolean;
  readonly historyAppended: boolean;
  readonly dcbDivergence: PharmacologyIngestionInconsistency | null;
}

const IDENTITY_AUTHORITY_RANK: Record<PharmacologyIdentityClassification, number> = {
  official_dcb_confirmed: 6,
  official_rename_name: 5,
  official_anvisa_name: 4,
  documentary_match: 3,
  probable_match: 2,
  unverified: 1,
  conflicting: 0,
};

const CONFIDENCE_AUTHORITY_RANK: Record<string, number> = {
  official_id_confirmed: 4,
  strong_documentary_match: 3,
  probable_text_match: 2,
  unconfirmed: 1,
  conflicting: 0,
};

export function mergeIngredientStateForIngestion(params: {
  readonly existing: ExistingIngredientSnapshot | null;
  readonly incoming: IncomingIngredientSnapshot;
  readonly hasDcbFile: boolean;
  readonly runId: string;
  readonly sourceName: string;
  readonly referenceDate: string | null;
  readonly recordedAtIso: string;
}): MergedIngredientResult {
  const { existing, incoming, hasDcbFile, runId, sourceName, referenceDate, recordedAtIso } =
    params;

  if (!existing) {
    return {
      displayName: incoming.displayName,
      dcbName: incoming.dcbName,
      dcbCode: incoming.dcbCode,
      matchConfidence: incoming.matchConfidence,
      identityClassification: incoming.identityClassification,
      identityVerificationMethod: incoming.identityVerificationMethod,
      identitySourceVersion: incoming.identitySourceVersion,
      identityVerifiedAt: new Date(recordedAtIso),
      nameHistory: [],
      changed: true,
      historyAppended: false,
      dcbDivergence: null,
    };
  }

  let dcbName = incoming.dcbName;
  let dcbCode = incoming.dcbCode;
  let identityClassification = incoming.identityClassification;
  let identityVerificationMethod: string | null = incoming.identityVerificationMethod;
  let identitySourceVersion: string | null = incoming.identitySourceVersion;
  let identityVerifiedAt: Date | null = existing.identityVerifiedAt;
  let matchConfidence: string = incoming.matchConfidence;
  let dcbDivergence: PharmacologyIngestionInconsistency | null = null;

  // F-02C: Execucao sem --dcb-csv JAMAIS apaga official_dcb_confirmed nem dcb_code/dcb_name
  if (!hasDcbFile) {
    if (existing.identityClassification === "official_dcb_confirmed") {
      identityClassification = existing.identityClassification;
      identityVerificationMethod = existing.identityVerificationMethod;
      identitySourceVersion = existing.identitySourceVersion;
      identityVerifiedAt = existing.identityVerifiedAt;
    }
    if (existing.dcbCode && !dcbCode) {
      dcbCode = existing.dcbCode;
    }
    if (existing.dcbName && !dcbName) {
      dcbName = existing.dcbName;
    }
  } else if (existing.identityClassification === "official_dcb_confirmed") {
    // F-02C: Com novo arquivo DCB, se divergir ou desaparecer, NAO apagar silenciosamente
    const codeChanged =
      existing.dcbCode !== null && incoming.dcbCode !== existing.dcbCode;
    const nameChanged =
      existing.dcbName !== null && incoming.dcbName !== existing.dcbName;
    if (incoming.identityClassification !== "official_dcb_confirmed" || codeChanged || nameChanged) {
      dcbDivergence = {
        code: "DCB_CONFIRMATION_DIVERGENCE",
        severity: "warning",
        message: `Divergência DCB em "${existing.displayName}": confirmação anterior (${existing.dcbCode ?? "sem código"} / ${existing.dcbName ?? "sem nome"}) difere do novo arquivo DCB (${incoming.dcbCode ?? "ausente"} / ${incoming.dcbName ?? "ausente"}). Decisão anterior preservada para revisão humana.`,
        sampleRowRef: existing.normalizedName,
      };
      identityClassification = existing.identityClassification;
      identityVerificationMethod = existing.identityVerificationMethod;
      identitySourceVersion = existing.identitySourceVersion;
      identityVerifiedAt = existing.identityVerifiedAt;
      dcbCode = existing.dcbCode;
      dcbName = existing.dcbName;
    }
  }

  // Nao rebaixar silenciosamente autoridade ja confirmada de identidade (ex.: rename -> probable)
  if (
    IDENTITY_AUTHORITY_RANK[existing.identityClassification] >
      IDENTITY_AUTHORITY_RANK[identityClassification] &&
    existing.identityClassification !== "conflicting"
  ) {
    identityClassification = existing.identityClassification;
    identityVerificationMethod = existing.identityVerificationMethod;
    identitySourceVersion = existing.identitySourceVersion;
    identityVerifiedAt = existing.identityVerifiedAt;
  }

  // Nao rebaixar silenciosamente matchConfidence confirmado
  if (
    (CONFIDENCE_AUTHORITY_RANK[existing.matchConfidence] ?? 0) >
    (CONFIDENCE_AUTHORITY_RANK[matchConfidence] ?? 0)
  ) {
    matchConfidence = existing.matchConfidence;
  }

  // Comparar campos rastreaveis para F-08 (name_history)
  const trackedPairs: readonly [string, string | null, string | null][] = [
    ["displayName", existing.displayName, incoming.displayName],
    ["dcbName", existing.dcbName, dcbName],
    ["dcbCode", existing.dcbCode, dcbCode],
    ["identityClassification", existing.identityClassification, identityClassification],
    ["matchConfidence", existing.matchConfidence, matchConfidence],
  ];

  const changedFields: string[] = [];
  const previousValues: Record<string, string | number | boolean | null> = {};
  const newValues: Record<string, string | number | boolean | null> = {};

  for (const [field, prevVal, nextVal] of trackedPairs) {
    if (prevVal !== nextVal) {
      changedFields.push(field);
      previousValues[field] = prevVal;
      newValues[field] = nextVal;
    }
  }

  const nextHistory = [...(existing.nameHistory ?? [])];
  let historyAppended = false;

  if (changedFields.length > 0) {
    identityVerifiedAt = new Date(recordedAtIso);
    const candidateEntry: PharmacologyNameHistoryEntry = {
      previousName: existing.displayName,
      newName: incoming.displayName,
      changedFields,
      previousValues,
      newValues,
      source: sourceName,
      referenceDate,
      runId,
      recordedAt: recordedAtIso,
      origin:
        changedFields.length === 1 && changedFields[0] === "displayName"
          ? "source_raw"
          : "system_reconciliation",
      reason: `Alteração detectada na ingestão (${changedFields.join(", ")})`,
    };
    const isDuplicateEntry = nextHistory.some(
      (entry) =>
        entry.runId === candidateEntry.runId &&
        entry.previousName === candidateEntry.previousName &&
        entry.newName === candidateEntry.newName &&
        JSON.stringify(entry.changedFields ?? []) ===
          JSON.stringify(candidateEntry.changedFields ?? []) &&
        JSON.stringify(entry.newValues ?? {}) ===
          JSON.stringify(candidateEntry.newValues ?? {}),
    );
    if (!isDuplicateEntry) {
      nextHistory.push(candidateEntry);
      historyAppended = true;
    }
  } else if (dcbDivergence) {
    // Registra divergencia DCB apenas se nao duplicar evento existente
    const isDuplicateDivergence = nextHistory.some(
      (entry) =>
        entry.reason === dcbDivergence.message &&
        JSON.stringify(entry.newValues ?? {}) ===
          JSON.stringify({ dcbCode: incoming.dcbCode, dcbName: incoming.dcbName }),
    );
    if (!isDuplicateDivergence) {
      nextHistory.push({
        previousName: existing.displayName,
        newName: existing.displayName,
        changedFields: ["dcbDivergenceDetected"],
        previousValues: { dcbCode: existing.dcbCode, dcbName: existing.dcbName },
        newValues: { dcbCode: incoming.dcbCode, dcbName: incoming.dcbName },
        source: sourceName,
        referenceDate,
        runId,
        recordedAt: recordedAtIso,
        origin: "system_reconciliation",
        reason: dcbDivergence.message,
      });
      historyAppended = true;
    }
  }

  return {
    displayName: incoming.displayName,
    dcbName,
    dcbCode,
    matchConfidence,
    identityClassification,
    identityVerificationMethod,
    identitySourceVersion,
    identityVerifiedAt,
    nameHistory: nextHistory,
    changed: changedFields.length > 0,
    historyAppended,
    dcbDivergence,
  };
}

export interface ExistingProductSnapshot {
  readonly dedupKey: string;
  readonly activeIngredientId: string;
  readonly commercialName: string;
  readonly holderName: string;
  readonly anvisaRegistration9: string | null;
  readonly anvisaRegistration13: string | null;
  readonly ggremCode: string | null;
  readonly ean1: string | null;
  readonly registrationStatus: string | null;
  readonly registrationExpiresAt: string | null;
  readonly presentationRaw: string;
  readonly stripeClassification: string | null;
  readonly dispensingRestriction: string | null;
  readonly hospitalRestricted: boolean;
  readonly pf18Cents: number | null;
  readonly pmc18Cents: number | null;
  readonly pmvg18Cents: number | null;
  readonly cmedCompetence: string | null;
  readonly matchConfidence: string;
  readonly quarantineStatus: PharmacologyQuarantineStatus;
  readonly quarantineReason: string | null;
  readonly quarantineAuditNote: string | null;
  readonly quarantinedAt: Date | null;
  readonly quarantineResolvedAt: Date | null;
  readonly quarantineResolvedBy: string | null;
  readonly regulatoryHistory: readonly PharmacologyRegulatoryHistoryEntry[];
}

export interface IncomingProductSnapshot {
  readonly activeIngredientId: string;
  readonly commercialName: string;
  readonly holderName: string;
  readonly anvisaRegistration9: string | null;
  readonly anvisaRegistration13: string | null;
  readonly ggremCode: string | null;
  readonly ean1: string | null;
  readonly registrationStatus: string | null;
  readonly registrationExpiresAt: string | null;
  readonly presentationRaw: string;
  readonly stripeClassification: string | null;
  readonly dispensingRestriction: string | null;
  readonly hospitalRestricted: boolean;
  readonly pf18Cents: number | null;
  readonly pmc18Cents: number | null;
  readonly pmvg18Cents: number | null;
  readonly cmedCompetence: string | null;
  readonly matchConfidence: PharmacologyMatchConfidence;
  readonly quarantineStatus: PharmacologyQuarantineStatus;
  readonly quarantineReason: string | null;
}

export interface MergedProductResult {
  readonly matchConfidence: string;
  readonly quarantineStatus: PharmacologyQuarantineStatus;
  readonly quarantineReason: string | null;
  readonly quarantineAuditNote: string | null;
  readonly quarantinedAt: Date | null;
  readonly quarantineResolvedAt: Date | null;
  readonly quarantineResolvedBy: string | null;
  readonly regulatoryHistory: readonly PharmacologyRegulatoryHistoryEntry[];
  readonly changed: boolean;
  readonly newlyQuarantined: boolean;
  readonly historyAppended: boolean;
}

export function mergeProductStateForIngestion(params: {
  readonly existing: ExistingProductSnapshot | null;
  readonly incoming: IncomingProductSnapshot;
  readonly runId: string;
  readonly sourceName: string;
  readonly competenceLabel: string | null;
  readonly recordedAtIso: string;
}): MergedProductResult {
  const { existing, incoming, runId, sourceName, competenceLabel, recordedAtIso } =
    params;

  if (!existing) {
    return {
      matchConfidence: incoming.matchConfidence,
      quarantineStatus: incoming.quarantineStatus,
      quarantineReason: incoming.quarantineReason,
      quarantineAuditNote: null,
      quarantinedAt:
        incoming.quarantineStatus === "quarantined" ? new Date(recordedAtIso) : null,
      quarantineResolvedAt: null,
      quarantineResolvedBy: null,
      regulatoryHistory: [],
      changed: true,
      newlyQuarantined: incoming.quarantineStatus === "quarantined",
      historyAppended: false,
    };
  }

  let matchConfidence: string = incoming.matchConfidence;
  let quarantineStatus: PharmacologyQuarantineStatus = incoming.quarantineStatus;
  let quarantineReason: string | null = incoming.quarantineReason ?? existing.quarantineReason;
  const quarantineAuditNote: string | null = existing.quarantineAuditNote;
  let quarantinedAt: Date | null = existing.quarantinedAt;
  const quarantineResolvedAt: Date | null = existing.quarantineResolvedAt;
  const quarantineResolvedBy: string | null = existing.quarantineResolvedBy;
  let newlyQuarantined = false;

  const isHumanResolved =
    existing.quarantineStatus === "resolved_confirmed" ||
    existing.quarantineStatus === "resolved_rejected";

  if (isHumanResolved) {
    // F-02B & F-02D: Decisao humana preservada integralmente (incluindo matchConfidence!)
    quarantineStatus = existing.quarantineStatus;
    quarantineReason = existing.quarantineReason;
    matchConfidence = existing.matchConfidence;
  } else if (existing.quarantineStatus === "quarantined") {
    // F-16B: Reexecucao NUNCA remove quarentena automaticamente
    quarantineStatus = "quarantined";
    quarantineReason = existing.quarantineReason ?? incoming.quarantineReason;
    if (incoming.quarantineStatus !== "quarantined") {
      // Mantem confianca bloqueada ate revisao humana explicita
      matchConfidence = existing.matchConfidence;
    }
  } else if (incoming.quarantineStatus === "quarantined") {
    newlyQuarantined = true;
    quarantinedAt = existing.quarantinedAt ?? new Date(recordedAtIso);
  }

  // F-08: Compara somente campos reais (ausencia de informacao nao gera evento se ambos null)
  const trackedPairs: readonly [string, string | number | boolean | null, string | number | boolean | null][] = [
    ["activeIngredientId", existing.activeIngredientId, incoming.activeIngredientId],
    ["commercialName", existing.commercialName, incoming.commercialName],
    ["holderName", existing.holderName, incoming.holderName],
    ["anvisaRegistration9", existing.anvisaRegistration9, incoming.anvisaRegistration9],
    ["anvisaRegistration13", existing.anvisaRegistration13, incoming.anvisaRegistration13],
    ["ggremCode", existing.ggremCode, incoming.ggremCode],
    ["ean1", existing.ean1, incoming.ean1],
    ["registrationStatus", existing.registrationStatus, incoming.registrationStatus],
    ["registrationExpiresAt", existing.registrationExpiresAt, incoming.registrationExpiresAt],
    ["presentationRaw", existing.presentationRaw, incoming.presentationRaw],
    ["stripeClassification", existing.stripeClassification, incoming.stripeClassification],
    ["dispensingRestriction", existing.dispensingRestriction, incoming.dispensingRestriction],
    ["hospitalRestricted", existing.hospitalRestricted, incoming.hospitalRestricted],
    ["pf18Cents", existing.pf18Cents, incoming.pf18Cents],
    ["pmc18Cents", existing.pmc18Cents, incoming.pmc18Cents],
    ["pmvg18Cents", existing.pmvg18Cents, incoming.pmvg18Cents],
    ["cmedCompetence", existing.cmedCompetence, incoming.cmedCompetence],
    ["matchConfidence", existing.matchConfidence, matchConfidence],
    ["quarantineStatus", existing.quarantineStatus, quarantineStatus],
  ];

  const changedFields: string[] = [];
  const previousValues: Record<string, string | number | boolean | null> = {};
  const newValues: Record<string, string | number | boolean | null> = {};

  for (const [field, prevVal, nextVal] of trackedPairs) {
    if (prevVal !== nextVal) {
      changedFields.push(field);
      previousValues[field] = prevVal;
      newValues[field] = nextVal;
    }
  }

  const nextHistory = [...(existing.regulatoryHistory ?? [])];
  let historyAppended = false;

  if (changedFields.length > 0) {
    const isOnlySourceFields = changedFields.every(
      (f) => f !== "matchConfidence" && f !== "quarantineStatus",
    );
    const candidateEntry: PharmacologyRegulatoryHistoryEntry = {
      runId,
      recordedAt: recordedAtIso,
      sourceName,
      competenceLabel,
      origin: isOnlySourceFields ? "source_raw" : "system_reconciliation",
      reason: `Alteração regulatória/cadastral detectada (${changedFields.join(", ")})`,
      changedFields,
      previousValues,
      newValues,
    };
    const isDuplicateEntry = nextHistory.some(
      (entry) =>
        entry.runId === candidateEntry.runId &&
        JSON.stringify(entry.changedFields ?? []) ===
          JSON.stringify(candidateEntry.changedFields ?? []) &&
        JSON.stringify(entry.previousValues ?? {}) ===
          JSON.stringify(candidateEntry.previousValues ?? {}) &&
        JSON.stringify(entry.newValues ?? {}) ===
          JSON.stringify(candidateEntry.newValues ?? {}),
    );
    if (!isDuplicateEntry) {
      nextHistory.push(candidateEntry);
      historyAppended = true;
    }
  }

  return {
    matchConfidence,
    quarantineStatus,
    quarantineReason,
    quarantineAuditNote,
    quarantinedAt,
    quarantineResolvedAt,
    quarantineResolvedBy,
    regulatoryHistory: nextHistory,
    changed: changedFields.length > 0,
    newlyQuarantined,
    historyAppended,
  };
}

// ============================================================================
// F-16 — Guarda explicita de ambiente e status de falhas parciais
// ============================================================================

const PRODUCTION_MARKER_PATTERN = /(^|[._-])(prod|production)([._-]|$)/i;

export interface SafeIngestionEnvTarget {
  readonly environment: "dev";
  readonly host: string;
  readonly database: string;
  readonly username: string;
  readonly connectionString: string;
}

/**
 * Valida explicitamente que scripts de ingestao/seed farmacologica operem
 * EXCLUSIVAMENTE em ambiente de desenvolvimento (`CLINBASE_DB_ENV=dev`,
 * `clinbase_dev`, role `clinbase_app`, endpoint nao-poolado, sem marcadores de producao).
 * Sem fallback silencioso.
 */
export function assertSafePharmacologyIngestionEnv(params: {
  readonly env: Record<string, string | undefined>;
  readonly connectionString?: string;
  readonly expectedDatabase?: string;
  readonly expectedRole?: string;
}): SafeIngestionEnvTarget {
  const expectedDatabase = params.expectedDatabase ?? "clinbase_dev";
  const expectedRole = params.expectedRole ?? "clinbase_app";
  const configuredEnv = params.env.CLINBASE_DB_ENV?.trim();
  const nodeEnv = params.env.NODE_ENV?.trim();

  if (nodeEnv === "production") {
    throw new Error(
      "BLOQUEADO (F-16): ingestão farmacológica não pode executar com NODE_ENV=production.",
    );
  }

  if (!configuredEnv) {
    throw new Error(
      "BLOQUEADO (F-16): CLINBASE_DB_ENV ausente. Defina CLINBASE_DB_ENV='dev' explicitamente antes de executar scripts de ingestão.",
    );
  }

  if (configuredEnv !== "dev") {
    throw new Error(
      `BLOQUEADO (F-16): CLINBASE_DB_ENV='${configuredEnv}' não autorizado para scripts locais de ingestão (somente 'dev').`,
    );
  }

  const rawUrl = (params.connectionString ?? params.env.LOCAL_APP_DATABASE_URL)?.trim();
  if (!rawUrl) {
    throw new Error(
      "BLOQUEADO (F-16): LOCAL_APP_DATABASE_URL ausente ou vazia (sem fallback silencioso permitido).",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("BLOQUEADO (F-16): LOCAL_APP_DATABASE_URL possui formato de URI inválido.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(
      "BLOQUEADO (F-16): LOCAL_APP_DATABASE_URL deve utilizar protocolo postgres:// ou postgresql://.",
    );
  }

  const host = parsed.hostname;
  const database = parsed.pathname.replace(/^\//, "");
  const username = decodeURIComponent(parsed.username || "");

  if (!host || !database) {
    throw new Error("BLOQUEADO (F-16): host ou nome do banco ausente na URL de conexão.");
  }

  if (host.includes("-pooler.")) {
    throw new Error(
      `BLOQUEADO (F-16): endpoint pooler detectado ('${host}'); utilize o endpoint direto de desenvolvimento.`,
    );
  }

  if (PRODUCTION_MARKER_PATTERN.test(host) || PRODUCTION_MARKER_PATTERN.test(database)) {
    throw new Error(
      `BLOQUEADO (F-16): destino '${host}/${database}' contém marcador de produção.`,
    );
  }

  if (database !== expectedDatabase) {
    throw new Error(
      `BLOQUEADO (F-16): banco alvo '${database}' diverge do esperado '${expectedDatabase}'.`,
    );
  }

  if (username !== expectedRole) {
    throw new Error(
      `BLOQUEADO (F-16): role '${username || "(vazia)"}' não permitida para ingestão (esperado '${expectedRole}').`,
    );
  }

  return {
    environment: "dev",
    host,
    database,
    username,
    connectionString: rawUrl,
  };
}

/**
 * Comprova no PostgreSQL conectado que a sessao real corresponde ao banco e role esperados
 * antes de qualquer mutacao (protecao contra redirecionamento ou configuracao trocada).
 */
export async function assertConnectedDatabaseIdentity(
  executor: {
    execute: (
      query: ReturnType<typeof sql>,
    ) => PromiseLike<{ rows: Record<string, unknown>[] }>;
  },
  expectedDatabase = "clinbase_dev",
  expectedRole = "clinbase_app",
): Promise<{ readonly db: string; readonly usr: string }> {
  const res = await executor.execute(
    sql`SELECT current_database() AS db, current_user AS usr`,
  );
  const row = res.rows[0];
  const db = typeof row?.db === "string" ? row.db : "";
  const usr = typeof row?.usr === "string" ? row.usr : "";
  if (db !== expectedDatabase || usr !== expectedRole) {
    throw new Error(
      `BLOQUEADO (F-16): identidade real do banco conectado (${db || "?"}/${usr || "?"}) diverge do alvo autorizado (${expectedDatabase}/${expectedRole}).`,
    );
  }
  return { db, usr };
}

export type IngestionRunTerminalStatus =
  | "completed"
  | "completed_with_warnings"
  | "partial_failure"
  | "failed";

/**
 * Determina o status terminal honesto de uma execucao de ingestao.
 * Nunca retorna 'completed' quando houver falhas parciais, interrupcao ou rejeicoes criticas.
 */
export function resolveIngestionRunStatus(params: {
  readonly abortedCritical?: boolean;
  readonly fatalError?: boolean;
  readonly failedChunks?: number;
  readonly conflictingCount?: number;
  readonly rejectedCount?: number;
  readonly dcbDivergencesCount?: number;
}): IngestionRunTerminalStatus {
  if (params.abortedCritical || params.fatalError) {
    return "failed";
  }
  if ((params.failedChunks ?? 0) > 0) {
    return "partial_failure";
  }
  if (
    (params.conflictingCount ?? 0) > 0 ||
    (params.rejectedCount ?? 0) > 0 ||
    (params.dcbDivergencesCount ?? 0) > 0
  ) {
    return "completed_with_warnings";
  }
  return "completed";
}
