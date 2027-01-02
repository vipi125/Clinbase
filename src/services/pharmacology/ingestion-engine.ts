import crypto from "node:crypto";
import type {
  PharmacologyIdentityClassification,
  PharmacologyIngestionInconsistency,
  PharmacologyMatchConfidence,
  PharmacologyQuarantineStatus,
} from "@/db/schema/pharmacology";
import { detectHighRiskCategory } from "./constants";
import { evaluateAnvisaCmedSubstanceAgreement } from "./ingestion-integrity";

export interface OfficialDcbEntry {
  readonly dcbCode: string;
  readonly dcbName: string;
  readonly normalizedName: string;
  readonly casNumber: string | null;
  readonly classification: string | null;
}

export interface AnvisaRegistryIndexRow {
  readonly registration9: string;
  readonly productName: string;
  readonly regulatoryCategory: string | null;
  readonly expiresAt: string | null;
  readonly therapeuticClass: string | null;
  readonly holderName: string | null;
  readonly registrationStatus: string | null;
  readonly activeIngredientRaw: string | null;
}

export interface AnvisaRestrictionIndexRow {
  readonly productNameNorm: string;
  readonly ingredientNorm: string;
  readonly concentrationRaw: string | null;
  readonly formRaw: string | null;
  readonly dispensingRestriction: string | null;
  readonly hospitalRestricted: boolean;
  readonly useRestriction: string | null;
}

export interface CmedPmvgIndexRow {
  readonly key: string;
  readonly pmvgSemImpostosCents: number | null;
  readonly pmvg18Cents: number | null;
}

export interface NormalizedIngredientCandidate {
  readonly slug: string;
  readonly normalizedName: string;
  readonly displayName: string;
  readonly dcbName: string | null;
  readonly dcbCode: string | null;
  readonly therapeuticClasses: readonly string[];
  readonly specialtyTags: readonly string[];
  readonly isCombination: boolean;
  readonly isHighRiskMedication: boolean;
  readonly highRiskCategory: string | null;
  readonly matchConfidence: PharmacologyMatchConfidence;
  readonly identityClassification: PharmacologyIdentityClassification;
  readonly identityVerificationMethod: string;
  readonly identitySourceVersion: string;
}

export interface NormalizedRegulatoryProductCandidate {
  readonly dedupKey: string;
  readonly ingredientNormalizedName: string;
  readonly commercialName: string;
  readonly productType: string | null;
  readonly holderName: string;
  readonly holderCnpj: string | null;
  readonly anvisaRegistration9: string | null;
  readonly anvisaRegistration13: string | null;
  readonly ggremCode: string | null;
  readonly ean1: string | null;
  readonly registrationStatus: string | null;
  readonly registrationExpiresAt: string | null;
  readonly therapeuticClass: string | null;
  readonly presentationRaw: string;
  readonly concentrationText: string | null;
  readonly pharmaceuticalForm: string | null;
  readonly routeHint: string | null;
  readonly stripeClassification: string | null;
  readonly dispensingRestriction: string | null;
  readonly hospitalRestricted: boolean;
  readonly useRestriction: string | null;
  readonly priceRegime: string | null;
  readonly capApplicable: boolean;
  readonly confaz87: boolean;
  readonly icms0: boolean;
  readonly commercializedRecently: boolean | null;
  readonly pfSemImpostosCents: number | null;
  readonly pf18Cents: number | null;
  readonly pmcSemImpostosCents: number | null;
  readonly pmc18Cents: number | null;
  readonly pmc20Cents: number | null;
  readonly pmvgSemImpostosCents: number | null;
  readonly pmvg18Cents: number | null;
  readonly matchConfidence: PharmacologyMatchConfidence;
  readonly quarantineStatus: PharmacologyQuarantineStatus;
  readonly quarantineReason: string | null;
}

export interface ReconciliationBatchResult {
  readonly abortedCritical: boolean;
  readonly abortReason?: string;
  readonly rowsRead: number;
  readonly rowsNormalized: number;
  readonly confirmedCount: number;
  readonly probableCount: number;
  readonly conflictingCount: number;
  readonly rejectedCount: number;
  readonly duplicatesSkipped: number;
  readonly ingredients: readonly NormalizedIngredientCandidate[];
  readonly products: readonly NormalizedRegulatoryProductCandidate[];
  readonly inconsistencies: readonly PharmacologyIngestionInconsistency[];
}

export function stripAccentsPharma(raw: string): string {
  return raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizePharmaText(raw: string): string {
  return stripAccentsPharma(raw)
    .toLowerCase()
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function toPharmaSlug(raw: string): string {
  const base = stripAccentsPharma(raw)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base.slice(0, 120) || "substancia";
}

export function toTitleCasePortuguese(raw: string): string {
  const smallWords = new Set(["de", "da", "do", "das", "dos", "e", "em", "com", "para", "a", "o"]);
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word, idx) => {
      if (!word) return "";
      if (idx > 0 && smallWords.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

/**
 * Parser CSV oficial ANVISA/CMED (delimitador ';', aspas duplas com escape "").
 */
export function parseSemicolonCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ";" && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

/**
 * Converte valor monetario brasileiro CMED ("37,48" ou "1.234,56") para centavos inteiros.
 * Retorna null se vazio, "-" ou invalido (nunca inventa 0).
 */
export function parseBrlCents(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, "").replace(/^R\$/i, "");
  if (!cleaned || cleaned === "-" || cleaned === "NA" || cleaned === "N/A") {
    return null;
  }
  // Remove separador de milhar "." e converte virgula decimal "," para "."
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

export function parseYesNoFlag(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return /^s(?:im)?$/i.test(stripAccentsPharma(raw).trim());
}

/**
 * Extrai concentracao, forma farmaceutica e pista de via a partir da apresentacao oficial CMED
 * sem inventar dados quando nao reconhecidos.
 */
export function parseCmedPresentationParts(presentationRaw: string): {
  readonly concentrationText: string | null;
  readonly pharmaceuticalForm: string | null;
  readonly routeHint: string | null;
} {
  const clean = presentationRaw.replace(/\s+/g, " ").trim();
  if (!clean) {
    return { concentrationText: null, pharmaceuticalForm: null, routeHint: null };
  }

  // Concentracao tipica no inicio da apresentacao CMED (ex.: "10 MG", "500 MG + 125 MG", "100 UI/ML", "0,5 MG/ML")
  const concMatch = clean.match(
    /^(\d+(?:[.,]\d+)?\s*(?:MG|MCG|UG|G|UI|ML|MEQ|%)(?:\s*\/\s*(?:\d+(?:[.,]\d+)?\s*)?(?:ML|G|DOSE|L|H|ATUACAO|PUFF))?(?:\s*\+\s*\d+(?:[.,]\d+)?\s*(?:MG|MCG|UG|G|UI|ML|MEQ|%)(?:\s*\/\s*(?:\d+(?:[.,]\d+)?\s*)?(?:ML|G|DOSE))?)*)/i,
  );
  const concentrationText = concMatch ? concMatch[1]!.trim() : null;

  const upper = stripAccentsPharma(clean).toUpperCase();
  const formPatterns: readonly [RegExp, string, string][] = [
    [/\bCOM\s+REV\s+LIB\s+(?:PROL|RET|MOD)/, "Comprimido revestido de liberação prolongada", "Oral"],
    [/\bCOM\s+LIB\s+(?:PROL|RET|MOD)/, "Comprimido de liberação prolongada", "Oral"],
    [/\bCOM\s+REV\b/, "Comprimido revestido", "Oral"],
    [/\bCOM\s+MAST\b/, "Comprimido mastigável", "Oral"],
    [/\bCOM\s+ORODISP\b/, "Comprimido orodispersível", "Oral"],
    [/\bCOM\s+EFERV\b/, "Comprimido efervescente", "Oral"],
    [/\bCOM\b/, "Comprimido", "Oral"],
    [/\bCAP\s+DURA\s+LIB\s+PROL/, "Cápsula dura de liberação prolongada", "Oral"],
    [/\bCAP\s+DURA\b/, "Cápsula dura", "Oral"],
    [/\bCAP\s+MOLE\b/, "Cápsula mole", "Oral"],
    [/\bCAP\s+INAL\b/, "Cápsula para inalação", "Inalatória"],
    [/\bSOL\s+INJ\b/, "Solução injetável", "Parenteral"],
    [/\bSUS\s+INJ\b/, "Suspensão injetável", "Parenteral"],
    [/\bPO\s+LIOF\s+INJ\b|\bPO\s+INJ\b/, "Pó para solução injetável", "Parenteral"],
    [/\bSOL\s+OR\b/, "Solução oral", "Oral"],
    [/\bSUS\s+OR\b|\bPO\s+SUS\s+OR\b/, "Suspensão oral", "Oral"],
    [/\bXPE\b/, "Xarope", "Oral"],
    [/\bSOL\s+INAL\b|\bSUS\s+INAL\b|\bAEROSSOL\b|\bPO\s+INAL\b/, "Solução / pó para inalação", "Inalatória"],
    [/\bSOL\s+OFT\b|\bSUS\s+OFT\b/, "Solução / suspensão oftálmica", "Oftálmica"],
    [/\bSOL\s+NAS\b|\bSUS\s+NAS\b/, "Solução / suspensão nasal", "Nasal"],
    [/\bCREM\s+DERM\b|\bCREM\b/, "Creme dermatológico", "Tópica"],
    [/\bPOM\s+DERM\b|\bPOM\b/, "Pomada", "Tópica"],
    [/\bGEL\b/, "Gel", "Tópica"],
    [/\bADES\s+TRANS\b/, "Adesivo transdérmico", "Transdérmica"],
  ];

  for (const [rx, formLabel, route] of formPatterns) {
    if (rx.test(upper)) {
      return {
        concentrationText,
        pharmaceuticalForm: formLabel,
        routeHint: route,
      };
    }
  }

  return {
    concentrationText,
    pharmaceuticalForm: null,
    routeHint: null,
  };
}

/**
 * Parser auditavel da Lista Consolidada Oficial das Denominacoes Comuns Brasileiras (DCB - ANVISA/Farmacopeia)
 * em formato CSV exportado da planilha oficial (colunas N° DCB, DENOMINACAO COMUM BRASILEIRA, N° CAS, CLASSIFICACAO).
 */
export function buildOfficialDcbIndex(csvText: string): {
  readonly index: Map<string, OfficialDcbEntry>;
  readonly rowsRead: number;
  readonly headerValid: boolean;
} {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { index: new Map(), rowsRead: 0, headerValid: false };
  }
  const delimiter = lines[0]!.includes(";") ? ";" : ",";
  const splitLine = (line: string) =>
    delimiter === ";"
      ? parseSemicolonCsvLine(line)
      : line.split(",").map((c) => c.replace(/^"|"$/g, "").trim());

  const header = splitLine(lines[0]!.replace(/^\uFEFF/, ""));
  const idxCode = header.findIndex(
    (h) => /DCB/i.test(h) && /N|COD|NUM/i.test(stripAccentsPharma(h)),
  );
  const idxName = header.findIndex((h) =>
    /DENOMINACAO[\s_]+COMUM[\s_]+BRASILEIRA|SUBSTANCIA|NOME[\s_]+DCB/i.test(
      stripAccentsPharma(h),
    ),
  );
  const idxCas = header.findIndex((h) => /\bCAS\b/i.test(h));
  const idxClass = header.findIndex((h) =>
    /CLASSIFICACAO/i.test(stripAccentsPharma(h)),
  );

  if (idxCode === -1 || idxName === -1) {
    return { index: new Map(), rowsRead: lines.length - 1, headerValid: false };
  }

  const index = new Map<string, OfficialDcbEntry>();
  for (let i = 1; i < lines.length; i++) {
    const cols = splitLine(lines[i]!);
    const code = (cols[idxCode] ?? "").trim();
    const name = (cols[idxName] ?? "").trim();
    if (!code || !name) continue;
    const normalizedName = normalizePharmaText(name);
    if (!normalizedName) continue;
    index.set(normalizedName, {
      dcbCode: code,
      dcbName: name,
      normalizedName,
      casNumber: idxCas >= 0 ? cols[idxCas]?.trim() || null : null,
      classification: idxClass >= 0 ? cols[idxClass]?.trim() || null : null,
    });
  }

  return { index, rowsRead: lines.length - 1, headerValid: true };
}

/**
 * Mapeia classes terapeuticas CMED/ATC (prefixos A-V) para slugs das 29 especialidades cadastradas na CLINBASE.
 */
export function inferSpecialtySlugsFromClasses(
  classes: readonly string[],
): readonly string[] {
  const tags = new Set<string>();
  const joined = stripAccentsPharma(classes.join(" | ")).toUpperCase();
  if (
    /\bC[0-9]|CARDIO|ANTI-HIPERTENS|BETABLOQ|DIURET|ESTATIN|ANTICOAG|ANTIAGREG/.test(
      joined,
    )
  ) {
    tags.add("cardiologia");
    tags.add("clinica-medica");
  }
  if (/\bR[0-9]|BRONCODILAT|ASMA|DPOC|PULMON|RESPIRAT/.test(joined)) {
    tags.add("pneumologia");
    tags.add("clinica-medica");
  }
  if (/\bA10|INSULIN|ANTIDIAB|HIPOGLICEM|\bH0[1-5]|TIREOID|ENDOCRIN/.test(joined)) {
    tags.add("endocrinologia");
    tags.add("clinica-medica");
  }
  if (/\bJ0[1-7]|ANTIBIOT|ANTIMICROB|ANTIFUNG|ANTIVIR|INFECT/.test(joined)) {
    tags.add("infectologia");
    tags.add("clinica-medica");
  }
  if (/\bN05|\bN06|ANTIDEPRESS|ANTIPSICOT|ANSIOLIT|ESTABILIZADOR/.test(joined)) {
    tags.add("psiquiatria");
  }
  if (/\bN03|\bN04|ANTIEPILEP|ANTICONVULS|PARKINSON|ENXAQUECA/.test(joined)) {
    tags.add("neurologia");
  }
  if (/\bN01|\bM03|ANESTES|BLOQUEADOR NEUROMUSC|SEDATIV/.test(joined)) {
    tags.add("anestesiologia");
    tags.add("terapia-intensiva");
    tags.add("emergencia");
  }
  if (/\bL01|\bL02|ANTINEOPLAS|QUIMIOTERAP|ONCOL/.test(joined)) {
    tags.add("oncologia");
  }
  if (/\bL04|\bM01|\bM04|IMUNOSSUPR|REUMAT|ANTIGOT|ANTI-INFLAM/.test(joined)) {
    tags.add("reumatologia");
  }
  if (/\bA0[1-9]|GASTR|INIBIDOR DA BOMBA|ANTIACID|ANTIEMET|LAXAT/.test(joined)) {
    tags.add("gastroenterologia");
    tags.add("clinica-medica");
  }
  if (/\bG0[1-4]|UROLOG|GINECOL|CONTRACEP|PROSTAT/.test(joined)) {
    if (/PROSTAT|UROLOG|BEXIGA/.test(joined)) tags.add("urologia");
    if (/CONTRACEP|GINECOL|ESTROGEN|PROGEST|OBSTET/.test(joined))
      tags.add("ginecologia-e-obstetricia");
  }
  if (/\bD[0-9]|DERMATOL|TOPICO/.test(joined)) {
    tags.add("dermatologia");
  }
  if (/\bS01|OFTALM/.test(joined)) {
    tags.add("oftalmologia");
  }
  if (/\bS02|\bR01|OTOLOG|NASAL/.test(joined)) {
    tags.add("otorrinolaringologia");
  }
  if (/\bB01|\bB02|\bB03|HEMATOL|ANTIANEM|COAGUL/.test(joined)) {
    tags.add("hematologia");
  }
  if (/\bV08|CONTRASTE|RADIOL/.test(joined)) {
    tags.add("radiologia");
  }
  if (tags.size === 0) {
    tags.add("clinica-medica");
  }
  return Array.from(tags);
}

/**
 * Classifica honestamente a identidade de um principio ativo sem jamais declarar
 * official_dcb_confirmed sem correspondencia real na lista oficial independente da DCB.
 */
export function classifyIngredientIdentity(params: {
  readonly normalizedName: string;
  readonly hasConfirmedAnvisaProduct: boolean;
  readonly hasOnlyConflictingProducts: boolean;
  readonly hasOnlyUnconfirmedProducts?: boolean;
  readonly officialDcbIndex?: ReadonlyMap<string, OfficialDcbEntry>;
  readonly renameNormalizedSet?: ReadonlySet<string>;
  readonly dcbSourceVersionLabel?: string;
}): {
  readonly classification: PharmacologyIdentityClassification;
  readonly method: string;
  readonly sourceVersion: string;
  readonly dcbCode: string | null;
  readonly dcbName: string | null;
} {
  const dcbHit = params.officialDcbIndex?.get(params.normalizedName) ?? null;
  if (dcbHit) {
    return {
      classification: "official_dcb_confirmed",
      method: "exact_match_official_dcb_anvisa",
      sourceVersion:
        params.dcbSourceVersionLabel ??
        "Lista Consolidada DCB (ANVISA/Farmacopeia)",
      dcbCode: dcbHit.dcbCode,
      dcbName: dcbHit.dcbName,
    };
  }

  if (params.hasOnlyConflictingProducts) {
    return {
      classification: "conflicting",
      method: "anvisa_cmed_substance_mismatch",
      sourceVersion: "CMED 09/10/2026 vs ANVISA Dados Abertos 01/01/2027",
      dcbCode: null,
      dcbName: null,
    };
  }

  if (params.renameNormalizedSet?.has(params.normalizedName)) {
    return {
      classification: "official_rename_name",
      method: "exact_match_rename_2024_2ed",
      sourceVersion: "RENAME 2024 (2ª edição, Ministério da Saúde)",
      dcbCode: null,
      dcbName: null,
    };
  }

  if (params.hasConfirmedAnvisaProduct) {
    return {
      classification: "official_anvisa_name",
      method: "anvisa_reg9_confirmed_without_independent_dcb_file",
      sourceVersion: "ANVISA Dados Abertos 01/01/2027 + CMED 09/10/2026",
      dcbCode: null,
      dcbName: null,
    };
  }

  if (params.hasOnlyUnconfirmedProducts) {
    return {
      classification: "unverified",
      method: "anvisa_active_ingredient_missing_or_unconfirmed",
      sourceVersion: "CMED 09/10/2026 vs ANVISA Dados Abertos 01/01/2027",
      dcbCode: null,
      dcbName: null,
    };
  }

  return {
    classification: "probable_match",
    method: "cmed_text_without_reg9_cross_confirmation",
    sourceVersion: "CMED 09/10/2026",
    dcbCode: null,
    dcbName: null,
  };
}

export function buildAnvisaRegistryIndex(
  csvText: string,
): {
  readonly index: Map<string, AnvisaRegistryIndexRow>;
  readonly rowsRead: number;
  readonly headerValid: boolean;
} {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { index: new Map(), rowsRead: 0, headerValid: false };
  }

  const header = parseSemicolonCsvLine(lines[0]!.replace(/^\uFEFF/, ""));
  const idxReg = header.findIndex((h) => /^NUMERO_REGISTRO_PRODUTO$/i.test(h));
  const idxNome = header.findIndex((h) => /^NOME_PRODUTO$/i.test(h));
  const idxSit = header.findIndex((h) => /^SITUACAO_REGISTRO$/i.test(h));
  const idxPa = header.findIndex((h) => /^PRINCIPIO_ATIVO$/i.test(h));

  if (idxReg === -1 || idxNome === -1 || idxSit === -1 || idxPa === -1) {
    return { index: new Map(), rowsRead: 0, headerValid: false };
  }

  const idxCat = header.findIndex((h) => /^CATEGORIA_REGULATORIA$/i.test(h));
  const idxVenc = header.findIndex((h) => /^DATA_VENCIMENTO_REGISTRO$/i.test(h));
  const idxClasse = header.findIndex((h) => /^CLASSE_TERAPEUTICA$/i.test(h));
  const idxTitular = header.findIndex((h) => /^EMPRESA_DETENTORA_REGISTRO$/i.test(h));

  const index = new Map<string, AnvisaRegistryIndexRow>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseSemicolonCsvLine(lines[i]!);
    const reg9 = (cols[idxReg] ?? "").replace(/\D/g, "");
    if (reg9.length < 8) continue;

    const status = cols[idxSit] || null;
    const existing = index.get(reg9);
    // Prioriza registro Ativo/Valido caso haja historico duplicado do mesmo numero
    if (
      existing &&
      /v[aá]lido|ativo/i.test(existing.registrationStatus ?? "") &&
      !/v[aá]lido|ativo/i.test(status ?? "")
    ) {
      continue;
    }

    index.set(reg9, {
      registration9: reg9,
      productName: cols[idxNome] ?? "",
      regulatoryCategory: idxCat >= 0 ? cols[idxCat] || null : null,
      expiresAt: idxVenc >= 0 ? cols[idxVenc] || null : null,
      therapeuticClass: idxClasse >= 0 ? cols[idxClasse] || null : null,
      holderName: idxTitular >= 0 ? cols[idxTitular] || null : null,
      registrationStatus: status,
      activeIngredientRaw: cols[idxPa] || null,
    });
  }

  return { index, rowsRead: lines.length - 1, headerValid: true };
}

export function buildAnvisaRestrictionIndex(
  csvText: string,
): {
  readonly index: Map<string, AnvisaRestrictionIndexRow>;
  readonly rowsRead: number;
  readonly headerValid: boolean;
} {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { index: new Map(), rowsRead: 0, headerValid: false };
  }

  const header = parseSemicolonCsvLine(lines[0]!.replace(/^\uFEFF/, ""));
  const idxProd = header.findIndex((h) => /^NO_PRODUTO$/i.test(h));
  // Nota: arquivo oficial ANVISA possui typo historico "NO_PRINICIPIO_ATIVO"
  const idxPa = header.findIndex((h) => /^NO_PRINI?CIPIO_ATIVO$/i.test(h));
  const idxRestPresc = header.findIndex((h) => /^DS_RESTRICAO_PRESCRICAO$/i.test(h));

  if (idxProd === -1 || idxPa === -1 || idxRestPresc === -1) {
    return { index: new Map(), rowsRead: 0, headerValid: false };
  }

  const idxConc = header.findIndex((h) => /^DS_CONCENTRACAO$/i.test(h));
  const idxForm = header.findIndex((h) => /^DS_FORMA_FISICA$/i.test(h));
  const idxHosp = header.findIndex((h) => /^ST_RESTRITO_HOSPITAL$/i.test(h));
  const idxUse = header.findIndex((h) => /^DS_RESTRICAO_USO$/i.test(h));

  const index = new Map<string, AnvisaRestrictionIndexRow>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseSemicolonCsvLine(lines[i]!);
    const prodNorm = normalizePharmaText(cols[idxProd] ?? "");
    const ingNorm = normalizePharmaText(cols[idxPa] ?? "");
    if (!prodNorm || !ingNorm) continue;

    const key = `${prodNorm}::${ingNorm}`;
    if (!index.has(key)) {
      index.set(key, {
        productNameNorm: prodNorm,
        ingredientNorm: ingNorm,
        concentrationRaw: idxConc >= 0 ? cols[idxConc] || null : null,
        formRaw: idxForm >= 0 ? cols[idxForm] || null : null,
        dispensingRestriction: cols[idxRestPresc] || null,
        hospitalRestricted: idxHosp >= 0 ? parseYesNoFlag(cols[idxHosp]) : false,
        useRestriction: idxUse >= 0 ? cols[idxUse] || null : null,
      });
    }
  }

  return { index, rowsRead: lines.length - 1, headerValid: true };
}

export function buildCmedPmvgIndex(
  csvText: string,
): {
  readonly index: Map<string, CmedPmvgIndexRow>;
  readonly rowsRead: number;
  readonly headerValid: boolean;
} {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { index: new Map(), rowsRead: 0, headerValid: false };
  }

  const header = parseSemicolonCsvLine(lines[0]!.replace(/^\uFEFF/, ""));
  const idxGgrem = header.findIndex((h) => /GGREM/i.test(h));
  const idxReg = header.findIndex((h) => /^REGISTRO$/i.test(h));
  const idxPmvg0 = header.findIndex((h) => /^PMVG\s+Sem\s+Impostos$/i.test(h));
  const idxPmvg18 = header.findIndex((h) => /^PMVG\s+18\s*%$/i.test(h));

  if (idxGgrem === -1 || idxReg === -1 || idxPmvg0 === -1) {
    return { index: new Map(), rowsRead: 0, headerValid: false };
  }

  const index = new Map<string, CmedPmvgIndexRow>();
  for (let i = 1; i < lines.length; i++) {
    const cols = parseSemicolonCsvLine(lines[i]!);
    const reg13 = (cols[idxReg] ?? "").replace(/\D/g, "");
    const ggrem = (cols[idxGgrem] ?? "").replace(/\D/g, "");
    if (!reg13 && !ggrem) continue;

    const key = `${reg13}:${ggrem}`;
    index.set(key, {
      key,
      pmvgSemImpostosCents: parseBrlCents(cols[idxPmvg0]),
      pmvg18Cents: idxPmvg18 >= 0 ? parseBrlCents(cols[idxPmvg18]) : null,
    });
  }

  return { index, rowsRead: lines.length - 1, headerValid: true };
}

/**
 * Reconcilia e normaliza apresentacoes CMED (PF/PMC) contra CMED GOV (PMVG),
 * DADOS_ABERTOS_MEDICAMENTOS (Registros ANVISA 9 digitos) e TA_RESTRICAO_MEDICAMENTO.
 *
 * - Aborta com `abortedCritical: true` se o cabecalho oficial CMED estiver corrompido.
 * - Classifica cada registro com um dos 5 niveis explicitos de confianca de vinculo.
 * - Permite filtrar por lista controlada de principios ativos (`allowedSubstancePatterns`)
 *   para execucao de amostra controlada antes de qualquer carga massiva.
 */
export function reconcileOfficialAnvisaCmedBatch(params: {
  readonly cmedPmcCsvText: string;
  readonly anvisaRegistryIndex: Map<string, AnvisaRegistryIndexRow>;
  readonly anvisaRestrictionIndex: Map<string, AnvisaRestrictionIndexRow>;
  readonly cmedPmvgIndex: Map<string, CmedPmvgIndexRow>;
  readonly officialDcbIndex?: ReadonlyMap<string, OfficialDcbEntry>;
  readonly renameNormalizedSet?: ReadonlySet<string>;
  readonly dcbSourceVersionLabel?: string;
  readonly allowedNormalizedSubstances?: ReadonlySet<string>;
  readonly maxPresentationsPerSubstance?: number;
}): ReconciliationBatchResult {
  const lines = params.cmedPmcCsvText
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      abortedCritical: true,
      abortReason: "Arquivo CMED vazio ou sem linhas de dados.",
      rowsRead: 0,
      rowsNormalized: 0,
      confirmedCount: 0,
      probableCount: 0,
      conflictingCount: 0,
      rejectedCount: 0,
      duplicatesSkipped: 0,
      ingredients: [],
      products: [],
      inconsistencies: [
        {
          code: "EMPTY_CMED_FILE",
          severity: "error",
          message: "Arquivo TA_PRECO_MEDICAMENTO.csv sem dados.",
        },
      ],
    };
  }

  const header = parseSemicolonCsvLine(lines[0]!.replace(/^\uFEFF/, ""));
  const idxSub = header.findIndex((h) => /^SUBST[AÂ]NCIA$/i.test(h));
  const idxCnpj = header.findIndex((h) => /^CNPJ$/i.test(h));
  const idxLab = header.findIndex((h) => /^LABORAT[OÓ]RIO$/i.test(h));
  const idxGgrem = header.findIndex((h) => /GGREM/i.test(h));
  const idxReg = header.findIndex((h) => /^REGISTRO$/i.test(h));
  const idxEan1 = header.findIndex((h) => /^EAN\s*1$/i.test(h));
  const idxProd = header.findIndex((h) => /^PRODUTO$/i.test(h));
  const idxPres = header.findIndex((h) => /^APRESENTA[CÇ][AÃ]O$/i.test(h));
  const idxClasse = header.findIndex((h) => /^CLASSE\s+TERAP[EÊ]UTICA$/i.test(h));
  const idxTipo = header.findIndex((h) => /^TIPO\s+DE\s+PRODUTO/i.test(h));
  const idxRegime = header.findIndex((h) => /^REGIME\s+DE\s+PRE[CÇ]O$/i.test(h));
  const idxPf0 = header.findIndex((h) => /^PF\s+Sem\s+Impostos$/i.test(h));
  const idxPf18 = header.findIndex((h) => /^PF\s+18\s*%$/i.test(h));
  const idxPmc0 = header.findIndex((h) => /^PMC\s+Sem\s+Impostos$/i.test(h));
  const idxPmc18 = header.findIndex((h) => /^PMC\s+18\s*%$/i.test(h));
  const idxPmc20 = header.findIndex((h) => /^PMC\s+20\s*%$/i.test(h));
  const idxHosp = header.findIndex((h) => /^RESTRI[CÇ][AÃ]O\s+HOSPITALAR$/i.test(h));
  const idxCap = header.findIndex((h) => /^CAP$/i.test(h));
  const idxConfaz = header.findIndex((h) => /^CONFAZ\s+87$/i.test(h));
  const idxIcms0 = header.findIndex((h) => /^ICMS\s+0%$/i.test(h));
  const idxComerc = header.findIndex((h) => /^COMERCIALIZA[CÇ][AÃ]O/i.test(h));
  const idxTarja = header.findIndex((h) => /^TARJA$/i.test(h));

  if (
    idxSub === -1 ||
    idxLab === -1 ||
    idxReg === -1 ||
    idxProd === -1 ||
    idxPres === -1 ||
    idxPf0 === -1
  ) {
    return {
      abortedCritical: true,
      abortReason:
        "Cabeçalho CMED incompatível com o esquema esperado (SUBSTÂNCIA, LABORATÓRIO, REGISTRO, PRODUTO, APRESENTAÇÃO, PF Sem Impostos).",
      rowsRead: lines.length - 1,
      rowsNormalized: 0,
      confirmedCount: 0,
      probableCount: 0,
      conflictingCount: 0,
      rejectedCount: lines.length - 1,
      duplicatesSkipped: 0,
      ingredients: [],
      products: [],
      inconsistencies: [
        {
          code: "INVALID_CMED_HEADER",
          severity: "error",
          message: `Colunas obrigatórias ausentes no cabeçalho CMED (total=${header.length}).`,
        },
      ],
    };
  }

  const maxPerSub = params.maxPresentationsPerSubstance ?? 1000;
  const perSubCounter = new Map<string, number>();
  const seenDedupKeys = new Set<string>();
  const ingredientsMap = new Map<
    string,
    {
      displayName: string;
      classes: Set<string>;
      isCombination: boolean;
      confidence: PharmacologyMatchConfidence;
      confirmedProducts: number;
      probableProducts: number;
      unconfirmedProducts: number;
      conflictingProducts: number;
    }
  >();
  const products: NormalizedRegulatoryProductCandidate[] = [];
  const inconsistencies: PharmacologyIngestionInconsistency[] = [];

  let rowsRead = 0;
  let rowsNormalized = 0;
  let confirmedCount = 0;
  let probableCount = 0;
  let conflictingCount = 0;
  let rejectedCount = 0;
  let duplicatesSkipped = 0;

  for (let i = 1; i < lines.length; i++) {
    rowsRead += 1;
    const cols = parseSemicolonCsvLine(lines[i]!);
    const rawSubstance = (cols[idxSub] ?? "").trim();
    const rawProduct = (cols[idxProd] ?? "").trim();
    const rawPresentation = (cols[idxPres] ?? "").trim();
    const rawHolder = (cols[idxLab] ?? "").trim();

    if (!rawSubstance || !rawProduct || !rawPresentation || !rawHolder) {
      rejectedCount += 1;
      if (inconsistencies.length < 40) {
        inconsistencies.push({
          code: "MISSING_REQUIRED_FIELDS",
          severity: "warning",
          message: "Linha CMED rejeitada por ausência de substância, produto, apresentação ou laboratório.",
          sampleRowRef: `row:${i + 1}`,
        });
      }
      continue;
    }

    // Padroniza associacoes separadas por ';' na CMED para ' + '
    const cleanSubstanceDisplay = rawSubstance
      .split(";")
      .map((s) => toTitleCasePortuguese(s.trim()))
      .filter(Boolean)
      .join(" + ");
    const normalizedSubstance = normalizePharmaText(
      rawSubstance
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" + "),
    );

    if (
      params.allowedNormalizedSubstances &&
      !params.allowedNormalizedSubstances.has(normalizedSubstance)
    ) {
      continue;
    }

    const reg13Raw = (cols[idxReg] ?? "").replace(/\D/g, "");
    const reg9 = reg13Raw.length >= 9 ? reg13Raw.slice(0, 9) : null;
    const ggrem = idxGgrem >= 0 ? (cols[idxGgrem] ?? "").replace(/\D/g, "") || null : null;
    const ean1Raw = idxEan1 >= 0 ? (cols[idxEan1] ?? "").replace(/\D/g, "") : "";
    const ean1 = ean1Raw.length >= 8 ? ean1Raw : null;

    if (!reg9) {
      rejectedCount += 1;
      if (inconsistencies.length < 40) {
        inconsistencies.push({
          code: "INVALID_ANVISA_REGISTRATION",
          severity: "warning",
          message: `Registro ANVISA inválido ou ausente para ${rawProduct} (${rawSubstance}).`,
          sampleRowRef: `row:${i + 1}`,
        });
      }
      continue;
    }

    const dedupKey = `anvisa:${reg13Raw || reg9}:${ggrem ?? ean1 ?? toPharmaSlug(rawPresentation).slice(0, 48)}`;
    if (seenDedupKeys.has(dedupKey)) {
      duplicatesSkipped += 1;
      continue;
    }

    const currentSubCount = perSubCounter.get(normalizedSubstance) ?? 0;
    if (currentSubCount >= maxPerSub) {
      continue;
    }

    // Reconciliacao oficial rigorosa por chave ANVISA de 9 digitos (F-04)
    // Nunca utiliza firstSubToken nem confirma quando PRINCIPIO_ATIVO estiver vazio.
    const regHit = params.anvisaRegistryIndex.get(reg9) ?? null;
    let matchConfidence: PharmacologyMatchConfidence = "unconfirmed";
    let quarantineStatus: PharmacologyQuarantineStatus = "none";
    let quarantineReason: string | null = null;

    if (regHit) {
      const agreement = evaluateAnvisaCmedSubstanceAgreement({
        reg9,
        cmedRawSubstance: rawSubstance,
        anvisaRawActiveIngredient: regHit.activeIngredientRaw,
        anvisaProductName: regHit.productName,
        holderName: regHit.holderName ?? rawHolder,
        officialDcbIndex: params.officialDcbIndex,
      });

      matchConfidence = agreement.matchConfidence;
      quarantineStatus = agreement.quarantineStatus;
      quarantineReason = agreement.reason;

      if (agreement.status === "exact_match") {
        confirmedCount += 1;
      } else if (agreement.status === "salt_or_form_divergence") {
        probableCount += 1;
        if (inconsistencies.length < 150 && agreement.reason && agreement.inconsistencyCode) {
          inconsistencies.push({
            code: agreement.inconsistencyCode,
            severity: "warning",
            message: agreement.reason,
            sampleRowRef: `reg:${reg9}`,
          });
        }
      } else {
        conflictingCount += 1;
        if (inconsistencies.length < 150 && agreement.reason && agreement.inconsistencyCode) {
          inconsistencies.push({
            code: agreement.inconsistencyCode,
            severity: "warning",
            message: agreement.reason,
            sampleRowRef: `reg:${reg9}`,
          });
        }
      }
    } else {
      matchConfidence = "probable_text_match";
      quarantineStatus = "quarantined";
      quarantineReason = `Registro ANVISA ${reg9} não localizado em DADOS_ABERTOS_MEDICAMENTOS para "${rawSubstance}" (${rawProduct}). Mantido em quarentena (na dúvida, não confirmar).`;
      probableCount += 1;
      if (inconsistencies.length < 150) {
        inconsistencies.push({
          code: "ANVISA_REG9_NOT_FOUND",
          severity: "warning",
          message: quarantineReason,
          sampleRowRef: `reg:${reg9}`,
        });
      }
    }

    // Reconciliacao com TA_RESTRICAO_MEDICAMENTO (chave forte: produto + principio ativo)
    const restKey = `${normalizePharmaText(rawProduct)}::${normalizedSubstance}`;
    const restHit = params.anvisaRestrictionIndex.get(restKey) ?? null;

    // Reconciliacao exata com CMED GOV (PMVG) pela mesma chave oficial reg13:ggrem
    const pmvgHit = params.cmedPmvgIndex.get(`${reg13Raw}:${ggrem ?? ""}`) ?? null;

    const presParts = parseCmedPresentationParts(rawPresentation);
    const therapeuticClass =
      (idxClasse >= 0 ? cols[idxClasse] || null : null) ??
      regHit?.therapeuticClass ??
      null;

    seenDedupKeys.add(dedupKey);
    perSubCounter.set(normalizedSubstance, currentSubCount + 1);
    rowsNormalized += 1;

    const existingIng = ingredientsMap.get(normalizedSubstance);
    if (existingIng) {
      if (therapeuticClass) existingIng.classes.add(therapeuticClass);
      if (matchConfidence === "official_id_confirmed") {
        existingIng.confidence = "official_id_confirmed";
        existingIng.confirmedProducts += 1;
      } else if (matchConfidence === "probable_text_match") {
        existingIng.probableProducts += 1;
        if (existingIng.confidence !== "official_id_confirmed") {
          existingIng.confidence = "probable_text_match";
        }
      } else if (matchConfidence === "unconfirmed") {
        existingIng.unconfirmedProducts += 1;
        if (
          existingIng.confidence !== "official_id_confirmed" &&
          existingIng.confidence !== "probable_text_match"
        ) {
          existingIng.confidence = "unconfirmed";
        }
      } else if (matchConfidence === "conflicting") {
        existingIng.conflictingProducts += 1;
      }
    } else {
      ingredientsMap.set(normalizedSubstance, {
        displayName: cleanSubstanceDisplay,
        classes: new Set(therapeuticClass ? [therapeuticClass] : []),
        isCombination: rawSubstance.includes(";"),
        confidence: matchConfidence,
        confirmedProducts: matchConfidence === "official_id_confirmed" ? 1 : 0,
        probableProducts: matchConfidence === "probable_text_match" ? 1 : 0,
        unconfirmedProducts: matchConfidence === "unconfirmed" ? 1 : 0,
        conflictingProducts: matchConfidence === "conflicting" ? 1 : 0,
      });
    }

    const commercializedRaw = idxComerc >= 0 ? cols[idxComerc] ?? "" : "";
    const commercializedRecently =
      commercializedRaw.trim() === ""
        ? null
        : parseYesNoFlag(commercializedRaw);

    products.push({
      dedupKey,
      ingredientNormalizedName: normalizedSubstance,
      commercialName: rawProduct,
      productType: idxTipo >= 0 ? cols[idxTipo] || null : regHit?.regulatoryCategory ?? null,
      holderName: rawHolder,
      holderCnpj: idxCnpj >= 0 ? cols[idxCnpj] || null : null,
      anvisaRegistration9: reg9,
      anvisaRegistration13: reg13Raw || null,
      ggremCode: ggrem,
      ean1,
      registrationStatus: regHit?.registrationStatus ?? null,
      registrationExpiresAt: regHit?.expiresAt ?? null,
      therapeuticClass,
      presentationRaw: rawPresentation,
      concentrationText: presParts.concentrationText,
      pharmaceuticalForm: presParts.pharmaceuticalForm,
      routeHint: presParts.routeHint,
      stripeClassification: idxTarja >= 0 ? cols[idxTarja] || null : null,
      dispensingRestriction: restHit?.dispensingRestriction ?? null,
      hospitalRestricted:
        (idxHosp >= 0 ? parseYesNoFlag(cols[idxHosp]) : false) ||
        Boolean(restHit?.hospitalRestricted),
      useRestriction: restHit?.useRestriction ?? null,
      priceRegime: idxRegime >= 0 ? cols[idxRegime] || null : null,
      capApplicable: idxCap >= 0 ? parseYesNoFlag(cols[idxCap]) : false,
      confaz87: idxConfaz >= 0 ? parseYesNoFlag(cols[idxConfaz]) : false,
      icms0: idxIcms0 >= 0 ? parseYesNoFlag(cols[idxIcms0]) : false,
      commercializedRecently,
      pfSemImpostosCents: parseBrlCents(cols[idxPf0]),
      pf18Cents: idxPf18 >= 0 ? parseBrlCents(cols[idxPf18]) : null,
      pmcSemImpostosCents: idxPmc0 >= 0 ? parseBrlCents(cols[idxPmc0]) : null,
      pmc18Cents: idxPmc18 >= 0 ? parseBrlCents(cols[idxPmc18]) : null,
      pmc20Cents: idxPmc20 >= 0 ? parseBrlCents(cols[idxPmc20]) : null,
      pmvgSemImpostosCents: pmvgHit?.pmvgSemImpostosCents ?? null,
      pmvg18Cents: pmvgHit?.pmvg18Cents ?? null,
      matchConfidence,
      quarantineStatus,
      quarantineReason,
    });
  }

  const usedSlugs = new Set<string>();
  const ingredients: NormalizedIngredientCandidate[] = Array.from(
    ingredientsMap.entries(),
  ).map(([normalizedName, info]) => {
    const risk = detectHighRiskCategory(normalizedName);
    const classesArr = Array.from(info.classes).slice(0, 6);
    const identity = classifyIngredientIdentity({
      normalizedName,
      hasConfirmedAnvisaProduct: info.confirmedProducts > 0,
      hasOnlyConflictingProducts:
        info.confirmedProducts === 0 &&
        info.probableProducts === 0 &&
        info.unconfirmedProducts === 0 &&
        info.conflictingProducts > 0,
      hasOnlyUnconfirmedProducts:
        info.confirmedProducts === 0 &&
        info.probableProducts === 0 &&
        info.conflictingProducts === 0 &&
        info.unconfirmedProducts > 0,
      officialDcbIndex: params.officialDcbIndex,
      renameNormalizedSet: params.renameNormalizedSet,
      dcbSourceVersionLabel: params.dcbSourceVersionLabel,
    });

    let slug = toPharmaSlug(info.displayName);
    if (usedSlugs.has(slug)) {
      const hash = crypto
        .createHash("sha256")
        .update(normalizedName)
        .digest("hex")
        .slice(0, 8);
      slug = `${slug.slice(0, 110)}-${hash}`;
    }
    usedSlugs.add(slug);

    return {
      slug,
      normalizedName,
      displayName: info.displayName,
      dcbName: identity.dcbName,
      dcbCode: identity.dcbCode,
      therapeuticClasses: classesArr,
      specialtyTags: inferSpecialtySlugsFromClasses(classesArr),
      isCombination: info.isCombination,
      isHighRiskMedication: risk.isHighRisk,
      highRiskCategory: risk.category,
      matchConfidence: info.confidence,
      identityClassification: identity.classification,
      identityVerificationMethod: identity.method,
      identitySourceVersion: identity.sourceVersion,
    };
  });

  return {
    abortedCritical: false,
    rowsRead,
    rowsNormalized,
    confirmedCount,
    probableCount,
    conflictingCount,
    rejectedCount,
    duplicatesSkipped,
    ingredients,
    products,
    inconsistencies,
  };
}
