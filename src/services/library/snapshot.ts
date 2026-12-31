import { z } from "zod";
import {
  ALGORITHM_ORIGIN_TYPES,
  BRAZILIAN_ALIGNMENT_STATUSES,
  EVIDENCE_CATEGORIES,
  LOCATION_PRECISIONS,
  SOURCE_VERIFICATION_STATUSES,
  type AlgorithmOriginType,
  type BrazilianAlignmentStatus,
  type EvidenceCategory,
  type LocationPrecision,
  type SourceVerificationStatus,
} from "@/services/evidence/constants";
import type { LibraryContentVisibility } from "./types";

export const DISEASE_SECTION_TYPES = [
  "definition",
  "pathophysiology",
  "classification",
  "clinical_presentation",
  "diagnosis",
  "complementary_exams",
  "differential_diagnosis",
  "risk_stratification",
  "non_pharmacological_treatment",
  "pharmacological_treatment",
  "outpatient_management",
  "inpatient_management",
  "decompensation",
  "refractory_cases",
  "contraindications_precautions",
  "admission_criteria",
  "referral_criteria",
  "flowchart",
  "custom",
] as const;

export type DiseaseSectionType = (typeof DISEASE_SECTION_TYPES)[number];

export const THERAPEUTIC_LINE_CATEGORIES = [
  "first_line",
  "second_line",
  "alternative",
  "allergy_option",
  "treatment_failure",
  "refractory",
  "special_situation",
] as const;

export type TherapeuticLineCategory =
  (typeof THERAPEUTIC_LINE_CATEGORIES)[number];

export const THERAPEUTIC_LINE_CARE_SETTINGS = [
  "outpatient",
  "inpatient",
  "emergency",
  "icu",
  "any",
] as const;

export type TherapeuticLineCareSetting =
  (typeof THERAPEUTIC_LINE_CARE_SETTINGS)[number];

export const SOURCE_TYPES = [
  "clinical_guideline",
  "pcdt",
  "rename",
  "anvisa_bula",
  "cmed",
  "scientific_article",
  "textbook",
  "government_protocol",
] as const;

export type ClinicalSourceType = (typeof SOURCE_TYPES)[number];

export const DISEASE_SECTION_LABELS: Readonly<
  Record<DiseaseSectionType, string>
> = {
  definition: "Definição",
  pathophysiology: "Fisiopatologia",
  classification: "Classificação",
  clinical_presentation: "Manifestações clínicas",
  diagnosis: "Diagnóstico",
  complementary_exams: "Exames complementares",
  differential_diagnosis: "Diagnósticos diferenciais",
  risk_stratification: "Estratificação de risco",
  non_pharmacological_treatment: "Tratamento não farmacológico",
  pharmacological_treatment: "Tratamento farmacológico",
  outpatient_management: "Manejo ambulatorial",
  inpatient_management: "Manejo hospitalar",
  decompensation: "Situações de descompensação",
  refractory_cases: "Casos refratários",
  contraindications_precautions: "Contraindicações e precauções",
  admission_criteria: "Critérios de internação",
  referral_criteria: "Critérios de encaminhamento",
  flowchart: "Fluxograma clínico",
  custom: "Seção clínica",
};

export const THERAPEUTIC_LINE_CATEGORY_LABELS: Readonly<
  Record<TherapeuticLineCategory, string>
> = {
  first_line: "Primeira linha",
  second_line: "Segunda linha",
  alternative: "Alternativas terapêuticas",
  allergy_option: "Opção em alergia",
  treatment_failure: "Falha terapêutica",
  refractory: "Casos refratários",
  special_situation: "Situações especiais",
};

export const THERAPEUTIC_LINE_CATEGORY_ORDER: Readonly<
  Record<TherapeuticLineCategory, number>
> = {
  first_line: 1,
  second_line: 2,
  alternative: 3,
  allergy_option: 4,
  treatment_failure: 5,
  refractory: 6,
  special_situation: 7,
};

export const THERAPEUTIC_CARE_SETTING_LABELS: Readonly<
  Record<TherapeuticLineCareSetting, string>
> = {
  outpatient: "Ambulatorial",
  inpatient: "Hospitalar",
  emergency: "Emergência",
  icu: "Terapia intensiva",
  any: "Geral",
};

export const SOURCE_TYPE_LABELS: Readonly<Record<ClinicalSourceType, string>> = {
  clinical_guideline: "Diretriz clínica",
  pcdt: "PCDT / CONITEC",
  rename: "RENAME",
  anvisa_bula: "Bula / ANVISA",
  cmed: "CMED / ANVISA",
  scientific_article: "Artigo científico",
  textbook: "Obra de referência",
  government_protocol: "Protocolo oficial",
};

function sanitizeSafeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

const snapshotSectionSchema = z.object({
  id: z.string().trim().min(1),
  sectionType: z.enum(DISEASE_SECTION_TYPES).default("custom"),
  title: z.string().trim().min(1),
  contentMd: z.string().trim().min(1),
  copyableText: z.string().trim().nullable().optional(),
  sortOrder: z.number().int().default(0),
});

const snapshotTherapeuticMedicationSchema = z.object({
  medicationId: z.string().trim().nullable().optional(),
  medicationName: z.string().trim().min(1),
  doseNote: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
});

const snapshotTherapeuticLineSchema = z.object({
  id: z.string().trim().min(1),
  category: z.enum(THERAPEUTIC_LINE_CATEGORIES),
  careSetting: z.enum(THERAPEUTIC_LINE_CARE_SETTINGS).optional(),
  title: z.string().trim().min(1),
  clinicalCondition: z.string().trim().nullable().optional(),
  recommendationMd: z.string().trim().min(1),
  contraindicationsNote: z.string().trim().nullable().optional(),
  medications: z.array(snapshotTherapeuticMedicationSchema).optional(),
  sortOrder: z.number().int().default(0),
});

const snapshotReferenceSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  institution: z.string().trim().nullable().optional(),
  author: z.string().trim().nullable().optional(),
  journalOrPublisher: z.string().trim().nullable().optional(),
  volume: z.string().trim().nullable().optional(),
  issue: z.string().trim().nullable().optional(),
  pages: z.string().trim().nullable().optional(),
  publicationYear: z.number().int().min(1900).max(2100).nullable().optional(),
  sourceType: z.enum(SOURCE_TYPES).nullable().optional(),
  evidenceCategory: z.enum(EVIDENCE_CATEGORIES).nullable().optional(),
  versionLabel: z.string().trim().nullable().optional(),
  citationDetail: z.string().trim().nullable().optional(),
  doi: z.string().trim().nullable().optional(),
  pmid: z.string().trim().nullable().optional(),
  pmcid: z.string().trim().nullable().optional(),
  nctId: z.string().trim().nullable().optional(),
  url: z.string().trim().nullable().optional(),
  accessedAt: z.string().trim().nullable().optional(),
  verificationStatus: z.enum(SOURCE_VERIFICATION_STATUSES).nullable().optional(),
  lastVerifiedAt: z.string().trim().nullable().optional(),
  retractionNote: z.string().trim().nullable().optional(),
});

const snapshotClaimLinkSchema = z.object({
  linkId: z.string().trim().min(1),
  sourceId: z.string().trim().min(1),
  sourceTitle: z.string().trim().min(1),
  sourceInstitution: z.string().trim().nullable().optional(),
  sourceVersionLabel: z.string().trim().nullable().optional(),
  sourcePublicationYear: z.number().int().min(1900).max(2100).nullable().optional(),
  sourceUrl: z.string().trim().nullable().optional(),
  doi: z.string().trim().nullable().optional(),
  pmid: z.string().trim().nullable().optional(),
  verificationStatus: z.enum(SOURCE_VERIFICATION_STATUSES).nullable().optional(),
  lastVerifiedAt: z.string().trim().nullable().optional(),
  retractionNote: z.string().trim().nullable().optional(),
  hasPosteriorUpdateAlert: z.boolean().optional(),
  abntCitation: z.string().trim().nullable().optional(),
  vancouverCitation: z.string().trim().nullable().optional(),
  precision: z.enum(LOCATION_PRECISIONS).default("partial"),
  locationSummary: z.string().trim().min(1),
  deepLinkUrl: z.string().trim().nullable().optional(),
  locatorInstructions: z.string().trim().nullable().optional(),
  excerptNote: z.string().trim().nullable().optional(),
});

const snapshotBrazilianApplicabilitySchema = z.object({
  id: z.string().trim().min(1),
  claimId: z.string().trim().nullable().optional(),
  alignmentStatus: z.enum(BRAZILIAN_ALIGNMENT_STATUSES),
  internationalEvidenceNote: z.string().trim().nullable().optional(),
  internationalRecommendationNote: z.string().trim().nullable().optional(),
  brazilianSocietyNote: z.string().trim().nullable().optional(),
  msProtocolNote: z.string().trim().nullable().optional(),
  anvisaRegulatoryStatus: z.string().trim().nullable().optional(),
  susIncorporationStatus: z.string().trim().nullable().optional(),
  susAvailabilityNote: z.string().trim().nullable().optional(),
  divergenceSummary: z.string().trim().nullable().optional(),
  nationalSourceTitle: z.string().trim().nullable().optional(),
  nationalSourceInstitution: z.string().trim().nullable().optional(),
  nationalSourceVersion: z.string().trim().nullable().optional(),
  nationalSourceUrl: z.string().trim().nullable().optional(),
  lastVerifiedAt: z.string().trim().nullable().optional(),
});

const snapshotClaimSchema = z.object({
  id: z.string().trim().min(1),
  sectionId: z.string().trim().nullable().optional(),
  statementText: z.string().trim().min(1),
  recommendationSummary: z.string().trim().nullable().optional(),
  originalScaleLabel: z.string().trim().nullable().optional(),
  evidenceQualityLabel: z.string().trim().nullable().optional(),
  strengthLabel: z.string().trim().nullable().optional(),
  sortOrder: z.number().int().default(0),
  links: z.array(snapshotClaimLinkSchema).default([]),
  brazilianApplicability: snapshotBrazilianApplicabilitySchema
    .nullable()
    .optional(),
});

const snapshotAlgorithmSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  description: z.string().trim().nullable().optional(),
  originType: z.enum(ALGORITHM_ORIGIN_TYPES),
  sourceTitle: z.string().trim().min(1),
  sourceInstitution: z.string().trim().min(1),
  sourceUrl: z.string().trim().nullable().optional(),
  sourceLocationNote: z.string().trim().nullable().optional(),
  versionLabel: z.string().trim().nullable().optional(),
  publishedDate: z.string().trim().nullable().optional(),
  lastVerifiedAt: z.string().trim().nullable().optional(),
  licenseNote: z.string().trim().nullable().optional(),
  allowDownloadPrint: z.boolean().default(false),
  externalUrl: z.string().trim().nullable().optional(),
  diagramDefinition: z.string().trim().nullable().optional(),
});

const diseaseSnapshotPayloadSchema = z.object({
  schemaVersion: z.number().int().min(1),
  entityType: z.literal("disease"),
  entityId: z.string().trim().min(1),
  capturedAt: z.string().trim().min(1),
  data: z.object({
    slug: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1),
    summary: z.string().trim().min(1),
    synonyms: z.array(z.string().trim().min(1)).optional(),
    popularTerms: z.array(z.string().trim().min(1)).optional(),
    icd10Codes: z.array(z.string().trim().min(1)).optional(),
    sections: z.array(snapshotSectionSchema).default([]),
    therapeuticLines: z.array(snapshotTherapeuticLineSchema).optional(),
    references: z.array(snapshotReferenceSchema).optional(),
    claims: z.array(snapshotClaimSchema).optional(),
    brazilianApplicability: z
      .array(snapshotBrazilianApplicabilitySchema)
      .optional(),
    algorithms: z.array(snapshotAlgorithmSchema).optional(),
  }),
  resolvedReferences: z
    .object({
      sourceIds: z.array(z.string().trim().min(1)).default([]),
      medicationVersionIds: z.array(z.string().trim().min(1)).optional(),
      presentationIds: z.array(z.string().trim().min(1)).optional(),
      dosageIds: z.array(z.string().trim().min(1)).optional(),
      dispensingRuleIds: z.array(z.string().trim().min(1)).optional(),
      prescriptionVersionIds: z.array(z.string().trim().min(1)).optional(),
    })
    .optional(),
});

export interface ChapterSectionItem {
  readonly id: string;
  readonly anchorId: string;
  readonly sectionType: DiseaseSectionType;
  readonly title: string;
  readonly contentMd: string;
  readonly copyableText: string | null;
  readonly sortOrder: number;
}

export interface ChapterTherapeuticMedicationItem {
  readonly medicationId: string | null;
  readonly medicationName: string;
  readonly doseNote: string | null;
  readonly notes: string | null;
}

export interface ChapterTherapeuticLineItem {
  readonly id: string;
  readonly category: TherapeuticLineCategory;
  readonly careSetting: TherapeuticLineCareSetting | null;
  readonly title: string;
  readonly clinicalCondition: string | null;
  readonly recommendationMd: string;
  readonly contraindicationsNote: string | null;
  readonly medications: readonly ChapterTherapeuticMedicationItem[];
  readonly sortOrder: number;
}

export interface ChapterReferenceItem {
  readonly id: string;
  readonly title: string;
  readonly institution: string | null;
  readonly author: string | null;
  readonly journalOrPublisher?: string | null;
  readonly volume?: string | null;
  readonly issue?: string | null;
  readonly pages?: string | null;
  readonly publicationYear: number | null;
  readonly sourceType: ClinicalSourceType | null;
  readonly evidenceCategory?: EvidenceCategory | null;
  readonly versionLabel: string | null;
  readonly citationDetail: string | null;
  readonly doi: string | null;
  readonly pmid?: string | null;
  readonly pmcid?: string | null;
  readonly nctId?: string | null;
  readonly url: string | null;
  readonly accessedAt: string | null;
  readonly verificationStatus?: SourceVerificationStatus | null;
  readonly lastVerifiedAt?: string | null;
  readonly retractionNote?: string | null;
}

export interface ChapterClaimSourceLinkItem {
  readonly linkId: string;
  readonly sourceId: string;
  readonly sourceTitle: string;
  readonly sourceInstitution: string | null;
  readonly sourceVersionLabel?: string | null;
  readonly sourcePublicationYear?: number | null;
  readonly sourceUrl: string | null;
  readonly doi: string | null;
  readonly pmid: string | null;
  readonly verificationStatus: SourceVerificationStatus | null;
  readonly lastVerifiedAt: string | null;
  readonly retractionNote?: string | null;
  readonly hasPosteriorUpdateAlert?: boolean;
  readonly abntCitation: string | null;
  readonly vancouverCitation: string | null;
  readonly precision: LocationPrecision;
  readonly locationSummary: string;
  readonly deepLinkUrl: string | null;
  readonly locatorInstructions: string | null;
  readonly excerptNote: string | null;
}

export interface ChapterBrazilianApplicabilityItem {
  readonly id: string;
  readonly claimId?: string | null;
  readonly alignmentStatus: BrazilianAlignmentStatus;
  readonly internationalEvidenceNote: string | null;
  readonly internationalRecommendationNote: string | null;
  readonly brazilianSocietyNote: string | null;
  readonly msProtocolNote: string | null;
  readonly anvisaRegulatoryStatus: string | null;
  readonly susIncorporationStatus: string | null;
  readonly susAvailabilityNote: string | null;
  readonly divergenceSummary: string | null;
  readonly nationalSourceTitle?: string | null;
  readonly nationalSourceInstitution?: string | null;
  readonly nationalSourceVersion?: string | null;
  readonly nationalSourceUrl?: string | null;
  readonly lastVerifiedAt: string | null;
}

export interface ChapterClaimEvidenceItem {
  readonly id: string;
  readonly sectionId: string | null;
  readonly statementText: string;
  readonly recommendationSummary: string | null;
  readonly originalScaleLabel: string | null;
  readonly evidenceQualityLabel: string | null;
  readonly strengthLabel: string | null;
  readonly sortOrder: number;
  readonly links: readonly ChapterClaimSourceLinkItem[];
  readonly brazilianApplicability?: ChapterBrazilianApplicabilityItem | null;
}

export interface ChapterAlgorithmItem {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly originType: AlgorithmOriginType;
  readonly sourceTitle: string;
  readonly sourceInstitution: string;
  readonly sourceUrl: string | null;
  readonly sourceLocationNote: string | null;
  readonly versionLabel: string | null;
  readonly publishedDate: string | null;
  readonly lastVerifiedAt: string | null;
  readonly licenseNote: string | null;
  readonly allowDownloadPrint: boolean;
  readonly externalUrl: string | null;
  readonly diagramDefinition: string | null;
}

export interface ChapterVersionHistoryItem {
  readonly versionNumber: number;
  readonly changeSummary: string;
  readonly publishedAt: string;
  readonly isRestoration: boolean;
}

export interface ParsedDiseaseSnapshot {
  readonly schemaVersion: number;
  readonly capturedAt: string;
  readonly name: string;
  readonly summary: string;
  readonly synonyms: readonly string[];
  readonly icd10Codes: readonly string[];
  readonly sections: readonly ChapterSectionItem[];
  readonly therapeuticLines: readonly ChapterTherapeuticLineItem[];
  readonly embeddedReferences: readonly ChapterReferenceItem[];
  readonly claims: readonly ChapterClaimEvidenceItem[];
  readonly brazilianApplicability: readonly ChapterBrazilianApplicabilityItem[];
  readonly algorithms: readonly ChapterAlgorithmItem[];
  readonly referencedSourceIds: readonly string[];
}

export interface PublishedDiseaseChapterData {
  readonly diseaseId: string;
  readonly slug: string;
  readonly specialty: {
    readonly id: string;
    readonly slug: string;
    readonly name: string;
  };
  readonly parentChapter: {
    readonly slug: string;
    readonly name: string;
  } | null;
  readonly visibility: LibraryContentVisibility;
  readonly isDemoPlaceholder: boolean;
  readonly versionNumber: number;
  readonly versionChangeSummary: string;
  readonly publishedAt: string;
  readonly lastReviewedAt: string | null;
  readonly snapshotCapturedAt: string;
  readonly name: string;
  readonly summary: string;
  readonly synonyms: readonly string[];
  readonly icd10Codes: readonly string[];
  readonly sections: readonly ChapterSectionItem[];
  readonly therapeuticLines: readonly ChapterTherapeuticLineItem[];
  readonly references: readonly ChapterReferenceItem[];
  readonly claims?: readonly ChapterClaimEvidenceItem[];
  readonly brazilianApplicability?: readonly ChapterBrazilianApplicabilityItem[];
  readonly algorithms?: readonly ChapterAlgorithmItem[];
  readonly referencesLoadFailed: boolean;
  readonly versionHistory: readonly ChapterVersionHistoryItem[];
}

function slugifyAnchor(raw: string, index: number): string {
  const base = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base ? `secao-${base}-${index + 1}` : `secao-${index + 1}`;
}

/**
 * Valida e normaliza o payload JSONB `published_snapshot` de uma doenca.
 * Retorna `null` se o snapshot estiver ausente, malformado ou apontar para outra entidade.
 * Nunca faz fallback para tabelas operacionais de rascunho.
 */
export function parseDiseasePublishedSnapshot(
  rawPayload: unknown,
  expectedDiseaseId: string,
): ParsedDiseaseSnapshot | null {
  const parsed = diseaseSnapshotPayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return null;
  }

  const snapshot = parsed.data;
  if (snapshot.entityId !== expectedDiseaseId) {
    return null;
  }

  const sortedSections = [...snapshot.data.sections]
    .sort((a, b) => {
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.title.localeCompare(b.title, "pt-BR");
    })
    .map((sec, idx): ChapterSectionItem => ({
      id: sec.id,
      anchorId: slugifyAnchor(sec.title, idx),
      sectionType: sec.sectionType,
      title: sec.title,
      contentMd: sec.contentMd,
      copyableText: sec.copyableText ?? null,
      sortOrder: sec.sortOrder,
    }));

  const sortedTherapeuticLines = [...(snapshot.data.therapeuticLines ?? [])]
    .sort((a, b) => {
      const catDiff =
        THERAPEUTIC_LINE_CATEGORY_ORDER[a.category] -
        THERAPEUTIC_LINE_CATEGORY_ORDER[b.category];
      if (catDiff !== 0) return catDiff;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.title.localeCompare(b.title, "pt-BR");
    })
    .map((line): ChapterTherapeuticLineItem => ({
      id: line.id,
      category: line.category,
      careSetting: line.careSetting ?? null,
      title: line.title,
      clinicalCondition: line.clinicalCondition ?? null,
      recommendationMd: line.recommendationMd,
      contraindicationsNote: line.contraindicationsNote ?? null,
      medications: (line.medications ?? []).map((med) => ({
        medicationId: med.medicationId ?? null,
        medicationName: med.medicationName,
        doseNote: med.doseNote ?? null,
        notes: med.notes ?? null,
      })),
      sortOrder: line.sortOrder,
    }));

  const embeddedReferences: ChapterReferenceItem[] = (
    snapshot.data.references ?? []
  ).map((ref) => ({
    id: ref.id,
    title: ref.title,
    institution: ref.institution ?? null,
    author: ref.author ?? null,
    journalOrPublisher: ref.journalOrPublisher ?? null,
    volume: ref.volume ?? null,
    issue: ref.issue ?? null,
    pages: ref.pages ?? null,
    publicationYear: ref.publicationYear ?? null,
    sourceType: ref.sourceType ?? null,
    evidenceCategory: ref.evidenceCategory ?? null,
    versionLabel: ref.versionLabel ?? null,
    citationDetail: ref.citationDetail ?? null,
    doi: ref.doi ?? null,
    pmid: ref.pmid ?? null,
    pmcid: ref.pmcid ?? null,
    nctId: ref.nctId ?? null,
    url: sanitizeSafeExternalUrl(ref.url),
    accessedAt: ref.accessedAt ?? null,
    verificationStatus: ref.verificationStatus ?? null,
    lastVerifiedAt: ref.lastVerifiedAt ?? null,
    retractionNote: ref.retractionNote ?? null,
  }));

  const normalizeApplicability = (
    item: z.infer<typeof snapshotBrazilianApplicabilitySchema>,
  ): ChapterBrazilianApplicabilityItem => ({
    id: item.id,
    claimId: item.claimId ?? null,
    alignmentStatus: item.alignmentStatus,
    internationalEvidenceNote: item.internationalEvidenceNote ?? null,
    internationalRecommendationNote:
      item.internationalRecommendationNote ?? null,
    brazilianSocietyNote: item.brazilianSocietyNote ?? null,
    msProtocolNote: item.msProtocolNote ?? null,
    anvisaRegulatoryStatus: item.anvisaRegulatoryStatus ?? null,
    susIncorporationStatus: item.susIncorporationStatus ?? null,
    susAvailabilityNote: item.susAvailabilityNote ?? null,
    divergenceSummary: item.divergenceSummary ?? null,
    nationalSourceTitle: item.nationalSourceTitle ?? null,
    nationalSourceInstitution: item.nationalSourceInstitution ?? null,
    nationalSourceVersion: item.nationalSourceVersion ?? null,
    nationalSourceUrl: sanitizeSafeExternalUrl(item.nationalSourceUrl),
    lastVerifiedAt: item.lastVerifiedAt ?? null,
  });

  const brazilianApplicability: ChapterBrazilianApplicabilityItem[] = (
    snapshot.data.brazilianApplicability ?? []
  ).map(normalizeApplicability);

  const applicabilityByClaimId = new Map<
    string,
    ChapterBrazilianApplicabilityItem
  >();
  for (const item of brazilianApplicability) {
    if (item.claimId && !applicabilityByClaimId.has(item.claimId)) {
      applicabilityByClaimId.set(item.claimId, item);
    }
  }

  const claims: ChapterClaimEvidenceItem[] = [...(snapshot.data.claims ?? [])]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((claim) => ({
      id: claim.id,
      sectionId: claim.sectionId ?? null,
      statementText: claim.statementText,
      recommendationSummary: claim.recommendationSummary ?? null,
      originalScaleLabel: claim.originalScaleLabel ?? null,
      evidenceQualityLabel: claim.evidenceQualityLabel ?? null,
      strengthLabel: claim.strengthLabel ?? null,
      sortOrder: claim.sortOrder,
      links: claim.links.map((link) => ({
        linkId: link.linkId,
        sourceId: link.sourceId,
        sourceTitle: link.sourceTitle,
        sourceInstitution: link.sourceInstitution ?? null,
        sourceVersionLabel: link.sourceVersionLabel ?? null,
        sourcePublicationYear: link.sourcePublicationYear ?? null,
        sourceUrl: sanitizeSafeExternalUrl(link.sourceUrl),
        doi: link.doi ?? null,
        pmid: link.pmid ?? null,
        verificationStatus: link.verificationStatus ?? null,
        lastVerifiedAt: link.lastVerifiedAt ?? null,
        retractionNote: link.retractionNote ?? null,
        hasPosteriorUpdateAlert: Boolean(link.hasPosteriorUpdateAlert),
        abntCitation: link.abntCitation ?? null,
        vancouverCitation: link.vancouverCitation ?? null,
        precision: link.precision,
        locationSummary: link.locationSummary,
        deepLinkUrl: sanitizeSafeExternalUrl(link.deepLinkUrl),
        locatorInstructions: link.locatorInstructions ?? null,
        excerptNote: link.excerptNote ?? null,
      })),
      brazilianApplicability: claim.brazilianApplicability
        ? normalizeApplicability(claim.brazilianApplicability)
        : (applicabilityByClaimId.get(claim.id) ?? null),
    }));

  const algorithms: ChapterAlgorithmItem[] = (
    snapshot.data.algorithms ?? []
  ).map((alg) => ({
    id: alg.id,
    title: alg.title,
    description: alg.description ?? null,
    originType: alg.originType,
    sourceTitle: alg.sourceTitle,
    sourceInstitution: alg.sourceInstitution,
    sourceUrl: sanitizeSafeExternalUrl(alg.sourceUrl),
    sourceLocationNote: alg.sourceLocationNote ?? null,
    versionLabel: alg.versionLabel ?? null,
    publishedDate: alg.publishedDate ?? null,
    lastVerifiedAt: alg.lastVerifiedAt ?? null,
    licenseNote: alg.licenseNote ?? null,
    allowDownloadPrint: alg.allowDownloadPrint,
    externalUrl: sanitizeSafeExternalUrl(alg.externalUrl),
    diagramDefinition: alg.diagramDefinition ?? null,
  }));

  const referencedSourceIds = Array.from(
    new Set(snapshot.resolvedReferences?.sourceIds ?? []),
  );

  return {
    schemaVersion: snapshot.schemaVersion,
    capturedAt: snapshot.capturedAt,
    name: snapshot.data.name,
    summary: snapshot.data.summary,
    synonyms: Array.from(new Set(snapshot.data.synonyms ?? [])),
    icd10Codes: Array.from(new Set(snapshot.data.icd10Codes ?? [])),
    sections: sortedSections,
    therapeuticLines: sortedTherapeuticLines,
    embeddedReferences,
    claims,
    brazilianApplicability,
    algorithms,
    referencedSourceIds,
  };
}

/**
 * Formata texto puro limpo para copia de um bloco clinico (sem elementos decorativos de UI).
 */
export function buildCleanCopyTextForSection(
  section: Pick<ChapterSectionItem, "title" | "contentMd" | "copyableText">,
): string {
  if (section.copyableText && section.copyableText.trim().length > 0) {
    return section.copyableText.trim();
  }

  const normalizedBody = section.contentMd
    .replace(/\r\n/g, "\n")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1 ($2)")
    .trim();

  return `${section.title}\n\n${normalizedBody}`;
}

export function buildCleanCopyTextForTherapeuticLine(
  line: ChapterTherapeuticLineItem,
): string {
  const parts: string[] = [
    `${THERAPEUTIC_LINE_CATEGORY_LABELS[line.category]} — ${line.title}`,
  ];

  if (line.clinicalCondition) {
    parts.push(`Condição clínica: ${line.clinicalCondition}`);
  }
  if (line.careSetting) {
    parts.push(`Contexto: ${THERAPEUTIC_CARE_SETTING_LABELS[line.careSetting]}`);
  }

  parts.push(
    line.recommendationMd
      .replace(/\r\n/g, "\n")
      .replace(/\*\*(.+?)\*\*/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .trim(),
  );

  if (line.medications.length > 0) {
    parts.push(
      "Medicamentos registrados:\n" +
        line.medications
          .map((m) =>
            [m.medicationName, m.doseNote, m.notes].filter(Boolean).join(" — "),
          )
          .map((item) => `- ${item}`)
          .join("\n"),
    );
  }

  if (line.contraindicationsNote) {
    parts.push(`Contraindicações e restrições: ${line.contraindicationsNote}`);
  }

  return parts.join("\n\n").trim();
}
