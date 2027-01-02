import { z } from "zod";
import {
  buildPharmacologicalComposition,
  type PharmacologicalInteractionClass,
} from "@/services/pharmacology/interaction-matcher";

// ============================================================================
// Etapa 13 — Regras Determinísticas de Segurança Editorial, Posologia (F-07),
// Interações (IECA + ARNI), Publicação e Resolução de Quarentena
// ============================================================================

export const MONOGRAPH_WORKFLOW_ACTIONS = [
  "save_draft",
  "submit_review",
  "approve",
  "request_changes",
  "reject",
  "publish",
] as const;

export type MonographWorkflowAction = (typeof MONOGRAPH_WORKFLOW_ACTIONS)[number];

export const DOSAGE_REVIEW_ACTIONS = [
  "confirm_source",
  "replace_source",
  "keep_pending",
  "reject",
  "request_re_review",
] as const;

export type DosageReviewAction = (typeof DOSAGE_REVIEW_ACTIONS)[number];

export const INTERACTION_REVIEW_ACTIONS = [
  "save_association",
  "submit_review",
  "approve",
  "request_changes",
  "reject",
  "publish",
] as const;

export type InteractionReviewAction = (typeof INTERACTION_REVIEW_ACTIONS)[number];

export const QUARANTINE_RESOLUTION_ACTIONS = [
  "confirm_match",
  "reject_match",
  "keep_quarantined",
  "request_investigation",
  "link_existing_ingredient",
] as const;

export type QuarantineResolutionAction =
  (typeof QUARANTINE_RESOLUTION_ACTIONS)[number];

export const QUARANTINE_DOCUMENTARY_BASES = [
  "anvisa_bulario_oficial",
  "anvisa_registro_dados_abertos",
  "cmed_lista_oficial",
  "dcb_lista_consolidada",
  "manual_official_verification",
] as const;

export type QuarantineDocumentaryBasis =
  (typeof QUARANTINE_DOCUMENTARY_BASES)[number];

export const monographWorkflowRequestSchema = z.object({
  action: z.enum(MONOGRAPH_WORKFLOW_ACTIONS),
  expectedUpdatedAt: z.string().min(10).max(80).optional(),
  justification: z.string().trim().max(2000).optional(),
  changeSummary: z.string().trim().max(1000).optional(),
  visibility: z.enum(["authenticated_only", "public_selected"]).optional(),
  draftFields: z
    .object({
      pharmacologicalClass: z.string().trim().min(2).max(200).optional(),
      mechanismOfAction: z.string().trim().max(6000).nullable().optional(),
      pharmacokinetics: z.string().trim().max(6000).nullable().optional(),
      indications: z.string().trim().max(8000).nullable().optional(),
      contraindications: z.string().trim().max(6000).nullable().optional(),
      specialPrecautions: z.string().trim().max(6000).nullable().optional(),
      adverseReactions: z.string().trim().max(6000).nullable().optional(),
      renalAdjustment: z.string().trim().max(4000).nullable().optional(),
      hepaticAdjustment: z.string().trim().max(4000).nullable().optional(),
      pregnancyLactation: z.string().trim().max(4000).nullable().optional(),
      pediatricUse: z.string().trim().max(4000).nullable().optional(),
      geriatricUse: z.string().trim().max(4000).nullable().optional(),
      specialSituations: z.string().trim().max(4000).nullable().optional(),
      monitoring: z.string().trim().max(4000).nullable().optional(),
      brazilianDivergenceSummary: z.string().trim().max(4000).nullable().optional(),
    })
    .optional(),
});

export const dosageReviewRequestSchema = z.object({
  action: z.enum(DOSAGE_REVIEW_ACTIONS),
  sourceId: z.string().uuid().nullable().optional(),
  sourceLocation: z.string().trim().max(500).nullable().optional(),
  justification: z.string().trim().max(2000).optional(),
  correspondenceConfirmed: z.boolean().optional(),
  markAsReviewed: z.boolean().optional(),
  expectedClinicalReviewStatus: z
    .enum(["unreviewed", "draft_extracted", "clinically_reviewed"])
    .optional(),
  expectedSourceId: z.string().uuid().nullable().optional(),
});

export const interactionReviewRequestSchema = z.object({
  action: z.enum(INTERACTION_REVIEW_ACTIONS),
  expectedUpdatedAt: z.string().min(10).max(80).optional(),
  justification: z.string().trim().max(2000).optional(),
  sourceId: z.string().uuid().nullable().optional(),
  sourceCitation: z.string().trim().max(600).nullable().optional(),
  sourceLocation: z.string().trim().max(500).nullable().optional(),
  activeIngredientBId: z.string().uuid().nullable().optional(),
  mechanism: z.string().trim().max(3000).nullable().optional(),
  management: z.string().trim().max(3000).optional(),
  populationContext: z.string().trim().max(1000).nullable().optional(),
  correspondenceConfirmed: z.boolean().optional(),
});

export const quarantineResolveRequestSchema = z.object({
  action: z.enum(QUARANTINE_RESOLUTION_ACTIONS),
  expectedUpdatedAt: z.string().min(10).max(80).optional(),
  justification: z.string().trim().min(10).max(2000),
  documentaryBasis: z.enum(QUARANTINE_DOCUMENTARY_BASES).optional(),
  targetActiveIngredientId: z.string().uuid().optional(),
  confirmedMatchConfidence: z
    .enum(["official_id_confirmed", "strong_documentary_match"])
    .optional(),
  resolveAfterLinking: z.boolean().optional(),
});

// ============================================================================
// Validação de Fontes Posológicas (F-07) e Interações (IECA + ARNI)
// ============================================================================

export interface SourceValidationCandidate {
  readonly id: string;
  readonly title: string;
  readonly institution: string;
  readonly sourceType: string;
  readonly verificationStatus: string;
  readonly retractionNote: string | null;
  readonly isActive: boolean;
  readonly url: string | null;
  readonly doi: string | null;
  readonly pmid: string | null;
}

export interface SourceValidationOutcome {
  readonly ok: boolean;
  readonly code?: string;
  readonly reason?: string;
}

const RENAME_PATTERN = /\brename\b|relação nacional de medicamentos essenciais/i;
const PLACEHOLDER_LOCATION_PATTERN =
  /\[pendente|todo|tbd|a confirmar|sem localização|placeholder/i;

/**
 * Regra F-07 obrigatória:
 * - RENAME NÃO é fonte suficiente para validar posologia clínica (apenas elenco SUS).
 * - Fonte precisa estar ativa, não retratada, não superada e com localização exata.
 */
export function validatePrimarySourceForDosageOrInteraction(params: {
  readonly source: SourceValidationCandidate | null;
  readonly sourceLocation: string | null | undefined;
  readonly correspondenceConfirmed?: boolean;
  readonly context: "dosage" | "interaction";
}): SourceValidationOutcome {
  const { source, sourceLocation, correspondenceConfirmed, context } = params;

  if (!source) {
    return {
      ok: false,
      code: "SOURCE_REQUIRED",
      reason:
        "É obrigatório selecionar uma fonte primária verificável cadastrada no catálogo de fontes.",
    };
  }

  if (!source.isActive) {
    return {
      ok: false,
      code: "SOURCE_INACTIVE",
      reason: "A fonte selecionada está inativa e não pode fundamentar aprovação clínica.",
    };
  }

  if (
    source.verificationStatus === "retracted" ||
    Boolean(source.retractionNote?.trim())
  ) {
    return {
      ok: false,
      code: "SOURCE_RETRACTED",
      reason: "A fonte selecionada possui nota de retratação e não pode ser utilizada.",
    };
  }

  if (source.verificationStatus === "superseded") {
    return {
      ok: false,
      code: "SOURCE_SUPERSEDED",
      reason:
        "A fonte selecionada foi substituída (superseded); vincule a versão vigente da diretriz ou bula.",
    };
  }

  if (
    source.sourceType === "rename" ||
    RENAME_PATTERN.test(source.title) ||
    RENAME_PATTERN.test(source.institution)
  ) {
    return {
      ok: false,
      code: "RENAME_INSUFFICIENT_FOR_CLINICAL_VALIDATION",
      reason:
        context === "dosage"
          ? "A RENAME é um elenco de financiamento do SUS e não é suficiente para validar posologia clínica. Vincule diretriz clínica, PCDT ou bula oficial ANVISA."
          : "A RENAME não é fonte suficiente para validar interação medicamentosa. Vincule diretriz clínica, bula oficial ANVISA ou referência primária.",
    };
  }

  const trimmedLocation = (sourceLocation ?? "").trim();
  if (trimmedLocation.length < 5) {
    return {
      ok: false,
      code: "EXACT_SOURCE_LOCATION_REQUIRED",
      reason:
        "Informe a página, seção, tabela ou recomendação exata na fonte primária (mínimo 5 caracteres).",
    };
  }

  if (PLACEHOLDER_LOCATION_PATTERN.test(trimmedLocation)) {
    return {
      ok: false,
      code: "PLACEHOLDER_LOCATION_NOT_ALLOWED",
      reason:
        "A localização documental ainda contém marcador de pendência; informe a localização exata conferida na fonte.",
    };
  }

  if (!source.url && !source.doi && !source.pmid) {
    return {
      ok: false,
      code: "SOURCE_IDENTIFIER_REQUIRED",
      reason:
        "A fonte primária precisa possuir URL oficial, DOI ou PMID rastreável antes da confirmação.",
    };
  }

  if (correspondenceConfirmed !== true) {
    return {
      ok: false,
      code: "CORRESPONDENCE_ATTESTATION_REQUIRED",
      reason:
        "Confirme explicitamente que verificou a correspondência real entre a fonte primária e a afirmação clínica.",
    };
  }

  return { ok: true };
}

// ============================================================================
// Classificação de Interação (Integrada ao Matcher da Etapa 12C-A) & IECA+ARNI
// ============================================================================

export type InteractionEditorialCategory =
  | "confirmed_published"
  | "editorial_class_rule"
  | "unvalidated_candidate";

export interface InteractionClassificationSummary {
  readonly category: InteractionEditorialCategory;
  readonly categoryLabel: string;
  readonly isAceInhibitorArniWashoutRule: boolean;
  readonly classesA: readonly PharmacologicalInteractionClass[];
  readonly classesB: readonly PharmacologicalInteractionClass[];
}

export function classifyInteractionForEditorialReview(params: {
  readonly editorialStatus: string;
  readonly evidenceLevel: string;
  readonly dedupKey: string | null;
  readonly ingredientAName: string;
  readonly ingredientASlug?: string | null;
  readonly ingredientBName: string | null;
  readonly ingredientBSlug?: string | null;
  readonly activeIngredientBId: string | null;
  readonly interactingSubstanceName: string;
}): InteractionClassificationSummary {
  const compA = buildPharmacologicalComposition({
    displayName: params.ingredientAName,
    ingredientSlug: params.ingredientASlug ?? undefined,
  });
  const compB = buildPharmacologicalComposition({
    displayName: params.ingredientBName ?? params.interactingSubstanceName,
    ingredientSlug: params.ingredientBSlug ?? undefined,
  });

  const hasAceA = compA.pharmacologicalClasses.includes("ACE_INHIBITOR");
  const hasArniA = compA.pharmacologicalClasses.includes("ARNI");
  const hasAceB =
    compB.pharmacologicalClasses.includes("ACE_INHIBITOR") ||
    /\bieca\b|enalapril|captopril|ramipril|lisinopril|perindopril/i.test(
      params.interactingSubstanceName,
    );
  const hasArniB =
    compB.pharmacologicalClasses.includes("ARNI") ||
    /\barni\b|sacubitril/i.test(params.interactingSubstanceName);

  const isAceInhibitorArniWashoutRule =
    (hasAceA && hasArniB) ||
    (hasArniA && hasAceB) ||
    /enalapril.*sacubitril|sacubitril.*enalapril|ieca.*arni/i.test(
      params.dedupKey ?? "",
    );

  const isClassRule =
    params.activeIngredientBId === null || isAceInhibitorArniWashoutRule;

  if (
    params.editorialStatus === "published" &&
    params.evidenceLevel === "confirmed"
  ) {
    return {
      category: "confirmed_published",
      categoryLabel: "Interação confirmada e publicada",
      isAceInhibitorArniWashoutRule,
      classesA: compA.pharmacologicalClasses,
      classesB: compB.pharmacologicalClasses,
    };
  }

  if (isClassRule) {
    return {
      category: "editorial_class_rule",
      categoryLabel:
        params.editorialStatus === "published"
          ? "Regra editorial de classe publicada"
          : "Regra editorial de classe (não publicada)",
      isAceInhibitorArniWashoutRule,
      classesA: compA.pharmacologicalClasses,
      classesB: compB.pharmacologicalClasses,
    };
  }

  return {
    category: "unvalidated_candidate",
    categoryLabel: "Candidato ainda não validado",
    isAceInhibitorArniWashoutRule,
    classesA: compA.pharmacologicalClasses,
    classesB: compB.pharmacologicalClasses,
  };
}

// ============================================================================
// Integridade Pré-Aprovação / Pré-Publicação e Prévia de Impacto de Monografia
// ============================================================================

export interface MonographIntegrityBlocker {
  readonly code: string;
  readonly severity: "critical" | "warning";
  readonly message: string;
}

export interface MonographReadinessInput {
  readonly genericName: string;
  readonly pharmacologicalClass: string | null;
  readonly indications: string | null;
  readonly contraindications: string | null;
  readonly monographWorkflowStage: string;
  readonly activeIngredientIdentityClassification: string | null;
  readonly activeIngredientMatchConfidence: string | null;
  readonly validLinkedSourcesCount: number;
  readonly retractedOrSupersededSourcesCount: number;
  readonly dosagesTotal: number;
  readonly dosagesReviewedCount: number;
  readonly dosagesMissingSourceCount: number;
  readonly interactionsTotal: number;
  readonly interactionsPublishedCount: number;
}

export interface MonographIntegrityEvaluation {
  readonly canApprove: boolean;
  readonly canPublish: boolean;
  readonly blockers: readonly MonographIntegrityBlocker[];
  readonly warnings: readonly MonographIntegrityBlocker[];
}

export function evaluateMonographEditorialReadiness(
  input: MonographReadinessInput,
): MonographIntegrityEvaluation {
  const blockers: MonographIntegrityBlocker[] = [];
  const warnings: MonographIntegrityBlocker[] = [];

  if (!input.pharmacologicalClass?.trim()) {
    blockers.push({
      code: "MISSING_PHARMACOLOGICAL_CLASS",
      severity: "critical",
      message: "Classe farmacológica obrigatória ausente.",
    });
  }

  if (!input.indications?.trim()) {
    blockers.push({
      code: "MISSING_INDICATIONS",
      severity: "critical",
      message: "Seção clínica de indicações ainda não preenchida.",
    });
  }

  if (!input.contraindications?.trim()) {
    blockers.push({
      code: "MISSING_CONTRAINDICATIONS",
      severity: "critical",
      message: "Seção clínica de contraindicações ainda não preenchida.",
    });
  }

  if (input.validLinkedSourcesCount === 0) {
    blockers.push({
      code: "MISSING_VERIFIABLE_SOURCE",
      severity: "critical",
      message:
        "Nenhuma fonte científica ativa e não retratada está vinculada à monografia.",
    });
  }

  if (input.retractedOrSupersededSourcesCount > 0) {
    blockers.push({
      code: "RETRACTED_OR_SUPERSEDED_SOURCE",
      severity: "critical",
      message: `${input.retractedOrSupersededSourcesCount} fonte(s) vinculada(s) está(ão) retratada(s) ou superada(s) e precisa(m) ser substituída(s).`,
    });
  }

  if (
    input.activeIngredientIdentityClassification === "conflicting" ||
    input.activeIngredientMatchConfidence === "conflicting"
  ) {
    blockers.push({
      code: "CONFLICTING_ACTIVE_INGREDIENT_IDENTITY",
      severity: "critical",
      message:
        "O princípio ativo vinculado está marcado como conflitante; resolva a identidade regulatória antes da aprovação.",
    });
  }

  if (input.dosagesMissingSourceCount > 0) {
    warnings.push({
      code: "DOSAGES_PENDING_SOURCE_F07",
      severity: "warning",
      message: `${input.dosagesMissingSourceCount} esquema(s) posológico(s) aguarda(m) vínculo de fonte primária (F-07) e permanecerá(ão) oculto(s) ao público mesmo após publicação da monografia.`,
    });
  }

  const unreviewedDosages = input.dosagesTotal - input.dosagesReviewedCount;
  if (unreviewedDosages > 0) {
    warnings.push({
      code: "DOSAGES_NOT_AUTO_PUBLISHED",
      severity: "warning",
      message: `${unreviewedDosages} de ${input.dosagesTotal} posologia(s) ainda não está(ão) revisada(s) clinicamente e NÃO será(ão) publicada(s) automaticamente.`,
    });
  }

  const unpublishedInteractions =
    input.interactionsTotal - input.interactionsPublishedCount;
  if (unpublishedInteractions > 0) {
    warnings.push({
      code: "INTERACTIONS_NOT_AUTO_PUBLISHED",
      severity: "warning",
      message: `${unpublishedInteractions} de ${input.interactionsTotal} interação(ões) permanece(m) em rascunho/revisão e NÃO será(ão) publicada(s) automaticamente.`,
    });
  }

  const canApprove = blockers.length === 0;
  const canPublish =
    canApprove && input.monographWorkflowStage === "approved";

  return {
    canApprove,
    canPublish,
    blockers,
    warnings,
  };
}

// ============================================================================
// Validação de Resolução de Quarentena (Nunca apenas similaridade textual)
// ============================================================================

const TEXT_SIMILARITY_ONLY_PATTERN =
  /apenas\s+similaridade|somente\s+similaridade|parecido\s+no\s+nome|nome\s+semelhante/i;

export function validateQuarantineResolutionInput(params: {
  readonly action: QuarantineResolutionAction;
  readonly justification: string;
  readonly documentaryBasis?: QuarantineDocumentaryBasis;
  readonly targetActiveIngredientId?: string;
}): { readonly ok: boolean; readonly code?: string; readonly reason?: string } {
  const trimmedJustification = params.justification.trim();
  if (trimmedJustification.length < 10) {
    return {
      ok: false,
      code: "JUSTIFICATION_TOO_SHORT",
      reason:
        "Informe justificativa documental objetiva (mínimo 10 caracteres).",
    };
  }

  if (
    (params.action === "confirm_match" ||
      params.action === "link_existing_ingredient") &&
    TEXT_SIMILARITY_ONLY_PATTERN.test(trimmedJustification)
  ) {
    return {
      ok: false,
      code: "TEXT_SIMILARITY_NOT_ALLOWED",
      reason:
        "Similaridade textual isolada não é critério aceito para confirmar identidade farmacológica. Registre conferência documental oficial (registro ANVISA, bula ou CMED).",
    };
  }

  if (params.action === "confirm_match" && !params.documentaryBasis) {
    return {
      ok: false,
      code: "DOCUMENTARY_BASIS_REQUIRED",
      reason:
        "Selecione a base documental oficial consultada antes de confirmar a correspondência.",
    };
  }

  if (
    params.action === "link_existing_ingredient" &&
    !params.targetActiveIngredientId
  ) {
    return {
      ok: false,
      code: "TARGET_INGREDIENT_REQUIRED",
      reason:
        "Selecione o princípio ativo existente de destino para vincular o registro regulatório.",
    };
  }

  return { ok: true };
}
