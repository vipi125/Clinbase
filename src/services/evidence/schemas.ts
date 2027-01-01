import { z } from "zod";
import {
  ALGORITHM_ORIGIN_TYPES,
  APPRAISAL_FRAMEWORKS,
  BRAZILIAN_ALIGNMENT_STATUSES,
  EVIDENCE_CATEGORIES,
  LOCATION_PRECISIONS,
  MONITORING_EVENT_STATUSES,
  MONITORING_IMPACT_LEVELS,
  SOURCE_ORGANIZATION_KINDS,
  SOURCE_SCOPES,
  SOURCE_VERIFICATION_STATUSES,
} from "./constants";

const UUID = z.string().uuid("Identificador UUID inválido.");

const OPTIONAL_TEXT = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null));

const OPTIONAL_SAFE_URL = z
  .string()
  .trim()
  .max(1000)
  .nullable()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine(
    (v) => {
      if (!v) return true;
      try {
        const parsed = new URL(v);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Informe uma URL válida iniciando com http:// ou https://." },
  );

export const evidenceAppraisalSchema = z
  .object({
    studyType: OPTIONAL_TEXT(160),
    methodologicalDesign: OPTIONAL_TEXT(240),
    population: OPTIONAL_TEXT(400),
    intervention: OPTIONAL_TEXT(400),
    comparator: OPTIONAL_TEXT(400),
    outcomes: OPTIONAL_TEXT(500),
    limitations: OPTIONAL_TEXT(600),
    conflictsOfInterest: OPTIONAL_TEXT(400),
    funding: OPTIONAL_TEXT(400),
    evidenceGrade: OPTIONAL_TEXT(120),
    recommendationStrength: OPTIONAL_TEXT(120),
    appraisalFramework: z.enum(APPRAISAL_FRAMEWORKS).nullable().optional(),
    originalSocietyScale: OPTIONAL_TEXT(160),
  })
  .strict();

export const enrichSourceMetadataSchema = z
  .object({
    organizationId: UUID.nullable().optional(),
    scope: z.enum(SOURCE_SCOPES).optional(),
    evidenceCategory: z.enum(EVIDENCE_CATEGORIES).nullable().optional(),
    journalOrPublisher: OPTIONAL_TEXT(240),
    volume: OPTIONAL_TEXT(40),
    issue: OPTIONAL_TEXT(40),
    pages: OPTIONAL_TEXT(60),
    pmid: OPTIONAL_TEXT(32),
    pmcid: OPTIONAL_TEXT(32),
    nctId: OPTIONAL_TEXT(32),
    issn: OPTIONAL_TEXT(24),
    isbn: OPTIONAL_TEXT(32),
    publishedDate: OPTIONAL_TEXT(16),
    lastUpdatedDate: OPTIONAL_TEXT(16),
    verificationStatus: z.enum(SOURCE_VERIFICATION_STATUSES).optional(),
    supersededBySourceId: UUID.nullable().optional(),
    retractionNote: OPTIONAL_TEXT(800),
    evidenceAppraisal: evidenceAppraisalSchema.nullable().optional(),
  })
  .strict();

export const createClinicalClaimSchema = z
  .object({
    diseaseId: UUID,
    sectionId: UUID.nullable().optional().default(null),
    statementText: z
      .string()
      .trim()
      .min(10, "Descreva a afirmação clínica com clareza (mínimo 10 caracteres).")
      .max(2000),
    recommendationSummary: OPTIONAL_TEXT(1000),
    originalScaleLabel: OPTIONAL_TEXT(160),
    evidenceQualityLabel: OPTIONAL_TEXT(160),
    strengthLabel: OPTIONAL_TEXT(160),
    sortOrder: z.number().int().min(0).max(9999).default(0),
  })
  .strict();

export const createClaimSourceLinkSchema = z
  .object({
    claimId: UUID,
    sourceId: UUID,
    precision: z.enum(LOCATION_PRECISIONS).default("partial"),
    documentPage: OPTIONAL_TEXT(60),
    viewerPage: OPTIONAL_TEXT(60),
    sectionLabel: OPTIONAL_TEXT(240),
    subsectionLabel: OPTIONAL_TEXT(240),
    paragraphLabel: OPTIONAL_TEXT(120),
    recommendationNumber: OPTIONAL_TEXT(80),
    tableLabel: OPTIONAL_TEXT(120),
    figureLabel: OPTIONAL_TEXT(120),
    supplementLabel: OPTIONAL_TEXT(160),
    lineReference: OPTIONAL_TEXT(80),
    deepLinkUrl: OPTIONAL_SAFE_URL,
    locatorInstructions: OPTIONAL_TEXT(600),
    excerptNote: OPTIONAL_TEXT(600),
  })
  .strict()
  .refine(
    (d) => {
      if (d.precision !== "exact") return true;
      return Boolean(
        d.documentPage ||
          d.viewerPage ||
          d.sectionLabel ||
          d.subsectionLabel ||
          d.recommendationNumber ||
          d.tableLabel ||
          d.figureLabel,
      );
    },
    {
      message:
        "Localização 'exact' exige ao menos página, seção, subseção, tabela, figura ou número de recomendação confirmado no documento original.",
    },
  );

export const updateClaimSourceLinkSchema = z
  .object({
    sourceId: UUID.optional(),
    precision: z.enum(LOCATION_PRECISIONS),
    documentPage: OPTIONAL_TEXT(60),
    viewerPage: OPTIONAL_TEXT(60),
    sectionLabel: OPTIONAL_TEXT(240),
    subsectionLabel: OPTIONAL_TEXT(240),
    paragraphLabel: OPTIONAL_TEXT(120),
    recommendationNumber: OPTIONAL_TEXT(80),
    tableLabel: OPTIONAL_TEXT(120),
    figureLabel: OPTIONAL_TEXT(120),
    supplementLabel: OPTIONAL_TEXT(160),
    lineReference: OPTIONAL_TEXT(80),
    deepLinkUrl: OPTIONAL_SAFE_URL,
    locatorInstructions: OPTIONAL_TEXT(600),
    excerptNote: OPTIONAL_TEXT(600),
  })
  .strict()
  .refine(
    (d) => {
      if (d.precision !== "exact") return true;
      return Boolean(
        d.documentPage ||
          d.viewerPage ||
          d.sectionLabel ||
          d.subsectionLabel ||
          d.recommendationNumber ||
          d.tableLabel ||
          d.figureLabel,
      );
    },
    {
      message:
        "Localização 'exact' exige ao menos página, seção, subseção, tabela, figura ou número de recomendação confirmado no documento original.",
    },
  );

export const markSourceSupersededSchema = z
  .object({
    supersededBySourceId: UUID,
    reason: z
      .string()
      .trim()
      .min(10, "Informe o motivo documental da substituição (mínimo 10 caracteres).")
      .max(1000),
    impactLevel: z.enum(MONITORING_IMPACT_LEVELS).optional().default("high"),
  })
  .strict();

export const upsertBrazilianApplicabilitySchema = z
  .object({
    diseaseId: UUID.nullable().optional(),
    claimId: UUID.nullable().optional(),
    alignmentStatus: z.enum(BRAZILIAN_ALIGNMENT_STATUSES),
    internationalEvidenceNote: OPTIONAL_TEXT(1000),
    internationalRecommendationNote: OPTIONAL_TEXT(1000),
    brazilianSocietyNote: OPTIONAL_TEXT(1000),
    msProtocolNote: OPTIONAL_TEXT(1000),
    anvisaRegulatoryStatus: OPTIONAL_TEXT(600),
    susIncorporationStatus: OPTIONAL_TEXT(600),
    susAvailabilityNote: OPTIONAL_TEXT(600),
    divergenceSummary: OPTIONAL_TEXT(1200),
    nationalSourceId: UUID.nullable().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.diseaseId || d.claimId), {
    message: "Informe o capítulo (diseaseId) ou a afirmação clínica (claimId).",
  })
  .refine(
    (d) => {
      if (d.alignmentStatus !== "divergent") return true;
      return Boolean(d.divergenceSummary && d.divergenceSummary.length >= 10);
    },
    {
      message:
        "Classificação 'divergent' exige descrição documental objetiva da divergência em divergenceSummary.",
    },
  );

export const updateBrazilianApplicabilitySchema = z
  .object({
    alignmentStatus: z.enum(BRAZILIAN_ALIGNMENT_STATUSES),
    internationalEvidenceNote: OPTIONAL_TEXT(1000),
    internationalRecommendationNote: OPTIONAL_TEXT(1000),
    brazilianSocietyNote: OPTIONAL_TEXT(1000),
    msProtocolNote: OPTIONAL_TEXT(1000),
    anvisaRegulatoryStatus: OPTIONAL_TEXT(600),
    susIncorporationStatus: OPTIONAL_TEXT(600),
    susAvailabilityNote: OPTIONAL_TEXT(600),
    divergenceSummary: OPTIONAL_TEXT(1200),
    nationalSourceId: UUID.nullable().optional(),
    auditReason: OPTIONAL_TEXT(600),
  })
  .strict()
  .refine(
    (d) => {
      if (d.alignmentStatus !== "divergent") return true;
      return Boolean(d.divergenceSummary && d.divergenceSummary.length >= 10);
    },
    {
      message:
        "Classificação 'divergent' exige descrição documental objetiva da divergência em divergenceSummary.",
    },
  );

export const createRenameEntrySchema = z
  .object({
    medicationId: UUID.nullable().optional().default(null),
    activeIngredient: z.string().trim().min(2).max(240),
    presentation: z.string().trim().min(2).max(240),
    concentration: OPTIONAL_TEXT(120),
    pharmaceuticalForm: z.string().trim().min(2).max(160),
    financingComponent: z.enum([
      "cbaf_atencao_basica",
      "cesaf_estrategico",
      "ceaf_especializado",
      "hospitalar_sus",
      "not_incorporated_sus",
      "commercial_only",
    ]),
    classificationCode: OPTIONAL_TEXT(80),
    plannedIndication: OPTIONAL_TEXT(600),
    dispensingRestrictions: OPTIONAL_TEXT(600),
    pcdtReference: OPTIONAL_TEXT(240),
    referenceSourceId: UUID.nullable().optional().default(null),
    renameVersion: z.string().trim().min(4, "Informe a edição vigente da RENAME (ex.: RENAME 2024).").max(80),
    effectiveDate: OPTIONAL_TEXT(16),
    verificationStatus: z
      .enum(SOURCE_VERIFICATION_STATUSES)
      .optional()
      .default("pending_verification"),
  })
  .strict();

export const createGuidelineAlgorithmSchema = z
  .object({
    diseaseId: UUID.nullable().optional().default(null),
    specialtyId: UUID,
    title: z.string().trim().min(4).max(240),
    description: OPTIONAL_TEXT(1000),
    originType: z.enum(ALGORITHM_ORIGIN_TYPES),
    sourceId: UUID,
    sourceLocationNote: OPTIONAL_TEXT(300),
    versionLabel: OPTIONAL_TEXT(80),
    publishedDate: OPTIONAL_TEXT(16),
    licenseNote: OPTIONAL_TEXT(500),
    allowDownloadPrint: z.boolean().optional().default(false),
    externalUrl: OPTIONAL_SAFE_URL,
    diagramDefinition: OPTIONAL_TEXT(20000),
    isClinicallyReviewed: z.boolean().optional().default(false),
  })
  .strict();

export const createMonitoringEventSchema = z
  .object({
    sourceId: UUID.nullable().optional().default(null),
    organizationId: UUID.nullable().optional().default(null),
    specialtyId: UUID.nullable().optional().default(null),
    eventType: z.string().trim().min(3).max(80),
    impactLevel: z.enum(MONITORING_IMPACT_LEVELS),
    title: z.string().trim().min(5).max(300),
    summary: z.string().trim().min(10).max(2000),
    externalReferenceUrl: OPTIONAL_SAFE_URL,
    externalIdentifier: OPTIONAL_TEXT(120),
    dedupKey: OPTIONAL_TEXT(180),
  })
  .strict();

export const transitionMonitoringEventSchema = z
  .object({
    status: z.enum(MONITORING_EVENT_STATUSES),
    impactLevel: z.enum(MONITORING_IMPACT_LEVELS).optional(),
    assignToSelf: z.boolean().optional(),
    resolutionNotes: OPTIONAL_TEXT(1500),
  })
  .strict()
  .refine(
    (d) => {
      if (d.status !== "dismissed" && d.status !== "no_content_change") {
        return true;
      }
      return Boolean(d.resolutionNotes && d.resolutionNotes.length >= 10);
    },
    {
      message:
        "Informe uma justificativa objetiva (mínimo 10 caracteres) ao descartar ou encerrar sem alteração de conteúdo.",
    },
  );

export const MONITORING_SCAN_PROVIDERS = [
  "europepmc",
  "pubmed",
  "crossref",
  "openalex",
  "clinicaltrials",
  "conitec_portal",
  "ms_rss",
  "anvisa_dados_abertos",
  "br_societies_openalex",
] as const;

export const runMonitoringScanSchema = z
  .object({
    providers: z
      .array(z.enum(MONITORING_SCAN_PROVIDERS))
      .min(1, "Selecione ao menos um provedor de descoberta.")
      .max(9)
      .default(["europepmc", "crossref", "conitec_portal", "anvisa_dados_abertos"]),
    specialtyId: UUID.nullable().optional().default(null),
    organizationId: UUID.nullable().optional().default(null),
    customQuery: OPTIONAL_TEXT(180),
    maxPerProvider: z.number().int().min(1).max(10).default(5),
    includeRetractionAudit: z.boolean().optional().default(true),
    triggerMode: z
      .enum(["manual", "scheduled", "retraction_audit"])
      .optional()
      .default("manual"),
  })
  .strict();

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COUNTRY_CODE_REGEX = /^[A-Z]{2}$/;
const ISSN_REGEX = /^\d{4}-\d{3}[\dX]$/i;

const OPTIONAL_COUNTRY_CODE = z
  .string()
  .trim()
  .toUpperCase()
  .nullable()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => !v || COUNTRY_CODE_REGEX.test(v), {
    message: "Informe código ISO-2 de país com 2 letras (ex.: BR, US, GB).",
  });

const OPTIONAL_ISSN = z
  .string()
  .trim()
  .nullable()
  .optional()
  .transform((v) => (v && v.length > 0 ? v.toUpperCase() : null))
  .refine((v) => !v || ISSN_REGEX.test(v), {
    message: "ISSN inválido. Utilize o formato 0000-0000 ou 0000-000X.",
  });

export const createSourceOrganizationSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .min(2)
      .max(120)
      .regex(SLUG_REGEX, "Slug deve conter apenas letras minúsculas, números e hífens.")
      .optional(),
    acronym: OPTIONAL_TEXT(40),
    name: z.string().trim().min(3, "Informe o nome oficial completo.").max(260),
    kind: z.enum(SOURCE_ORGANIZATION_KINDS),
    scope: z.enum(SOURCE_SCOPES),
    countryCode: OPTIONAL_COUNTRY_CODE,
    officialUrl: OPTIONAL_SAFE_URL,
    guidelinesUrl: OPTIONAL_SAFE_URL,
    issn: OPTIONAL_ISSN,
    description: OPTIONAL_TEXT(1200),
    specialtyIds: z.array(UUID).max(40).optional().default([]),
  })
  .strict();

export const updateSourceOrganizationSchema = z
  .object({
    acronym: OPTIONAL_TEXT(40),
    name: z.string().trim().min(3).max(260).optional(),
    kind: z.enum(SOURCE_ORGANIZATION_KINDS).optional(),
    scope: z.enum(SOURCE_SCOPES).optional(),
    countryCode: OPTIONAL_COUNTRY_CODE,
    officialUrl: OPTIONAL_SAFE_URL,
    guidelinesUrl: OPTIONAL_SAFE_URL,
    issn: OPTIONAL_ISSN,
    description: OPTIONAL_TEXT(1200),
    isActive: z.boolean().optional(),
    specialtyIds: z.array(UUID).max(40).optional(),
  })
  .strict();

export const toggleSourceActiveSchema = z
  .object({
    isActive: z.boolean(),
    reason: OPTIONAL_TEXT(400),
  })
  .strict();
