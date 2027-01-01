import fs from "node:fs";
import path from "node:path";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import {
  analyzeDiscoveredPublication,
  buildMonitoringDedupKey,
  classifyDiscoveredDocumentType,
  deduplicateDiscoveredPublications,
  ExternalDiscoveryError,
  searchCrossref,
  searchEuropePmc,
  validateSafeExternalHttpUrl,
  type DiscoveredPublication,
  type MonitoringCatalogSnapshot,
} from "@/services/evidence";
import {
  executeScientificMonitoringRun,
  listContinuousMonitoringDashboard,
  triageMonitoringEvent,
  type EnrichedMonitoringEventItem,
} from "@/services/evidence/monitoring-service";
import { transitionMonitoringEventSchema } from "@/services/evidence/schemas";
import { MonitoringConsole } from "@/components/admin/MonitoringConsole";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const SP_CARDIO = "11111111-1111-4111-8111-111111111111";
const SP_PNEUMO = "22222222-2222-4222-8222-222222222222";
const SP_DERM = "33333333-3333-4333-8333-333333333333";

const ORG_ESC = "aaaa1111-1111-4111-8111-111111111111";
const ORG_GOLD = "aaaa2222-2222-4222-8222-222222222222";

const SRC_ESC_2021 = "bbbb1111-1111-4111-8111-111111111111";
const SRC_GOLD_2027 = "bbbb2222-2222-4222-8222-222222222222";
const SRC_PCDT_DPOC = "bbbb3333-3333-4333-8333-333333333333";

const DIS_ICFER = "cccc1111-1111-4111-8111-111111111111";
const DIS_DPOC = "cccc2222-2222-4222-8222-222222222222";

const CLM_ICFER_SGLT2 = "dddd1111-1111-4111-8111-111111111111";
const CLM_DPOC_LAMA = "dddd2222-2222-4222-8222-222222222222";

const SAMPLE_CATALOG: MonitoringCatalogSnapshot = {
  specialties: [
    { id: SP_CARDIO, slug: "cardiologia", name: "Cardiologia" },
    { id: SP_PNEUMO, slug: "pneumologia", name: "Pneumologia" },
    { id: SP_DERM, slug: "dermatologia", name: "Dermatologia" },
  ],
  organizations: [
    {
      id: ORG_ESC,
      slug: "esc",
      acronym: "ESC",
      name: "European Society of Cardiology",
      kind: "medical_society",
      scope: "international",
      officialUrl: "https://www.escardio.org",
      specialtyIds: [SP_CARDIO],
    },
    {
      id: ORG_GOLD,
      slug: "gold",
      acronym: "GOLD",
      name: "Global Initiative for Chronic Obstructive Lung Disease",
      kind: "medical_society",
      scope: "global",
      officialUrl: "https://goldcopd.org",
      specialtyIds: [SP_PNEUMO],
    },
  ],
  sources: [
    {
      id: SRC_ESC_2021,
      organizationId: ORG_ESC,
      title: "2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure",
      institution: "European Society of Cardiology (ESC)",
      scope: "international",
      sourceType: "clinical_guideline",
      evidenceCategory: "evidence_based_guideline",
      publicationYear: 2021,
      publishedDate: "2021-08-27",
      lastUpdatedDate: null,
      versionLabel: "2021",
      doi: "10.1093/eurheartj/ehab368",
      pmid: "34447992",
      nctId: null,
      url: "https://doi.org/10.1093/eurheartj/ehab368",
      verificationStatus: "verified",
      supersededBySourceId: null,
      isActive: true,
      linkedDiseaseIds: [DIS_ICFER],
      linkedClaimIds: [CLM_ICFER_SGLT2],
    },
    {
      id: SRC_GOLD_2027,
      organizationId: ORG_GOLD,
      title: "Global Strategy for Prevention, Diagnosis and Management of COPD: 2027 Report",
      institution: "Global Initiative for Chronic Obstructive Lung Disease (GOLD)",
      scope: "global",
      sourceType: "clinical_guideline",
      evidenceCategory: "evidence_based_guideline",
      publicationYear: 2027,
      publishedDate: "2026-11-20",
      lastUpdatedDate: null,
      versionLabel: "FINAL v1.1",
      doi: null,
      pmid: null,
      nctId: null,
      url: "https://goldcopd.org/2027-gold-report-and-pocket-guide/",
      verificationStatus: "verified",
      supersededBySourceId: null,
      isActive: true,
      linkedDiseaseIds: [DIS_DPOC],
      linkedClaimIds: [CLM_DPOC_LAMA],
    },
    {
      id: SRC_PCDT_DPOC,
      organizationId: null,
      title: "PCDT Doença Pulmonar Obstrutiva Crônica (Portaria Conjunta nº 29/2025)",
      institution: "Ministério da Saúde / CONITEC",
      scope: "national_br",
      sourceType: "pcdt",
      evidenceCategory: "official_clinical_protocol",
      publicationYear: 2025,
      publishedDate: "2025-12-01",
      lastUpdatedDate: null,
      versionLabel: "2025",
      doi: null,
      pmid: null,
      nctId: null,
      url: "https://www.gov.br/conitec/pcdt-dpoc-2025",
      verificationStatus: "verified",
      supersededBySourceId: null,
      isActive: true,
      linkedDiseaseIds: [DIS_DPOC],
      linkedClaimIds: [],
    },
  ],
  diseases: [
    {
      id: DIS_ICFER,
      slug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
      name: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
      specialtyId: SP_CARDIO,
      specialtySlug: "cardiologia",
      specialtyName: "Cardiologia",
      editorialStatus: "published",
      hasPublishedSnapshot: true,
    },
    {
      id: DIS_DPOC,
      slug: "doenca-pulmonar-obstrutiva-cronica-dpoc",
      name: "Doença Pulmonar Obstrutiva Crônica (DPOC)",
      specialtyId: SP_PNEUMO,
      specialtySlug: "pneumologia",
      specialtyName: "Pneumologia",
      editorialStatus: "draft",
      hasPublishedSnapshot: false,
    },
  ],
  claims: [
    {
      id: CLM_ICFER_SGLT2,
      diseaseId: DIS_ICFER,
      diseaseName: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
      specialtyId: SP_CARDIO,
      statementText:
        "Inibidores de SGLT2 (dapagliflozina ou empagliflozina) são recomendados na ICFEr para reduzir mortalidade cardiovascular e hospitalização por insuficiência cardíaca.",
      recommendationSummary: "Classe I, Nível A — ESC 2021 / 2023.",
      linkedSourceIds: [SRC_ESC_2021],
    },
    {
      id: CLM_DPOC_LAMA,
      diseaseId: DIS_DPOC,
      diseaseName: "Doença Pulmonar Obstrutiva Crônica (DPOC)",
      specialtyId: SP_PNEUMO,
      statementText:
        "GOLD 2027 recomenda LAMA como terapia broncodilatadora inicial no Grupo A da DPOC.",
      recommendationSummary: "GOLD 2027 Figure 3.8.",
      linkedSourceIds: [SRC_GOLD_2027],
    },
  ],
  brazilianAssessments: [
    {
      id: "eeee1111-1111-4111-8111-111111111111",
      diseaseId: DIS_ICFER,
      claimId: CLM_ICFER_SGLT2,
      alignmentStatus: "aligned",
      internationalEvidenceNote: "DAPA-HF e EMPEROR-Reduced",
      internationalRecommendationNote: "ESC Classe I",
      brazilianSocietyNote: "SBC Diretriz Brasileira de IC 2021",
      msProtocolNote: "PCDT Insuficiência Cardíaca com Fração de Ejeção Reduzida",
      anvisaRegulatoryStatus: "Registrado na ANVISA",
      susIncorporationStatus: "Incorporado ao SUS (CEAF)",
      susAvailabilityNote: "Dispensação condicionada a LME/PCDT estadual",
      divergenceSummary: null,
      nationalSourceId: null,
    },
  ],
};

function makePub(
  overrides: Partial<DiscoveredPublication> = {},
): DiscoveredPublication {
  return {
    provider: "europepmc",
    title:
      "2026 Focused Update of the ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure",
    authors: "McDonagh TA; Metra M",
    journalOrInstitution: "European Heart Journal",
    publicationYear: 2026,
    publishedDate: "2026-08-29",
    updatedDate: "2026-09-02",
    versionLabel: "2026 Update",
    volume: "47",
    issue: "36",
    pages: "3600-3625",
    doi: "10.1093/eurheartj/ehaf999",
    pmid: "41999999",
    pmcid: null,
    nctId: null,
    issn: "0195-668X",
    url: "https://doi.org/10.1093/eurheartj/ehaf999",
    publicationTypes: ["Practice Guideline"],
    isRetractedFlag: false,
    isCorrectionFlag: false,
    isExpressionOfConcernFlag: false,
    isPreprintFlag: false,
    hasFullTextAvailable: false,
    stage: "bibliographic_discovery",
    ...overrides,
  };
}

describe("CLINBASE Etapa 6 — Inteligência Científica e Monitoramento Contínuo", () => {
  describe("1. Descoberta e Deduplicação", () => {
    it("identifica documento novo, relaciona à versão anterior e gera comparação de metadados com limitação explícita", () => {
      const pub = makePub();
      const result = analyzeDiscoveredPublication(pub, SAMPLE_CATALOG);

      expect(result.shouldCreateAlert).toBe(true);
      expect(result.documentType).toBe("guideline_update");
      expect(result.impactLevel).toBe("high");
      expect(result.organizationId).toBe(ORG_ESC);
      expect(result.previousSourceId).toBe(SRC_ESC_2021);
      expect(result.impactedDiseaseIds).toContain(DIS_ICFER);
      expect(result.impactedClaimIds).toContain(CLM_ICFER_SGLT2);
      expect(result.comparisonAvailability).toBe("metadata_only");
      expect(
        result.matchDetails.versionComparison?.metadataDiffs.some(
          (d) => d.field === "Ano de publicação" && d.previous === "2021" && d.current === "2026",
        ),
      ).toBe(true);
      expect(
        result.matchDetails.versionComparison?.limitationNote,
      ).toMatch(/apenas metadados/i);
    });

    it("deduplica documento já cadastrado no catálogo por DOI sem gerar alerta duplicado", () => {
      const existingPub = makePub({
        title:
          "2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure",
        publicationYear: 2021,
        doi: "https://doi.org/10.1093/eurheartj/ehab368",
        pmid: "34447992",
      });
      const result = analyzeDiscoveredPublication(existingPub, SAMPLE_CATALOG);

      expect(result.shouldCreateAlert).toBe(false);
      expect(result.alreadyRegisteredSourceId).toBe(SRC_ESC_2021);
    });

    it("deduplica publicações repetidas entre múltiplos provedores por DOI, PMID e URL normalizada", () => {
      const p1 = makePub({ provider: "europepmc", doi: "10.1093/eurheartj/ehaf999" });
      const p2 = makePub({ provider: "crossref", doi: "https://doi.org/10.1093/eurheartj/ehaf999" });
      const p3 = makePub({ provider: "pubmed", doi: null, pmid: "41999999" });
      const dedup = deduplicateDiscoveredPublications([p1, p2, p3]);

      expect(dedup.unique).toHaveLength(1);
      expect(dedup.duplicateCount).toBe(2);
      expect(buildMonitoringDedupKey(p1)).toBe("disc:doi:10.1093/eurheartj/ehaf999");
    });

    it("não associa indevidamente documento de outra especialidade sem afinidade clínica", () => {
      const dermPub = makePub({
        title: "2026 Consensus on atopic dermatitis phototherapy in dermatology",
        journalOrInstitution: "Journal of Dermatology",
        doi: "10.1000/derm.2026.01",
        pmid: "49000001",
      });
      const result = analyzeDiscoveredPublication(dermPub, SAMPLE_CATALOG, {
        restrictToSpecialtyId: SP_CARDIO,
      });

      expect(result.impactedDiseaseIds).toHaveLength(0);
      expect(result.impactedClaimIds).toHaveLength(0);
      expect(result.shouldCreateAlert).toBe(false);
    });

    it("não trata preprint nem estudo observacional isolado como diretriz atualizada", () => {
      const preprint = makePub({
        title: "Preprint: Heart failure guideline modeling in cohort",
        isPreprintFlag: true,
        publicationTypes: ["preprint"],
      });
      const classified = classifyDiscoveredDocumentType(preprint, false);
      expect(classified.documentType).toBe("other");

      const analyzed = analyzeDiscoveredPublication(preprint, SAMPLE_CATALOG);
      expect(analyzed.impactLevel).not.toBe("high");
      expect(analyzed.impactLevel).not.toBe("critical");

      const obsStudy = makePub({
        title:
          "Assessment of Compliance with National and International Guidelines in CAP: A Multicenter Retrospective Cohort Study",
        publicationTypes: ["Journal Article"],
      });
      expect(classifyDiscoveredDocumentType(obsStudy, false).documentType).toBe(
        "other",
      );
      expect(analyzeDiscoveredPublication(obsStudy, SAMPLE_CATALOG).impactLevel).not.toBe(
        "high",
      );
    });
  });

  describe("2. Retratações, Diferenciação Brasil × Internacional e Triagem", () => {
    it("classifica retratação de fonte cadastrada como impacto CRÍTICO e preserva vínculos afetados", () => {
      const retracted = makePub({
        title:
          "Retraction: 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure",
        doi: "10.1093/eurheartj/ehab368",
        pmid: "34447992",
        isRetractedFlag: true,
        publicationTypes: ["Retracted Publication"],
      });
      const result = analyzeDiscoveredPublication(retracted, SAMPLE_CATALOG);

      expect(result.shouldCreateAlert).toBe(true);
      expect(result.documentType).toBe("retraction");
      expect(result.impactLevel).toBe("critical");
      expect(result.impactedDiseaseIds).toContain(DIS_ICFER);
      expect(result.impactedClaimIds).toContain(CLM_ICFER_SGLT2);
    });

    it("mantém diferenciação explícita entre diretriz internacional e contexto brasileiro (PCDT/ANVISA/SUS)", () => {
      const pub = makePub();
      const result = analyzeDiscoveredPublication(pub, SAMPLE_CATALOG);
      const br = result.matchDetails.brazilianContext;

      expect(br).toBeTruthy();
      expect(br?.scope).toBe("international");
      expect(br?.pcdtNotes.length).toBeGreaterThan(0);
      expect(br?.anvisaNotes.length).toBeGreaterThan(0);
      expect(br?.susIncorporationNotes.length).toBeGreaterThan(0);
      expect(br?.separationDisclaimer).toMatch(/ANVISA não implica incorporação ao SUS/i);
      expect(result.matchDetails.impactRationale?.automatedAnalysisOnly).toBe(true);
      expect(result.matchDetails.impactRationale?.aiSuggestion).toBeNull();
    });

    it("exige justificativa objetiva ao descartar alerta ou encerrar sem alteração de conteúdo", () => {
      const invalidDismiss = transitionMonitoringEventSchema.safeParse({
        status: "dismissed",
        resolutionNotes: "curto",
      });
      expect(invalidDismiss.success).toBe(false);

      const validDismiss = transitionMonitoringEventSchema.safeParse({
        status: "dismissed",
        resolutionNotes: "Publicação duplicada de suplemento sem alterações clínicas.",
      });
      expect(validDismiss.success).toBe(true);
    });
  });

  describe("3. Segurança, RLS, SSRF e Permissões de Papéis", () => {
    it("bloqueia URLs internas/privadas (proteção SSRF)", () => {
      expect(validateSafeExternalHttpUrl("http://127.0.0.1:8080/admin")).toBeNull();
      expect(validateSafeExternalHttpUrl("http://169.254.169.254/latest/meta-data")).toBeNull();
      expect(validateSafeExternalHttpUrl("http://localhost:3000/api")).toBeNull();
      expect(validateSafeExternalHttpUrl("file:///etc/passwd")).toBeNull();
      expect(
        validateSafeExternalHttpUrl("https://api.crossref.org/works/10.1000/xyz"),
      ).toBe("https://api.crossref.org/works/10.1000/xyz");
    });

    it("bloqueia reader em listagem, execução de varredura e triagem; impede editor de fechar/descartar alerta", async () => {
      const reader = createServerVerifiedActorContext({
        actorId: "user-reader",
        role: "reader",
      });
      const editor = createServerVerifiedActorContext({
        actorId: "user-editor",
        role: "editor",
      });

      await expect(listContinuousMonitoringDashboard(reader)).rejects.toThrow(
        /Permissão editorial insuficiente/i,
      );
      await expect(executeScientificMonitoringRun(reader, {})).rejects.toThrow(
        /Permissão editorial insuficiente/i,
      );
      await expect(
        triageMonitoringEvent(reader, "11111111-1111-4111-8111-111111111111", {
          status: "under_review",
        }),
      ).rejects.toThrow(/Permissão editorial insuficiente/i);

      await expect(
        triageMonitoringEvent(editor, "11111111-1111-4111-8111-111111111111", {
          status: "resolved",
          resolutionNotes: "Tentativa indevida de fechamento por editor.",
        }),
      ).rejects.toThrow(/revisores clínicos ou administradores/i);
    });

    it("valida que a migration 0008 aplica ENABLE + FORCE RLS, zero SECURITY DEFINER e preserva histórico (sem DELETE em runs)", () => {
      const migrationPath = path.resolve(
        process.cwd(),
        "drizzle/migrations/0008_continuous_scientific_monitoring.sql",
      );
      const sqlContent = fs.readFileSync(migrationPath, "utf8");
      const sqlExecutable = sqlContent.replace(/--.*$/gm, "");

      expect(sqlExecutable).not.toMatch(/SECURITY\s+DEFINER/i);
      expect(sqlContent).toMatch(
        /ALTER TABLE public\.scientific_monitoring_runs ENABLE ROW LEVEL SECURITY/i,
      );
      expect(sqlContent).toMatch(
        /ALTER TABLE public\.scientific_monitoring_runs FORCE ROW LEVEL SECURITY/i,
      );
      expect(sqlContent).toMatch(
        /REVOKE ALL ON TABLE public\.scientific_monitoring_runs FROM PUBLIC, clinbase_auth/i,
      );
      expect(sqlContent).toMatch(
        /GRANT SELECT, INSERT, UPDATE ON TABLE public\.scientific_monitoring_runs TO clinbase_app/i,
      );
      expect(sqlContent).not.toMatch(
        /GRANT .*DELETE.* ON TABLE public\.scientific_monitoring_runs/i,
      );
      expect(sqlContent).toMatch(/scientific_monitoring_triage_editor/i);
    });
  });

  describe("4. Resiliência a Falhas de APIs Externas", () => {
    it("trata HTTP 429 (rate limit), HTTP 503, timeout e JSON malformado com ExternalDiscoveryError tipado", async () => {
      const rateLimitedFetch = vi.fn(async () =>
        new Response("Too Many Requests", {
          status: 429,
          headers: { "retry-after": "0" },
        }),
      ) as unknown as typeof fetch;

      await expect(
        searchEuropePmc("heart failure", 3, {
          fetchImpl: rateLimitedFetch,
          maxRetries: 1,
        }),
      ).rejects.toMatchObject({
        name: "ExternalDiscoveryError",
        code: "RATE_LIMITED",
        statusCode: 429,
      });

      const malformedFetch = vi.fn(async () =>
        new Response("<html>not-json</html>", { status: 200 }),
      ) as unknown as typeof fetch;

      await expect(
        searchCrossref("heart failure", 3, {
          fetchImpl: malformedFetch,
          maxRetries: 0,
        }),
      ).rejects.toMatchObject({
        name: "ExternalDiscoveryError",
        code: "MALFORMED_RESPONSE",
      });

      const abortFetch = vi.fn(async () => {
        const err = new Error("The operation was aborted");
        err.name = "AbortError";
        throw err;
      }) as unknown as typeof fetch;

      await expect(
        searchEuropePmc("copd", 3, {
          fetchImpl: abortFetch,
          maxRetries: 0,
        }),
      ).rejects.toBeInstanceOf(ExternalDiscoveryError);
    });
  });

  describe("5. Interface Administrativa (MonitoringConsole)", () => {
    const sampleEvents: EnrichedMonitoringEventItem[] = [
      {
        id: "ev-1",
        runId: null,
        sourceId: SRC_ESC_2021,
        sourceTitle: "2021 ESC Heart Failure Guidelines",
        previousSourceId: SRC_ESC_2021,
        previousSourceTitle: "2021 ESC Heart Failure Guidelines",
        organizationId: ORG_ESC,
        organizationName: "European Society of Cardiology",
        organizationAcronym: "ESC",
        specialtyId: SP_CARDIO,
        specialtyName: "Cardiologia",
        discoveryProvider: "europepmc",
        documentType: "guideline_update",
        evidenceTier: "guideline_consensus",
        matchConfidence: "direct_match",
        nationalStage: null,
        pharmacologyImpact: true,
        eventType: "guideline_update",
        impactLevel: "high",
        status: "alert_opened",
        title: "[ESC] 2026 Focused Update Heart Failure Guidelines",
        discoveredTitle: "2026 Focused Update Heart Failure Guidelines",
        summary: "Atualização relacionada ao capítulo ICFEr.",
        externalReferenceUrl: "https://doi.org/10.1093/eurheartj/ehaf999",
        externalIdentifier: "10.1093/eurheartj/ehaf999",
        discoveredDoi: "10.1093/eurheartj/ehaf999",
        discoveredPmid: "41999999",
        discoveredVersion: "2026 Update",
        discoveredPublishedDate: "2026-08-29",
        discoveredUpdatedDate: null,
        comparisonAvailability: "metadata_only",
        assignedTo: null,
        assignedToName: null,
        impactedDiseaseIds: [DIS_ICFER],
        impactedClaimIds: [CLM_ICFER_SGLT2],
        impactedChapters: [
          {
            id: DIS_ICFER,
            slug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
            name: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
            specialtyName: "Cardiologia",
            editorialStatus: "published",
            hasPublishedSnapshot: true,
          },
        ],
        impactedClaims: [
          {
            id: CLM_ICFER_SGLT2,
            diseaseId: DIS_ICFER,
            diseaseName: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
            statementText: "Inibidores de SGLT2 recomendados na ICFEr.",
            brazilianAlignmentStatus: "aligned",
          },
        ],
        matchDetails: {},
        detectedAt: "2027-01-01T12:00:00.000Z",
        verifiedAt: null,
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: null,
        updatedAt: "2027-01-01T12:00:00.000Z",
      },
      {
        id: "ev-2",
        runId: null,
        sourceId: SRC_GOLD_2027,
        sourceTitle: "GOLD 2027 Report",
        previousSourceId: SRC_GOLD_2027,
        previousSourceTitle: "GOLD 2027 Report",
        organizationId: ORG_GOLD,
        organizationName: "GOLD",
        organizationAcronym: "GOLD",
        specialtyId: SP_PNEUMO,
        specialtyName: "Pneumologia",
        discoveryProvider: "crossref",
        documentType: "retraction",
        evidenceTier: "official_protocol_regulatory",
        matchConfidence: "direct_match",
        nationalStage: null,
        pharmacologyImpact: false,
        eventType: "retraction",
        impactLevel: "critical",
        status: "alert_opened",
        title: "[GOLD] Alerta crítico de retratação simulada em teste UI",
        discoveredTitle: "Alerta crítico de retratação",
        summary: "Impacto crítico na Pneumologia.",
        externalReferenceUrl: "https://goldcopd.org/",
        externalIdentifier: null,
        discoveredDoi: null,
        discoveredPmid: null,
        discoveredVersion: null,
        discoveredPublishedDate: null,
        discoveredUpdatedDate: null,
        comparisonAvailability: "metadata_only",
        assignedTo: null,
        assignedToName: null,
        impactedDiseaseIds: [DIS_DPOC],
        impactedClaimIds: [],
        impactedChapters: [
          {
            id: DIS_DPOC,
            slug: "doenca-pulmonar-obstrutiva-cronica-dpoc",
            name: "Doença Pulmonar Obstrutiva Crônica (DPOC)",
            specialtyName: "Pneumologia",
            editorialStatus: "draft",
            hasPublishedSnapshot: false,
          },
        ],
        impactedClaims: [],
        matchDetails: {},
        detectedAt: "2027-01-01T11:00:00.000Z",
        verifiedAt: null,
        resolvedBy: null,
        resolvedAt: null,
        resolutionNotes: null,
        updatedAt: "2027-01-01T11:00:00.000Z",
      },
    ];

    it("ordena críticos primeiro, filtra por especialidade/busca e exibe navegação direta ao capítulo afetado", () => {
      render(
        <MonitoringConsole
          events={sampleEvents}
          runs={[]}
          filterOptions={{
            specialties: [
              { id: SP_CARDIO, name: "Cardiologia", slug: "cardiologia" },
              { id: SP_PNEUMO, name: "Pneumologia", slug: "pneumologia" },
            ],
            organizations: [
              { id: ORG_ESC, name: "European Society of Cardiology", acronym: "ESC" },
              { id: ORG_GOLD, name: "GOLD", acronym: "GOLD" },
            ],
            chapters: [
              {
                id: DIS_ICFER,
                name: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
                specialtyName: "Cardiologia",
              },
            ],
          }}
          canCloseAlerts={true}
        />,
      );

      expect(
        screen.getByText(/Fila de alertas científicos \(2 de 2\)/i),
      ).toBeInTheDocument();

      // Filtra por Cardiologia
      fireEvent.change(screen.getByLabelText("Filtrar por especialidade"), {
        target: { value: SP_CARDIO },
      });

      expect(
        screen.getByText(/Fila de alertas científicos \(1 de 2\)/i),
      ).toBeInTheDocument();

      // Link direto de edicao do capitulo ICFEr
      const editLink = screen.getByRole("link", { name: /Abrir edição/i });
      expect(editLink).toHaveAttribute(
        "href",
        `/admin/biblioteca/doencas/${DIS_ICFER}`,
      );

      // Tenta descartar sem justificativa -> erro visivel no role="alert"
      fireEvent.click(
        screen.getByRole("button", { name: /Descartar \(preservar histórico\)/i }),
      );
      expect(screen.getByRole("alert")).toHaveTextContent(
        /justificativa objetiva/i,
      );
    });
  });
});
