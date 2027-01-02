import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  classifyInteractionForEditorialReview,
  evaluateMonographEditorialReadiness,
  validatePrimarySourceForDosageOrInteraction,
  validateQuarantineResolutionInput,
  type SourceValidationCandidate,
} from "@/services/admin/pharmacology-editorial-rules";
import { PharmacologyEditorialWorkbench } from "@/components/admin/PharmacologyEditorialWorkbench";
import { MonographReviewWorkspace } from "@/components/admin/MonographReviewWorkspace";
import { QuarantineResolutionConsole } from "@/components/admin/QuarantineResolutionConsole";
import { GET as getMedicationsApi } from "@/app/api/admin/medications/route";
import { POST as postMonographWorkflowApi } from "@/app/api/admin/medications/[id]/workflow/route";
import { POST as postQuarantineResolveApi } from "@/app/api/admin/sus/quarantine/[id]/resolve/route";
import { AuthorizationError } from "@/auth";
import type {
  PharmacologyEditorialDashboardData,
  PharmacologyMonographDetailData,
  QuarantineAuditListResult,
} from "@/services/admin/pharmacology-editorial-service";

const { getActorContextMock } = vi.hoisted(() => ({
  getActorContextMock: vi.fn(),
}));

vi.mock("@/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/auth")>();
  return {
    ...actual,
    getActorContext: getActorContextMock,
  };
});

const SAMPLE_GUIDELINE_SOURCE: SourceValidationCandidate = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Diretriz Brasileira de Hipertensão Arterial — SBC 2025",
  institution: "Sociedade Brasileira de Cardiologia",
  sourceType: "clinical_guideline",
  verificationStatus: "verified",
  retractionNote: null,
  isActive: true,
  url: "https://abccardiol.org/diretriz-has",
  doi: "10.36660/abc.20250001",
  pmid: null,
};

const SAMPLE_RENAME_SOURCE: SourceValidationCandidate = {
  id: "22222222-2222-4222-8222-222222222222",
  title: "Relação Nacional de Medicamentos Essenciais — RENAME 2024 (2ª edição)",
  institution: "Ministério da Saúde",
  sourceType: "rename",
  verificationStatus: "verified",
  retractionNote: null,
  isActive: true,
  url: "https://www.gov.br/saude/rename-2024",
  doi: null,
  pmid: null,
};

const SAMPLE_DASHBOARD: PharmacologyEditorialDashboardData = {
  metrics: {
    totalMonographs: 21,
    draftMonographs: 21,
    inReviewMonographs: 0,
    changesRequestedMonographs: 0,
    approvedMonographs: 0,
    publishedMonographs: 0,
    rejectedMonographs: 0,
    pendingDosages: 19,
    f07UnlinkedDosages: 7,
    pendingInteractions: 12,
    incompleteSourcesCount: 7,
    quarantinedCount: 137,
    criticalSafetyPendingsCount: 9,
  },
  monographs: [
    {
      id: "aaaa1111-1111-4111-8111-111111111111",
      slug: "maleato-de-enalapril",
      genericName: "Maleato de Enalapril",
      dcbName: null,
      dcbCode: null,
      pharmacologicalClass: "Inibidor da ECA (IECA)",
      primarySpecialtySlugs: ["cardiologia"],
      editorialStatus: "draft",
      monographWorkflowStage: "draft",
      visibility: "authenticated_only",
      currentVersion: 0,
      publishedVersionId: null,
      lastReviewedAt: null,
      lastReviewedBy: null,
      updatedAt: "2027-01-02T10:00:00.000Z",
      activeIngredientId: "bbbb1111-1111-4111-8111-111111111111",
      activeIngredientName: "Maleato de Enalapril",
      identityClassification: "official_rename_name",
      dosagesTotal: 2,
      dosagesPendingCount: 2,
      dosagesMissingSourceCount: 1,
      interactionsTotal: 2,
      interactionsPendingCount: 2,
      linkedChaptersCount: 1,
      validSourcesCount: 2,
      criticalBlockersCount: 0,
      hasPending: true,
    },
  ],
  dosages: [
    {
      id: "dddd1111-1111-4111-8111-111111111111",
      medicationId: "aaaa1111-1111-4111-8111-111111111111",
      medicationSlug: "maleato-de-enalapril",
      medicationName: "Maleato de Enalapril",
      dedupKey: "dosage:enalapril:has:adult",
      schemeTitle: "Hipertensão Arterial Sistêmica (Adulto)",
      indicationContext: "Hipertensão arterial sistêmica",
      population: "adult",
      route: "Oral",
      dosePerAdministration: "5–20 mg",
      dailyDose: "5–40 mg/dia",
      weightBasedDose: null,
      maxDose: "40 mg/dia",
      startingDose: "5–10 mg",
      maintenanceDose: "10–20 mg",
      targetDose: null,
      frequency: "1 a 2x/dia",
      duration: "Contínuo",
      careSetting: "outpatient",
      notes: null,
      clinicalReviewStatus: "draft_extracted",
      sourceId: null,
      sourceTitle: null,
      sourceInstitution: null,
      sourceType: null,
      sourceUrl: null,
      sourceDoi: null,
      sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA]",
      previousSourceId: SAMPLE_RENAME_SOURCE.id,
      previousSourceTitle: SAMPLE_RENAME_SOURCE.title,
      previousSourceLocation: "RENAME 2024 (CBAF)",
      pendingJustification:
        "Vínculo anterior apontava para RENAME 2024 (elenco SUS, insuficiente para posologia).",
      isF07Pending: true,
    },
  ],
  interactions: [
    {
      id: "eeee1111-1111-4111-8111-111111111111",
      dedupKey: "inter:enalapril:sacubitril-valsartana",
      medicationAId: "aaaa1111-1111-4111-8111-111111111111",
      medicationASlug: "maleato-de-enalapril",
      medicationAName: "Maleato de Enalapril",
      medicationBId: null,
      activeIngredientAId: "bbbb1111-1111-4111-8111-111111111111",
      activeIngredientBId: "cccc1111-1111-4111-8111-111111111111",
      activeIngredientBName: "Sacubitril Valsartana Sódica Hidratada",
      interactingSubstanceName: "Sacubitril/Valsartana (ARNI)",
      severity: "contraindicated",
      evidenceLevel: "confirmed",
      mechanism: "Inibição simultânea da ECA e neprilisina com acúmulo de bradicinina.",
      clinicalEffect: "Risco elevado de angioedema grave.",
      management: "Contraindicado uso concomitante; washout mínimo de 36 horas.",
      populationContext: "ICFEr",
      sourceId: SAMPLE_GUIDELINE_SOURCE.id,
      sourceTitle: SAMPLE_GUIDELINE_SOURCE.title,
      sourceCitation: "ESC 2021",
      sourceLocation: "Section 5.3.2",
      editorialStatus: "draft",
      updatedAt: "2027-01-02T10:00:00.000Z",
      category: "editorial_class_rule",
      categoryLabel: "Regra editorial de classe (não publicada)",
      isAceInhibitorArniWashoutRule: true,
      hasPending: true,
    },
  ],
  sourcesCatalog: [
    {
      ...SAMPLE_GUIDELINE_SOURCE,
      publicationYear: 2025,
      isRename: false,
    },
    {
      ...SAMPLE_RENAME_SOURCE,
      publicationYear: 2024,
      isRename: true,
    },
  ],
  therapeuticClasses: ["Inibidor da ECA (IECA)"],
  specialtySlugs: ["cardiologia"],
  recentAudit: [
    {
      id: "aud-1",
      action: "stage12ca_f07_invalid_dosage_source_unlinked",
      entityType: "medication_dosage",
      entityId: "dddd1111-1111-4111-8111-111111111111",
      actorId: "admin-1",
      createdAt: "2027-01-02T08:21:51.000Z",
      metadata: {
        reason: "Vínculo RENAME removido para conferência F-07",
      },
    },
  ],
};

const SAMPLE_DETAIL: PharmacologyMonographDetailData = {
  monograph: {
    id: "aaaa1111-1111-4111-8111-111111111111",
    slug: "maleato-de-enalapril",
    genericName: "Maleato de Enalapril",
    dcbName: null,
    dcbCode: null,
    pharmacologicalClass: "Inibidor da ECA (IECA)",
    mechanismOfAction: "Inibe a enzima conversora de angiotensina.",
    pharmacokinetics: null,
    indications: "ICFEr e HAS.",
    contraindications: "Gestação, histórico de angioedema e uso concomitante com ARNI.",
    specialPrecautions: "Monitorar potássio e creatinina.",
    adverseReactions: "Tosse seca, hipercalemia, hipotensão.",
    renalAdjustment: "Ajustar conforme TFGe.",
    hepaticAdjustment: null,
    pregnancyLactation: "Contraindicado na gestação.",
    pediatricUse: null,
    geriatricUse: null,
    specialSituations: null,
    monitoring: "Creatinina e K+ em 1–2 semanas.",
    brazilianDivergenceSummary: "Disponível no CBAF (RENAME).",
    clinicalReferences: [
      {
        sourceId: SAMPLE_GUIDELINE_SOURCE.id,
        citation: "ESC 2021 Heart Failure Guidelines",
        location: "Section 5.3.1",
        url: "https://academic.oup.com/eurheartj",
        scope: "international",
      },
    ],
    primarySpecialtySlugs: ["cardiologia"],
    visibility: "authenticated_only",
    editorialStatus: "in_review",
    monographWorkflowStage: "approved",
    currentVersion: 0,
    publishedVersionId: null,
    hasUnpublishedChanges: false,
    lastReviewedAt: "2027-01-02T09:00:00.000Z",
    lastReviewedBy: "reviewer-1",
    updatedAt: "2027-01-02T10:00:00.000Z",
  },
  activeIngredient: {
    id: "bbbb1111-1111-4111-8111-111111111111",
    slug: "maleato-de-enalapril",
    displayName: "Maleato de Enalapril",
    dcbName: null,
    dcbCode: null,
    identityClassification: "official_rename_name",
    identityVerificationMethod: "rename_2024_pdf",
    identitySourceVersion: "RENAME 2024",
    matchConfidence: "official_id_confirmed",
    clinicalReviewStatus: "unreviewed_regulatory_only",
    isHighRiskMedication: false,
    highRiskCategory: null,
  },
  linkedSources: [
    { ...SAMPLE_GUIDELINE_SOURCE, publicationYear: 2025, isRename: false },
  ],
  dosages: SAMPLE_DASHBOARD.dosages,
  interactions: SAMPLE_DASHBOARD.interactions,
  susStatus: [],
  impactPreview: {
    readiness: {
      canApprove: true,
      canPublish: true,
      blockers: [],
      warnings: [
        {
          code: "DOSAGES_NOT_AUTO_PUBLISHED",
          severity: "warning",
          message:
            "2 de 2 posologia(s) ainda não está(ão) revisada(s) clinicamente e NÃO será(ão) publicada(s) automaticamente.",
        },
      ],
    },
    previousVersion: 0,
    previousPublishedVersionId: null,
    targetVisibility: "authenticated_only",
    willExposeMonographFields: ["Indicações", "Contraindicações"],
    reviewedDosagesIncludedCount: 0,
    unreviewedDosagesExcludedCount: 2,
    publishedInteractionsIncludedCount: 0,
    unpublishedInteractionsExcludedCount: 2,
    verifiedSusIncludedCount: 0,
    pendingSusExcludedCount: 1,
    affectedChapters: [
      {
        diseaseId: "dis-icfer",
        diseaseName: "Insuficiência Cardíaca (ICFEr)",
        diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        editorialStatus: "published",
        roleSummary: "1ª linha IECA",
      },
    ],
    linkedSourceIds: [SAMPLE_GUIDELINE_SOURCE.id],
  },
  versions: [],
  auditHistory: SAMPLE_DASHBOARD.recentAudit,
  sourcesCatalog: SAMPLE_DASHBOARD.sourcesCatalog,
};

const SAMPLE_QUARANTINE: QuarantineAuditListResult = {
  counts: {
    quarantined: 137,
    resolvedConfirmed: 0,
    resolvedRejected: 0,
    totalMatching: 1,
  },
  items: [
    {
      id: "ffff1111-1111-4111-8111-111111111111",
      dedupKey: "reg:167250010:cmed:1",
      commercialName: "CAPTOPRIL EXEMPLO",
      holderName: "LAB EXEMPLO LTDA",
      productType: "Genérico",
      presentationRaw: "25 MG COM CT BL AL PLAS INC X 30",
      concentrationText: "25 mg",
      pharmaceuticalForm: "Comprimido",
      anvisaRegistration9: "167250010",
      anvisaRegistration13: "1672500100011",
      ggremCode: "50010001",
      registrationStatus: "Válido",
      cmedCompetence: "09/10/2026",
      activeIngredientId: "bbbb1111-1111-4111-8111-111111111111",
      ingredientSlug: "captopril",
      ingredientDisplayName: "Captopril",
      ingredientIdentityClassification: "conflicting",
      matchConfidence: "conflicting",
      quarantineStatus: "quarantined",
      quarantineReason:
        "Divergência de princípio ativo no registro 167250010 (CMED: CAPTOPRIL vs. ANVISA: paracetamol).",
      quarantineAuditNote: null,
      quarantinedAt: "2027-01-01T12:00:00.000Z",
      quarantineResolvedAt: null,
      quarantineResolvedBy: null,
      updatedAt: "2027-01-01T12:00:00.000Z",
      isActive: true,
      regulatoryHistory: [],
      sourceProvenance: null,
      candidateIngredients: [
        {
          id: "99991111-1111-4111-8111-111111111111",
          slug: "paracetamol",
          displayName: "Paracetamol",
          identityClassification: "official_rename_name",
          matchConfidence: "official_id_confirmed",
          basisHint: "Compartilha registro ANVISA 9 dígitos (167250010)",
        },
      ],
    },
  ],
  recentRuns: [],
  recentAudit: [],
};

describe("Etapa 13 — Regras de Governança, APIs Seguras, Revisão Clínica e Quarentena", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    getActorContextMock.mockReset();
  });

  // Testes 1, 2, 3: Controle de acesso em APIs administrativas
  it("bloqueia acesso direto às APIs /api/admin/medications e /api/admin/sus/quarantine/[id]/resolve para usuários não autorizados e editores em quarentena", async () => {
    // 1) Anônimo bloqueado (401)
    getActorContextMock.mockResolvedValueOnce({
      kind: "anonymous",
      actorId: null,
      role: "anon",
    });
    const anonRes = await getMedicationsApi(
      new Request("http://localhost:3000/api/admin/medications"),
    );
    expect(anonRes.status).toBe(401);

    // 2) Reader bloqueado (403) no workflow de monografia
    getActorContextMock.mockResolvedValueOnce({
      kind: "authenticated",
      actorId: "reader-user-1",
      role: "reader",
    });
    const readerRes = await postMonographWorkflowApi(
      new Request(
        "http://localhost:3000/api/admin/medications/aaaa1111-1111-4111-8111-111111111111/workflow",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "approve", justification: "Teste não autorizado" }),
        },
      ),
      { params: Promise.resolve({ id: "aaaa1111-1111-4111-8111-111111111111" }) },
    );
    expect(readerRes.status).toBe(403);

    // 3) Editor bloqueado (403) ao tentar resolver quarentena (somente clinical_reviewer/admin)
    getActorContextMock.mockResolvedValueOnce({
      kind: "authenticated",
      actorId: "editor-user-1",
      role: "editor",
    });
    const editorQuarantineRes = await postQuarantineResolveApi(
      new Request(
        "http://localhost:3000/api/admin/sus/quarantine/ffff1111-1111-4111-8111-111111111111/resolve",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "confirm_match",
            documentaryBasis: "anvisa_bulario_oficial",
            justification: "Tentativa indevida por papel editor.",
          }),
        },
      ),
      { params: Promise.resolve({ id: "ffff1111-1111-4111-8111-111111111111" }) },
    );
    expect(editorQuarantineRes.status).toBe(403);
    expect(AuthorizationError).toBeDefined();
  });

  // Testes 4, 5, 6, 7: Integridade pré-aprovação e pré-publicação de monografias
  it("bloqueia aprovação e publicação de monografia com pendências críticas e separa aprovação de publicação", () => {
    const blocked = evaluateMonographEditorialReadiness({
      genericName: "Fármaco Teste",
      pharmacologicalClass: "Classe",
      indications: null,
      contraindications: "Gestação",
      monographWorkflowStage: "draft",
      activeIngredientIdentityClassification: "conflicting",
      activeIngredientMatchConfidence: "conflicting",
      validLinkedSourcesCount: 0,
      retractedOrSupersededSourcesCount: 1,
      dosagesTotal: 2,
      dosagesReviewedCount: 0,
      dosagesMissingSourceCount: 1,
      interactionsTotal: 1,
      interactionsPublishedCount: 0,
    });
    expect(blocked.canApprove).toBe(false);
    expect(blocked.canPublish).toBe(false);
    expect(blocked.blockers.map((b) => b.code)).toEqual(
      expect.arrayContaining([
        "MISSING_INDICATIONS",
        "MISSING_VERIFIABLE_SOURCE",
        "RETRACTED_OR_SUPERSEDED_SOURCE",
        "CONFLICTING_ACTIVE_INGREDIENT_IDENTITY",
      ]),
    );

    // Sem bloqueios, mas ainda em in_review: pode aprovar, mas NÃO pode publicar diretamente!
    const readyForApproveOnly = evaluateMonographEditorialReadiness({
      genericName: "Maleato de Enalapril",
      pharmacologicalClass: "IECA",
      indications: "ICFEr",
      contraindications: "Angioedema / gestação",
      monographWorkflowStage: "in_review",
      activeIngredientIdentityClassification: "official_rename_name",
      activeIngredientMatchConfidence: "official_id_confirmed",
      validLinkedSourcesCount: 2,
      retractedOrSupersededSourcesCount: 0,
      dosagesTotal: 2,
      dosagesReviewedCount: 0,
      dosagesMissingSourceCount: 1,
      interactionsTotal: 2,
      interactionsPublishedCount: 0,
    });
    expect(readyForApproveOnly.canApprove).toBe(true);
    expect(readyForApproveOnly.canPublish).toBe(false);
    expect(
      readyForApproveOnly.warnings.some(
        (w) => w.code === "DOSAGES_NOT_AUTO_PUBLISHED",
      ),
    ).toBe(true);

    // Após aprovação explícita (stage = 'approved'): pode publicar!
    const readyToPublish = evaluateMonographEditorialReadiness({
      genericName: "Maleato de Enalapril",
      pharmacologicalClass: "IECA",
      indications: "ICFEr",
      contraindications: "Angioedema / gestação",
      monographWorkflowStage: "approved",
      activeIngredientIdentityClassification: "official_rename_name",
      activeIngredientMatchConfidence: "official_id_confirmed",
      validLinkedSourcesCount: 2,
      retractedOrSupersededSourcesCount: 0,
      dosagesTotal: 2,
      dosagesReviewedCount: 1,
      dosagesMissingSourceCount: 0,
      interactionsTotal: 2,
      interactionsPublishedCount: 0,
    });
    expect(readyToPublish.canApprove).toBe(true);
    expect(readyToPublish.canPublish).toBe(true);
  });

  // Testes 8, 9, 10: Validação F-07 de fontes posológicas (rejeita RENAME, retratada, superada e placeholder)
  it("rejeita RENAME, fontes retratadas/superadas e localizações placeholder na confirmação de posologia (F-07), e aceita diretriz verificada com página exata", () => {
    const renameCheck = validatePrimarySourceForDosageOrInteraction({
      source: SAMPLE_RENAME_SOURCE,
      sourceLocation: "Página 42 — Elenco CBAF",
      correspondenceConfirmed: true,
      context: "dosage",
    });
    expect(renameCheck.ok).toBe(false);
    expect(renameCheck.code).toBe("RENAME_INSUFFICIENT_FOR_CLINICAL_VALIDATION");

    const placeholderCheck = validatePrimarySourceForDosageOrInteraction({
      source: SAMPLE_GUIDELINE_SOURCE,
      sourceLocation: "[PENDENTE DE CONFERÊNCIA] Tabela 3",
      correspondenceConfirmed: true,
      context: "dosage",
    });
    expect(placeholderCheck.ok).toBe(false);
    expect(placeholderCheck.code).toBe("PLACEHOLDER_LOCATION_NOT_ALLOWED");

    const retractedCheck = validatePrimarySourceForDosageOrInteraction({
      source: {
        ...SAMPLE_GUIDELINE_SOURCE,
        verificationStatus: "retracted",
        retractionNote: "Retratado em 2026",
      },
      sourceLocation: "Seção 4, p. 18",
      correspondenceConfirmed: true,
      context: "dosage",
    });
    expect(retractedCheck.ok).toBe(false);
    expect(retractedCheck.code).toBe("SOURCE_RETRACTED");

    const noAttestation = validatePrimarySourceForDosageOrInteraction({
      source: SAMPLE_GUIDELINE_SOURCE,
      sourceLocation: "Seção 4, Tabela 6, p. 22",
      correspondenceConfirmed: false,
      context: "dosage",
    });
    expect(noAttestation.ok).toBe(false);
    expect(noAttestation.code).toBe("CORRESPONDENCE_ATTESTATION_REQUIRED");

    const validCheck = validatePrimarySourceForDosageOrInteraction({
      source: SAMPLE_GUIDELINE_SOURCE,
      sourceLocation: "Seção 4, Tabela 6, p. 22",
      correspondenceConfirmed: true,
      context: "dosage",
    });
    expect(validCheck.ok).toBe(true);
  });

  // Testes 11 e 12: Classificação de interações + regra especial IECA + ARNI (washout 36h)
  it("classifica corretamente interações (confirmada vs. regra de classe vs. candidato) e preserva a regra crítica IECA + ARNI", () => {
    const iecaArniDraft = classifyInteractionForEditorialReview({
      editorialStatus: "draft",
      evidenceLevel: "confirmed",
      dedupKey: "inter:enalapril:sacubitril-valsartana",
      ingredientAName: "Maleato de Enalapril",
      ingredientASlug: "maleato-de-enalapril",
      ingredientBName: "Sacubitril Valsartana Sódica Hidratada",
      ingredientBSlug: "sacubitril-valsartana-sodica-hidratada",
      activeIngredientBId: "cccc1111-1111-4111-8111-111111111111",
      interactingSubstanceName: "Sacubitril/Valsartana (ARNI)",
    });
    expect(iecaArniDraft.isAceInhibitorArniWashoutRule).toBe(true);
    expect(iecaArniDraft.category).toBe("editorial_class_rule");
    expect(iecaArniDraft.classesA).toContain("ACE_INHIBITOR");
    expect(iecaArniDraft.classesB).toContain("ARNI");

    const candidateDraft = classifyInteractionForEditorialReview({
      editorialStatus: "draft",
      evidenceLevel: "confirmed",
      dedupKey: "inter:furosemida:digoxina",
      ingredientAName: "Furosemida",
      ingredientBName: "Digoxina",
      activeIngredientBId: "1d55933c-037f-4ee7-97ba-b91f751c93fd",
      interactingSubstanceName: "Digoxina",
    });
    expect(candidateDraft.isAceInhibitorArniWashoutRule).toBe(false);
    expect(candidateDraft.category).toBe("unvalidated_candidate");

    const publishedConfirmed = classifyInteractionForEditorialReview({
      editorialStatus: "published",
      evidenceLevel: "confirmed",
      dedupKey: "inter:furosemida:digoxina",
      ingredientAName: "Furosemida",
      ingredientBName: "Digoxina",
      activeIngredientBId: "1d55933c-037f-4ee7-97ba-b91f751c93fd",
      interactingSubstanceName: "Digoxina",
    });
    expect(publishedConfirmed.category).toBe("confirmed_published");
  });

  // Testes 13 e 14: Quarentena (bloqueia similaridade textual e exige base documental, nunca funde)
  it("exige base documental oficial na quarentena e rejeita justificativa baseada apenas em similaridade textual", () => {
    const similarityOnly = validateQuarantineResolutionInput({
      action: "confirm_match",
      documentaryBasis: "anvisa_bulario_oficial",
      justification: "Confirmado por apenas similaridade no nome comercial.",
    });
    expect(similarityOnly.ok).toBe(false);
    expect(similarityOnly.code).toBe("TEXT_SIMILARITY_NOT_ALLOWED");

    const missingBasis = validateQuarantineResolutionInput({
      action: "confirm_match",
      justification: "Conferido no registro 167250010 da ANVISA em 02/01/2027.",
    });
    expect(missingBasis.ok).toBe(false);
    expect(missingBasis.code).toBe("DOCUMENTARY_BASIS_REQUIRED");

    const missingTarget = validateQuarantineResolutionInput({
      action: "link_existing_ingredient",
      justification: "Conferido em bula oficial que o registro 167250010 é paracetamol.",
    });
    expect(missingTarget.ok).toBe(false);
    expect(missingTarget.code).toBe("TARGET_INGREDIENT_REQUIRED");

    const validResolution = validateQuarantineResolutionInput({
      action: "confirm_match",
      documentaryBasis: "anvisa_bulario_oficial",
      justification:
        "Conferido no Bulário Eletrônico ANVISA (reg. 167250010) que a substância ativa oficial corresponde ao titular.",
    });
    expect(validResolution.ok).toBe(true);
  });

  // UI: Workbench, F-07, Interações IECA+ARNI, Monografia + Impact Preview e Quarentena
  it("renderiza PharmacologyEditorialWorkbench com KPIs, filtros, fila F-07 com histórico anterior e alerta IECA+ARNI", () => {
    render(
      <PharmacologyEditorialWorkbench
        initialData={SAMPLE_DASHBOARD}
        actorRole="clinical_reviewer"
      />,
    );

    expect(
      screen.getByText("Revisão de Monografias, Posologias e Interações"),
    ).toBeInTheDocument();
    expect(screen.getByText("Maleato de Enalapril")).toBeInTheDocument();

    // Abre aba Posologias / F-07 e verifica histórico recuperado
    fireEvent.click(screen.getByRole("tab", { name: /Posologias \/ F-07/i }));
    expect(screen.getByText(/F-07 · FONTE PENDENTE/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Fonte anterior removida \(histórico\):/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/RENAME 2024/i).length).toBeGreaterThanOrEqual(
      1,
    );

    // Abre aba Interações e verifica aviso de segurança + regra IECA+ARNI
    fireEvent.click(screen.getByRole("tab", { name: /Interações/i }));
    expect(
      screen.getByText(/ausência de interação cadastrada/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Regra crítica IECA \+ ARNI \(washout mínimo de 36 horas\)/i),
    ).toBeInTheDocument();
  });

  it("renderiza MonographReviewWorkspace com prévia de impacto, confirmação de ações críticas e restrição para papel editor", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/workflow")) {
        return new Response(
          JSON.stringify({
            medicationId: SAMPLE_DETAIL.monograph.id,
            editorialStatus: "published",
            monographWorkflowStage: "published",
            currentVersion: 1,
            publishedVersionId: "ver-1",
            reviewId: "rev-12345678",
            updatedAt: "2027-01-02T10:05:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(JSON.stringify(SAMPLE_DETAIL), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1) Editor NÃO vê botões de aprovação/publicação
    const { unmount } = render(
      <MonographReviewWorkspace
        initialDetail={SAMPLE_DETAIL}
        actorRole="editor"
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Publicar versão imutável" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/restritas a revisores clínicos e administradores/i),
    ).toBeInTheDocument();
    unmount();

    // 2) Revisor clínico vê prévia de impacto e precisa confirmar ação crítica
    render(
      <MonographReviewWorkspace
        initialDetail={SAMPLE_DETAIL}
        actorRole="clinical_reviewer"
      />,
    );
    expect(
      screen.getByText(/Prévia de impacto e verificação de integridade/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/NÃO será\(ão\) publicada\(s\) automaticamente/i),
    ).toBeInTheDocument();

    fireEvent.change(
      screen.getByLabelText(/Resumo de versão/i),
      { target: { value: "Publicação v1 revisada com base na bula ANVISA" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Publicar versão imutável" }),
    );
    expect(
      screen.getByRole("alertdialog", {
        name: "Confirmação de ação editorial crítica",
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Confirmar e registrar" }),
    );
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        `/api/admin/medications/${SAMPLE_DETAIL.monograph.id}/workflow`,
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  it("renderiza QuarantineResolutionConsole com isolamento para editor, sugestões investigativas e fluxo auditável para revisor", () => {
    render(
      <QuarantineResolutionConsole
        initialData={SAMPLE_QUARANTINE}
        canResolve={true}
      />,
    );

    expect(screen.getByText(/Reg\. ANVISA: 167250010/i)).toBeInTheDocument();
    expect(screen.getByText(/CAPTOPRIL EXEMPLO/i)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Auditar / Resolver" }),
    );
    expect(
      screen.getByText(/sugestão investigativa — exige conferência documental/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Confirmar correspondência" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Rejeitar correspondência" }),
    ).toBeInTheDocument();
  });

  // Testes 15, 16, 17, 18 (garantias estruturais no serviço: concorrência FOR UPDATE, auditoria, zero fusão/delete de active_ingredients)
  it("garante lock FOR UPDATE, controle de concorrência (409), auditoria imutável e ausência de exclusão/fusão em active_ingredients", () => {
    const svcSrc = fs.readFileSync(
      path.resolve("src/services/admin/pharmacology-editorial-service.ts"),
      "utf8",
    );
    expect(svcSrc).toContain("FOR UPDATE");
    expect(svcSrc).toContain("CONCURRENCY_CONFLICT");
    expect(svcSrc).toContain("insert(auditLogs)");
    expect(svcSrc).toContain("insert(contentVersions)");
    expect(svcSrc).not.toContain("delete(activeIngredients)");
    expect(svcSrc).not.toContain("delete(anvisaRegulatoryProducts)");
  });
});
