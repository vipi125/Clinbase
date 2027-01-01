import { describe, expect, it, vi } from "vitest";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike } from "@/db/runtime";
import {
  classifyBrazilianNationalStage,
  fetchAnvisaOpenDataChanges,
  fetchMinisterioSaudeRss,
} from "@/services/evidence/brazilian-discovery-service";
import type { DiscoveredPublication } from "@/services/evidence/discovery-service";
import {
  analyzeDiscoveredPublication,
  classifyDiscoveredDocumentType,
  classifyMonitoringImpact,
  type MonitoringCatalogSnapshot,
} from "@/services/evidence/monitoring-intelligence";
import { executeScientificMonitoringRun } from "@/services/evidence/monitoring-service";
import { searchPublishedLibraryChapters } from "@/services/library/library-service";
import { handleScheduledScientificMonitoring } from "@/workers/scheduled-monitoring";

function makeCatalog(): MonitoringCatalogSnapshot {
  return {
    specialties: [
      { id: "sp-cardio", slug: "cardiologia", name: "Cardiologia" },
      { id: "sp-pneumo", slug: "pneumologia", name: "Pneumologia" },
      { id: "sp-infecto", slug: "infectologia", name: "Infectologia" },
      { id: "sp-nefro", slug: "nefrologia", name: "Nefrologia" },
      { id: "sp-psiq", slug: "psiquiatria", name: "Psiquiatria" },
    ],
    organizations: [
      {
        id: "org-gold",
        slug: "gold",
        acronym: "GOLD",
        name: "Global Initiative for Chronic Obstructive Lung Disease",
        kind: "medical_society",
        scope: "global",
        officialUrl: "https://goldcopd.org",
        specialtyIds: ["sp-pneumo"],
      },
      {
        id: "org-kdigo",
        slug: "kdigo",
        acronym: "KDIGO",
        name: "Kidney Disease: Improving Global Outcomes",
        kind: "medical_society",
        scope: "global",
        officialUrl: "https://kdigo.org",
        specialtyIds: ["sp-nefro"],
      },
      {
        id: "org-sbc",
        slug: "sbc",
        acronym: "SBC",
        name: "Sociedade Brasileira de Cardiologia",
        kind: "medical_society",
        scope: "national_br",
        officialUrl: "https://www.portal.cardiol.br",
        specialtyIds: ["sp-cardio"],
      },
    ],
    sources: [
      {
        id: "src-gold-2027",
        organizationId: "org-gold",
        title: "Global Strategy for the Diagnosis, Management, and Prevention of COPD (GOLD 2027 Report)",
        institution: "GOLD",
        scope: "global",
        sourceType: "guideline",
        evidenceCategory: "evidence_based_guideline",
        publicationYear: 2026,
        publishedDate: "2026-11-20",
        lastUpdatedDate: "2026-11-20",
        versionLabel: "v1.1",
        doi: null,
        pmid: null,
        nctId: null,
        url: "https://goldcopd.org/2027-gold-report-and-pocket-guide/",
        verificationStatus: "verified",
        supersededBySourceId: null,
        isActive: true,
        linkedDiseaseIds: ["dis-dpoc"],
        linkedClaimIds: ["cl-dpoc-lama"],
      },
      {
        id: "src-kdigo-2024",
        organizationId: "org-kdigo",
        title: "KDIGO 2024 Clinical Practice Guideline for the Evaluation and Management of Chronic Kidney Disease",
        institution: "KDIGO",
        scope: "global",
        sourceType: "guideline",
        evidenceCategory: "evidence_based_guideline",
        publicationYear: 2024,
        publishedDate: "2024-04-01",
        lastUpdatedDate: "2024-04-01",
        versionLabel: "2024",
        doi: "10.1016/j.kint.2023.10.018",
        pmid: null,
        nctId: null,
        url: "https://kdigo.org/guidelines/ckd-evaluation-and-management/",
        verificationStatus: "verified",
        supersededBySourceId: null,
        isActive: true,
        linkedDiseaseIds: ["dis-drc"],
        linkedClaimIds: ["cl-drc-sglt2"],
      },
    ],
    diseases: [
      {
        id: "dis-icfer",
        slug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
        name: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
        specialtyId: "sp-cardio",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        editorialStatus: "published",
        hasPublishedSnapshot: true,
      },
      {
        id: "dis-dpoc",
        slug: "doenca-pulmonar-obstrutiva-cronica-dpoc",
        name: "Doença Pulmonar Obstrutiva Crônica (DPOC)",
        specialtyId: "sp-pneumo",
        specialtySlug: "pneumologia",
        specialtyName: "Pneumologia",
        editorialStatus: "draft",
        hasPublishedSnapshot: false,
      },
      {
        id: "dis-pac",
        slug: "pneumonia-adquirida-na-comunidade-no-adulto",
        name: "Pneumonia Adquirida na Comunidade (PAC) no Adulto",
        specialtyId: "sp-infecto",
        specialtySlug: "infectologia",
        specialtyName: "Infectologia",
        editorialStatus: "draft",
        hasPublishedSnapshot: false,
      },
      {
        id: "dis-drc",
        slug: "doenca-renal-cronica-drc",
        name: "Doença Renal Crônica (DRC)",
        specialtyId: "sp-nefro",
        specialtySlug: "nefrologia",
        specialtyName: "Nefrologia",
        editorialStatus: "draft",
        hasPublishedSnapshot: false,
      },
      {
        id: "dis-tdm",
        slug: "transtorno-depressivo-maior",
        name: "Transtorno Depressivo Maior",
        specialtyId: "sp-psiq",
        specialtySlug: "psiquiatria",
        specialtyName: "Psiquiatria",
        editorialStatus: "draft",
        hasPublishedSnapshot: false,
      },
    ],
    claims: [
      {
        id: "cl-ic-sglt2",
        diseaseId: "dis-icfer",
        diseaseName: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
        specialtyId: "sp-cardio",
        statementText: "Dapagliflozina ou empagliflozina (iSGLT2) reduzem hospitalização e mortalidade cardiovascular na ICFEr.",
        recommendationSummary: "Iniciar iSGLT2 como pilar quádruplo.",
        linkedSourceIds: [],
      },
      {
        id: "cl-ic-bb",
        diseaseId: "dis-icfer",
        diseaseName: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
        specialtyId: "sp-cardio",
        statementText: "Carvedilol, bisoprolol ou succinato de metoprolol reduzem mortalidade na ICFEr estável.",
        recommendationSummary: "Titular betabloqueador baseado em evidência.",
        linkedSourceIds: [],
      },
      {
        id: "cl-dpoc-lama",
        diseaseId: "dis-dpoc",
        diseaseName: "Doença Pulmonar Obstrutiva Crônica (DPOC)",
        specialtyId: "sp-pneumo",
        statementText: "LAMA isolado é opção inicial preferencial no Grupo A da DPOC conforme GOLD 2027.",
        recommendationSummary: "LAMA inicial no Grupo A.",
        linkedSourceIds: ["src-gold-2027"],
      },
      {
        id: "cl-drc-sglt2",
        diseaseId: "dis-drc",
        diseaseName: "Doença Renal Crônica (DRC)",
        specialtyId: "sp-nefro",
        statementText: "iSGLT2 reduz progressão da DRC com TFGe >= 20 mL/min/1,73m².",
        recommendationSummary: "Nefroproteção com iSGLT2.",
        linkedSourceIds: ["src-kdigo-2024"],
      },
      {
        id: "cl-tdm-isrs",
        diseaseId: "dis-tdm",
        diseaseName: "Transtorno Depressivo Maior",
        specialtyId: "sp-psiq",
        statementText: "ISRS (sertralina ou escitalopram) constituem primeira linha no Transtorno Depressivo Maior.",
        recommendationSummary: "ISRS como primeira linha.",
        linkedSourceIds: [],
      },
    ],
    brazilianAssessments: [],
  };
}

function makePub(partial: Partial<DiscoveredPublication>): DiscoveredPublication {
  return {
    provider: "crossref",
    title: "Placeholder publication title",
    authors: null,
    journalOrInstitution: "Journal of Clinical Medicine",
    publicationYear: 2026,
    publishedDate: "2026-06-01",
    updatedDate: null,
    versionLabel: null,
    volume: null,
    issue: null,
    pages: null,
    doi: "10.1000/test-stage8",
    pmid: null,
    pmcid: null,
    nctId: null,
    issn: null,
    url: "https://doi.org/10.1000/test-stage8",
    publicationTypes: ["journal-article"],
    hasFullTextAvailable: false,
    stage: "bibliographic_discovery",
    ...partial,
  };
}

describe("CLINBASE — Etapa 8: Testes Adversariais, Precisão Clínica, Fontes BR e Agendamento", () => {
  it("bloqueia falsos positivos adversariais clássicos: respiratory depression x TDM e HAP/VAP x PAC", () => {
    const catalog = makeCatalog();

    const respDep = analyzeDiscoveredPublication(
      makePub({
        title: "Opioid-induced respiratory depression monitoring in postoperative patients",
        doi: "10.1000/resp-dep-1",
      }),
      catalog,
    );
    expect(respDep.impactedDiseaseIds).not.toContain("dis-tdm");
    expect(respDep.impactedClaimIds).not.toContain("cl-tdm-isrs");

    const hap = analyzeDiscoveredPublication(
      makePub({
        title: "Antibiotic de-escalation in hospital-acquired pneumonia and ventilator-associated pneumonia",
        doi: "10.1000/hap-vap-1",
      }),
      catalog,
    );
    expect(hap.impactedDiseaseIds).not.toContain("dis-pac");
  });

  it("não promove estudos observacionais, diagnósticos, epidemiológicos ou que citam diretrizes para new_guideline/guideline_update", () => {
    const cases = [
      "Determination of the kidney injury in multiple myeloma according to the KDIGO 2012 acute kidney injury guideline",
      "Six-minute walk distance uncovers high-risk HFrEF patients despite guideline-based assessment",
      "Comparison of Diagnostic and Therapeutic Protocols for COPD (GOLD vs. ATS/ERS)",
      "Diagnostic accuracy and sensitivity and specificity of lung ultrasound in adult pneumonia",
      "Prevalence of chronic kidney disease and burden of disease in Latin America: population-based study",
      "Life cycle of guideline development in cardiology: methodological appraisal",
    ];

    for (const title of cases) {
      const cls = classifyDiscoveredDocumentType(makePub({ title }), false);
      expect(cls.documentType).not.toBe("new_guideline");
      expect(cls.documentType).not.toBe("guideline_update");
      expect(cls.evidenceTier).toBe("observational_study");
    }
  });

  it("bloqueia falsos positivos adversariais de mesma organização em doenças distintas (ASCO próstata x mama; ATS tuberculose x PAC)", () => {
    const catalog = makeCatalog();

    // Mesmo que ATS/IDSA publique diretriz de Tuberculose, NAO deve vincular diretamente a PAC
    const tbGuideline = analyzeDiscoveredPublication(
      makePub({
        title: "ATS/CDC/ERS/IDSA Updated Guideline on the Treatment of Tuberculosis",
        journalOrInstitution: "American Journal of Respiratory and Critical Care Medicine",
        doi: "10.1000/ats-tb-2026",
      }),
      catalog,
    );
    expect(tbGuideline.impactedDiseaseIds).not.toContain("dis-pac");
    expect(tbGuideline.previousSourceId).toBeNull();

    // Comentarios/highlights sobre diretriz NAO viram new_guideline/guideline_update
    const highlightCls = classifyDiscoveredDocumentType(
      makePub({
        title: "Clinical guideline highlights for the hospitalist: 2026 IDSA/PIDS complicated community-acquired pneumonia",
      }),
      false,
    );
    expect(highlightCls.documentType).toBe("other");
    expect(highlightCls.evidenceTier).toBe("observational_study");

    const llmEvalCls = classifyDiscoveredDocumentType(
      makePub({
        title: "Do large language models meet professional standards in rhinoplasty? A comparative evaluation with AAO-HNS guidelines",
      }),
      false,
    );
    expect(llmEvalCls.documentType).toBe("other");
  });

  it("rejeita datas futuras inválidas, diretrizes antigas substituídas e degrada retratações sem vínculo direto", () => {
    const catalog = makeCatalog();

    const futureDate = analyzeDiscoveredPublication(
      makePub({
        title: "Future COPD Clinical Practice Guideline",
        publicationYear: 2105,
        doi: "10.1000/future-2105",
      }),
      catalog,
    );
    expect(futureDate.shouldCreateAlert).toBe(false);
    expect(futureDate.skipReason).toMatch(/corrompido/i);

    const oldGuideline = analyzeDiscoveredPublication(
      makePub({
        title: "GOLD 2020 Global Strategy for Chronic Obstructive Pulmonary Disease",
        journalOrInstitution: "GOLD",
        publicationYear: 2020,
        doi: "10.1000/gold-2020",
      }),
      catalog,
    );
    expect(oldGuideline.shouldCreateAlert).toBe(false);
    expect(oldGuideline.skipReason).toMatch(/anterior à referência vigente/i);

    const unlinkedRetraction = analyzeDiscoveredPublication(
      makePub({
        title: "Retraction Note: Experimental mouse model of rare metabolic pathway",
        isRetractedFlag: true,
        doi: "10.1000/retract-unlinked",
      }),
      catalog,
    );
    expect(unlinkedRetraction.documentType).toBe("retraction");
    expect(unlinkedRetraction.impactLevel).toBe("moderate");
    expect(unlinkedRetraction.impactedClaimIds).toHaveLength(0);
  });

  it("mantém associação seletiva de claims (intervenção específica) e explicita limitação quando sem texto completo", () => {
    const catalog = makeCatalog();

    const sglt2Trial = analyzeDiscoveredPublication(
      makePub({
        title: "Randomized controlled trial of dapagliflozin in heart failure with reduced ejection fraction (HFrEF)",
        hasFullTextAvailable: false,
        doi: "10.1000/dapa-hfref-2026",
      }),
      catalog,
    );
    expect(sglt2Trial.documentType).toBe("clinical_trial");
    expect(sglt2Trial.evidenceTier).toBe("randomized_trial");
    expect(sglt2Trial.comparisonAvailability).toBe("metadata_only");
    expect(sglt2Trial.matchDetails.versionComparison?.limitationNote).toMatch(
      /Apenas metadados/i,
    );
    expect(sglt2Trial.impactedDiseaseIds).toContain("dis-icfer");
    expect(sglt2Trial.impactedClaimIds).toContain("cl-ic-sglt2");
    expect(sglt2Trial.impactedClaimIds).not.toContain("cl-ic-bb");
  });

  it("distingue artigo comum em periódico brasileiro de diretriz oficial de sociedade", () => {
    const journalArticle = classifyDiscoveredDocumentType(
      makePub({
        provider: "br_societies_openalex",
        title: "Análise retrospectiva de pacientes com hipertensão em ambulatório universitário",
        journalOrInstitution: "Arquivos Brasileiros de Cardiologia",
        publicationTypes: ["journal-article", "brazilian_medical_journal"],
      }),
      false,
    );
    expect(journalArticle.documentType).toBe("other");

    const officialBrGuideline = classifyDiscoveredDocumentType(
      makePub({
        provider: "br_societies_openalex",
        title: "Diretriz Brasileira de Insuficiência Cardíaca Crônica e Aguda — SBC 2026",
        journalOrInstitution: "Arquivos Brasileiros de Cardiologia",
        publicationTypes: ["journal-article", "brazilian_medical_journal"],
      }),
      false,
    );
    expect(officialBrGuideline.documentType).toBe("new_guideline");
    expect(officialBrGuideline.evidenceTier).toBe("guideline_consensus");
  });

  it("não promove mudança simples de ETag/metadado ANVISA para impacto alto/crítico e filtra ruído cerimonial do MS RSS", async () => {
    const mockHeadFetch = vi.fn(async () =>
      new Response(null, {
        status: 200,
        headers: {
          "last-modified": "Fri, 01 Jan 2027 14:46:36 GMT",
          etag: '"1cdfff-6640334f4e5b3"',
          "content-length": "1892351",
        },
      }),
    ) as unknown as typeof fetch;

    const anvisaItems = await fetchAnvisaOpenDataChanges({ fetchImpl: mockHeadFetch });
    expect(anvisaItems.length).toBe(3);
    expect(anvisaItems[1]!.versionLabel).toContain("1.80 MB");
    expect(anvisaItems[1]!.publicationTypes).toContain("dataset_metadata_signal");

    const anvisaImpact = classifyMonitoringImpact({
      documentType: "regulatory_change",
      evidenceTier: "official_protocol_regulatory",
      matchConfidence: "weak_thematic_match",
      nationalStage: "anvisa_restriction",
      isPreprint: false,
      isDatasetMetadataSignalOnly: true,
      hasPreviousSource: false,
      matchedChapters: [],
      matchedClaims: [],
    });
    expect(anvisaImpact.level).toBe("low");
    expect(anvisaImpact.reasons.join(" ")).toMatch(/não comprova alteração clínica/i);

    const mockRssXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rdf:RDF>
        <item>
          <title>Ministério da Saúde promove Hackathon SUS e prêmio administrativo</title>
          <link>https://www.gov.br/saude/pt-br/assuntos/noticias/2026/hackathon</link>
          <description>Evento institucional de inovação</description>
          <dc:date>2026-12-20</dc:date>
        </item>
        <item>
          <title>Ministério da Saúde atualiza PCDT de DPOC com nova recomendação no SUS</title>
          <link>https://www.gov.br/saude/pt-br/assuntos/noticias/2026/pcdt-dpoc</link>
          <description>Atualização oficial de protocolo clínico</description>
          <dc:date>2026-12-21</dc:date>
        </item>
      </rdf:RDF>`;

    const mockRssFetch = vi.fn(async () => new Response(mockRssXml, { status: 200 })) as unknown as typeof fetch;
    const msItems = await fetchMinisterioSaudeRss(5, { fetchImpl: mockRssFetch });
    expect(msItems).toHaveLength(1);
    expect(msItems[0]!.title).toContain("PCDT de DPOC");
    expect(classifyBrazilianNationalStage("Consulta Pública CONITEC nº 45", "conitec")).toBe(
      "public_consultation",
    );
    expect(classifyBrazilianNationalStage("Decisão de não incorporação ao SUS", "conitec")).toBe(
      "non_incorporation_decision",
    );
  });

  it("previne execuções agendadas concorrentes e garante que falhas inesperadas fechem a run como failed", async () => {
    // 1. Prevencao de concorrencia em handleScheduledScientificMonitoring
    // Nota: Drizzle node-postgres usa rowMode: 'array' internamente em tx.select()
    const concurrentClientFactory = (): PgClientLike => ({
      connect: vi.fn(async () => undefined),
      query: vi.fn(async (input: string | { text: string; rowMode?: string }) => {
        const sqlText = typeof input === "string" ? input : input.text;
        const isArrayMode = typeof input !== "string" && input.rowMode === "array";
        if (/from\s+"scientific_monitoring_runs"/i.test(sqlText)) {
          return {
            rows: isArrayMode
              ? [["run-already-running-1"]]
              : [{ id: "run-already-running-1" }],
          };
        }
        return { rows: [] };
      }),
      end: vi.fn(async () => undefined),
    });

    const outcome = await handleScheduledScientificMonitoring(
      { cron: "0 6 * * *", scheduledTime: Date.now() },
      { CLINBASE_ENABLE_SCHEDULED_MONITORING: "true" },
      {
        localFallbackUrl: "postgres://clinbase_app:test@localhost:5432/clinbase_dev",
        clientFactory: concurrentClientFactory,
      },
    );
    expect(outcome.skipped).toBe(true);
    expect(outcome.reason).toMatch(/concorrente já em andamento/i);

    // 2. Fechamento seguro como 'failed' se Phase 3 lancar erro inesperado
    const recordedQueries: string[] = [];
    let phase3FailedOnce = false;
    const failPhase3ClientFactory = (): PgClientLike => ({
      connect: vi.fn(async () => undefined),
      query: vi.fn(async (input: string | { text: string; rowMode?: string }) => {
        const sqlText = typeof input === "string" ? input : input.text;
        const isArrayMode = typeof input !== "string" && input.rowMode === "array";
        recordedQueries.push(sqlText);
        if (/insert into "scientific_monitoring_runs"/i.test(sqlText)) {
          return {
            rows: isArrayMode
              ? [["run-fail-recovery-1"]]
              : [{ id: "run-fail-recovery-1" }],
          };
        }
        if (/insert into "audit_logs"/i.test(sqlText) && !phase3FailedOnce) {
          phase3FailedOnce = true;
          throw new Error("Simulated transient DB write failure in phase 3");
        }
        return { rows: [] };
      }),
      end: vi.fn(async () => undefined),
    });

    const adminActor = createServerVerifiedActorContext({
      actorId: "admin-test-1",
      role: "admin",
    });

    await expect(
      executeScientificMonitoringRun(
        adminActor,
        {
          providers: ["europepmc"],
          customQuery: "heart failure guideline",
          maxPerProvider: 1,
          includeRetractionAudit: false,
          triggerMode: "manual",
        },
        {
          localFallbackUrl: "postgres://clinbase_app:test@localhost:5432/clinbase_dev",
          clientFactory: failPhase3ClientFactory,
          fetchImpl: vi.fn(async () =>
            new Response(JSON.stringify({ resultList: { result: [] } }), { status: 200 }),
          ) as unknown as typeof fetch,
        },
      ),
    ).rejects.toThrow(/Failed query: insert into "audit_logs"|Simulated transient DB write failure/i);

    // Confirma que a transacao de recuperacao executou UPDATE em scientific_monitoring_runs
    const recoveryUpdates = recordedQueries.filter((q) =>
      /update "scientific_monitoring_runs"/i.test(q),
    );
    expect(recoveryUpdates.length).toBeGreaterThanOrEqual(1);
  });

  it("busca capítulos publicados na biblioteca global sob FORCE RLS sem expor rascunhos nem authenticated_only a anon", async () => {
    const executedSql: string[] = [];
    const mockClientFactory = (): PgClientLike => ({
      connect: vi.fn(async () => undefined),
      query: vi.fn(async (input: string | { text: string; rowMode?: string }) => {
        const sqlText = typeof input === "string" ? input : input.text;
        const isArrayMode = typeof input !== "string" && input.rowMode === "array";
        executedSql.push(sqlText);
        if (/from\s+"diseases"/i.test(sqlText)) {
          return {
            rows: isArrayMode
              ? [
                  [
                    "dis-icfer",
                    "insuficiencia-cardiaca-fracao-ejecao-reduzida",
                    "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
                    "Abordagem diagnóstica e terapia quádrupla.",
                    ["I50", "I50.0"],
                    ["ICFEr", "Heart failure with reduced ejection fraction"],
                    ["coração fraco"],
                    "public_selected",
                    "cardiologia",
                    "Cardiologia",
                    null,
                  ],
                ]
              : [
                  {
                    id: "dis-icfer",
                    slug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
                    name: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
                    summary: "Abordagem diagnóstica e terapia quádrupla.",
                    icd10_codes: ["I50", "I50.0"],
                    synonyms: ["ICFEr", "Heart failure with reduced ejection fraction"],
                    popular_terms: ["coração fraco"],
                    visibility: "public_selected",
                    specialty_slug: "cardiologia",
                    specialty_name: "Cardiologia",
                    published_snapshot: null,
                  },
                ],
          };
        }
        return { rows: [] };
      }),
      end: vi.fn(async () => undefined),
    });

    const hits = await searchPublishedLibraryChapters(ANONYMOUS_ACTOR, "I50", {
      localFallbackUrl: "postgres://clinbase_app:test@localhost:5432/clinbase_dev",
      clientFactory: mockClientFactory,
    });

    expect(hits).toHaveLength(1);
    expect(hits[0]!.slug).toBe("insuficiencia-cardiaca-fracao-ejecao-reduzida");
    expect(
      executedSql.some(
        (q) =>
          q.includes("editorial_status") &&
          q.includes("published_version_id") &&
          q.includes("visibility"),
      ),
    ).toBe(true);
  });
});
