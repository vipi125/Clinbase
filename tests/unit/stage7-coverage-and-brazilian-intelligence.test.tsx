import fs from "node:fs";
import path from "node:path";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { assertValidActorContext } from "@/db/actor";
import {
  createServerVerifiedActorContext,
  createSystemMonitorActorContext,
} from "@/db/internal/verified-actor";
import { buildStructuralSpecialtySeedRows } from "@/db/seed/specialties";
import {
  analyzeDiscoveredPublication,
  classifyBrazilianNationalStage,
  CLINICAL_TAXONOMY_CLUSTERS,
  detectTaxonomyClusters,
  fetchAnvisaOpenDataChanges,
  fetchConitecUpdates,
  fetchMinisterioSaudeRss,
  getClustersForSpecialty,
  getSpecialtyMonitoringProfile,
  searchBrazilianMedicalSocieties,
  SPECIALTY_MONITORING_PROFILES,
  type DiscoveredPublication,
  type MonitoringCatalogSnapshot,
} from "@/services/evidence";
import { executeScientificMonitoringRun } from "@/services/evidence/monitoring-service";
import { handleScheduledScientificMonitoring } from "@/workers/scheduled-monitoring";
import { MonitoringConsole } from "@/components/admin/MonitoringConsole";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

describe("CLINBASE Etapa 7 — Expansão da Inteligência Científica, Precisão e Cobertura Nacional", () => {
  describe("1. Matriz e Taxonomia Clínica das 29 Especialidades", () => {
    it("cobre integralmente todas as 29 especialidades do seed com perfil de busca e ao menos 2 clusters estáveis por especialidade", () => {
      const seedSpecialties = buildStructuralSpecialtySeedRows();
      expect(seedSpecialties).toHaveLength(29);
      expect(SPECIALTY_MONITORING_PROFILES).toHaveLength(29);

      const uniqueClusterIds = new Set(CLINICAL_TAXONOMY_CLUSTERS.map((c) => c.id));
      expect(uniqueClusterIds.size).toBe(CLINICAL_TAXONOMY_CLUSTERS.length);
      expect(CLINICAL_TAXONOMY_CLUSTERS.length).toBeGreaterThanOrEqual(58);

      for (const sp of seedSpecialties) {
        const profile = getSpecialtyMonitoringProfile(sp.slug);
        expect(profile, `Perfil ausente para ${sp.slug}`).not.toBeNull();
        expect(profile?.primarySearchQuery.length).toBeGreaterThan(10);

        const clusters = getClustersForSpecialty(sp.slug);
        expect(
          clusters.length,
          `Menos de 2 clusters para ${sp.slug}`,
        ).toBeGreaterThanOrEqual(2);
      }
    });

    it("aplica termos de exclusão/desambiguação eliminando falsos positivos clínicos reais", () => {
      // Depressao respiratoria NAO pode casar com Transtorno Depressivo Maior
      const respDep = detectTaxonomyClusters(
        "Gabapentinoid-Opioid Co-Prescribing in Older Adults: Respiratory Depression and Prevention",
      );
      expect(respDep.some((h) => h.cluster.id === "psych_major_depression")).toBe(
        false,
      );

      // Pneumonia hospitalar NAO pode casar com PAC
      const hap = detectTaxonomyClusters(
        "Hospital-acquired pneumonia: risk factors, microbial etiology and treatment",
      );
      expect(hap.some((h) => h.cluster.id === "infec_cap")).toBe(false);

      // Coluna cervical NAO pode casar com rastreamento de cancer do colo do utero
      const spine = detectTaxonomyClusters(
        "Cervical spine trauma imaging and stabilization guideline",
      );
      expect(spine.some((h) => h.cluster.id === "prev_cervical_screening")).toBe(
        false,
      );

      // Hipertensao pulmonar NAO pode casar com hipertensao arterial sistemica
      const ph = detectTaxonomyClusters(
        "ESC/ERS Guidelines for pulmonary hypertension diagnosis and treatment",
      );
      expect(ph.some((h) => h.cluster.id === "cardio_hypertension")).toBe(false);
    });
  });

  describe("2. Precisão da Correspondência, Confiança e Seleção Seletiva de Claims", () => {
    const spInfec = "11111111-1111-4111-8111-111111111111";
    const disPac = "22222222-2222-4222-8222-222222222222";
    const clmCurb = "33333333-3333-4333-8333-333333333333";
    const clmAmox = "44444444-4444-4444-8444-444444444444";
    const clmCort = "55555555-5555-4555-8555-555555555555";

    const miniCatalog: MonitoringCatalogSnapshot = {
      specialties: [{ id: spInfec, slug: "infectologia", name: "Infectologia" }],
      organizations: [],
      sources: [],
      diseases: [
        {
          id: disPac,
          slug: "pneumonia-adquirida-na-comunidade-no-adulto",
          name: "Pneumonia Adquirida na Comunidade (PAC) no Adulto",
          specialtyId: spInfec,
          specialtySlug: "infectologia",
          specialtyName: "Infectologia",
          editorialStatus: "draft",
          hasPublishedSnapshot: false,
        },
      ],
      claims: [
        {
          id: clmCurb,
          diseaseId: disPac,
          diseaseName: "Pneumonia Adquirida na Comunidade (PAC) no Adulto",
          specialtyId: spInfec,
          statementText: "Utilizar PSI e CURB-65 para estratificação de gravidade na PAC.",
          recommendationSummary: "Escore clínico validado.",
          linkedSourceIds: [],
        },
        {
          id: clmAmox,
          diseaseId: disPac,
          diseaseName: "Pneumonia Adquirida na Comunidade (PAC) no Adulto",
          specialtyId: spInfec,
          statementText: "Prescrever amoxicilina em adultos hígidos ambulatoriais.",
          recommendationSummary: "Primeira linha ambulatorial.",
          linkedSourceIds: [],
        },
        {
          id: clmCort,
          diseaseId: disPac,
          diseaseName: "Pneumonia Adquirida na Comunidade (PAC) no Adulto",
          specialtyId: spInfec,
          statementText: "Considerar hidrocortisona/corticoide na PAC grave em UTI.",
          recommendationSummary: "Excluir influenza grave.",
          linkedSourceIds: [],
        },
      ],
      brazilianAssessments: [],
    };

    const basePub = (overrides: Partial<DiscoveredPublication>): DiscoveredPublication => ({
      provider: "europepmc",
      title: "Sample",
      authors: null,
      journalOrInstitution: "Lancet Respir Med",
      publicationYear: 2026,
      publishedDate: "2026-10-01",
      volume: null,
      issue: null,
      pages: null,
      doi: "10.1000/test.2026",
      pmid: "42000001",
      pmcid: null,
      nctId: null,
      issn: null,
      url: "https://doi.org/10.1000/test.2026",
      stage: "bibliographic_discovery",
      ...overrides,
    });

    it("associa seletivamente apenas a claim relacionada à intervenção/escore sem vincular todas as claims do capítulo", () => {
      const curbMeta = basePub({
        title:
          "Systematic review and meta-analysis of CURB-65 versus PSI in adult community-acquired pneumonia",
        publicationTypes: ["Meta-Analysis"],
      });

      const result = analyzeDiscoveredPublication(curbMeta, miniCatalog);

      expect(result.shouldCreateAlert).toBe(true);
      expect(result.evidenceTier).toBe("systematic_review_meta");
      expect(result.matchConfidence).toBe("strong_clinical_match");
      expect(result.impactedDiseaseIds).toEqual([disPac]);
      // Deve vincular SOMENTE a claim de CURB-65/PSI, e NAO amoxicilina nem corticoide!
      expect(result.impactedClaimIds).toEqual([clmCurb]);
    });

    it("rejeita publicações com datas corrompidas no futuro distante (ex.: Crossref 2106)", () => {
      const corrupted = basePub({
        provider: "crossref",
        title: "Corrupted future publication on community-acquired pneumonia",
        publicationYear: 2106,
        publishedDate: "2106-06-20",
      });
      const result = analyzeDiscoveredPublication(corrupted, miniCatalog);
      expect(result.shouldCreateAlert).toBe(false);
      expect(result.skipReason).toMatch(/corrompido/i);
    });

    it("não classifica como crítico uma retratação sem vínculo direto a recomendação vigente", () => {
      const unrelatedRetraction = basePub({
        title: "Retraction: Experimental biomarker assay in healthy volunteers",
        isRetractedFlag: true,
        publicationTypes: ["Retracted Publication"],
      });
      const result = analyzeDiscoveredPublication(unrelatedRetraction, miniCatalog);
      expect(result.documentType).toBe("retraction");
      expect(result.impactLevel).toBe("moderate");
    });
  });

  describe("3. Inteligência Brasileira (CONITEC, MS RSS, ANVISA Dados Abertos e Sociedades BR)", () => {
    it("diferencia corretamente consulta pública, relatório preliminar, decisão de incorporação e ANVISA", () => {
      expect(
        classifyBrazilianNationalStage(
          "Consulta Pública nº 45: atualização do PCDT de Diabetes Tipo 2",
          "conitec",
        ),
      ).toBe("public_consultation");
      expect(
        classifyBrazilianNationalStage(
          "Relatório preliminar da Conitec avalia novo biológico na DPOC",
          "conitec",
        ),
      ).toBe("preliminary_report");
      expect(
        classifyBrazilianNationalStage(
          "Portaria SECTICS incorpora medicamento ao SUS para ICFEr",
          "conitec",
        ),
      ).toBe("incorporation_decision");
      expect(
        classifyBrazilianNationalStage(
          "Decisão de não incorporação ao SUS de terapia de alto custo",
          "conitec",
        ),
      ).toBe("non_incorporation_decision");
      expect(
        classifyBrazilianNationalStage(
          "VigiMed — atualização de notificações de farmacovigilância",
          "anvisa",
        ),
      ).toBe("anvisa_pharmacovigilance");
    });

    it("interpreta JSON oficial da CONITEC, RSS oficial do MS, HEAD ANVISA Dados Abertos e filtra revistas não médicas no OpenAlex BR", async () => {
      const conitecHtml = `<script>window.__data={"querystringsearch":{"subrequests":{"s1":{"items":[{"title":"Consulta Pública sobre atualização de PCDT de Câncer de Mama","@id":"/pt-br/assuntos/noticias/2026/cp-mama","effective":"2026-11-10T12:00:00+00:00","state":undefined}]}}}};</script>`;
      const conitecItems = await fetchConitecUpdates(5, {
        fetchImpl: vi.fn(async () => new Response(conitecHtml, { status: 200 })) as unknown as typeof fetch,
      });
      expect(conitecItems).toHaveLength(1);
      expect(conitecItems[0]?.nationalStageHint).toBe("public_consultation");

      const msXml = `<?xml version="1.0"?><rdf:RDF><item><title>Cerimônia institucional de premiação</title><link>https://www.gov.br/saude/nota-1</link><dc:date>2026-12-01T10:00:00Z</dc:date></item><item><title>Ministério da Saúde atualiza PCDT e vacinação contra VSR no SUS</title><link>https://www.gov.br/saude/pcdt-vsr</link><dc:date>2026-12-10T10:00:00Z</dc:date></item></rdf:RDF>`;
      const msItems = await fetchMinisterioSaudeRss(5, {
        fetchImpl: vi.fn(async () => new Response(msXml, { status: 200 })) as unknown as typeof fetch,
      });
      expect(msItems).toHaveLength(1);
      expect(msItems[0]?.title).toMatch(/PCDT e vacinação/i);

      const anvisaItems = await fetchAnvisaOpenDataChanges({
        fetchImpl: vi.fn(async () =>
          new Response(null, {
            status: 200,
            headers: {
              "last-modified": "Fri, 01 Jan 2027 14:46:48 GMT",
              etag: '"abc123"',
            },
          }),
        ) as unknown as typeof fetch,
      });
      expect(anvisaItems).toHaveLength(3);
      expect(anvisaItems.every((i) => i.pharmacologySignal === true)).toBe(true);

      const oaBrPayload = {
        results: [
          {
            title: "Hipersensibilidade dentinária: protocolos",
            publication_year: 2026,
            publication_date: "2026-11-01",
            primary_location: { source: { display_name: "Revista Fluminense de Odontologia" } },
          },
          {
            title: "Diretriz Brasileira de Insuficiência Cardíaca 2026",
            publication_year: 2026,
            publication_date: "2026-12-07",
            doi: "https://doi.org/10.36660/abc.20260830",
            primary_location: { source: { display_name: "Arquivos Brasileiros de Cardiologia" } },
          },
        ],
      };
      const brSocItems = await searchBrazilianMedicalSocieties("cardiologia", null, 5, {
        fetchImpl: vi.fn(
          async () => new Response(JSON.stringify(oaBrPayload), { status: 200 }),
        ) as unknown as typeof fetch,
      });
      expect(brSocItems).toHaveLength(1);
      expect(brSocItems[0]?.journalOrInstitution).toMatch(/Cardiologia/i);
    });
  });

  describe("4. Agendamento Seguro, Ator de Sistema Dedicado e Migration 0009", () => {
    it("mantém agendamento desabilitado por padrão e impede cruzamento entre ator humano e system_monitor", async () => {
      const outcome = await handleScheduledScientificMonitoring(
        { cron: "0 6 * * *", scheduledTime: Date.now() },
        {},
      );
      expect(outcome.skipped).toBe(true);
      expect(outcome.results).toHaveLength(0);

      const sysActor = createSystemMonitorActorContext();
      expect(() => assertValidActorContext(sysActor)).not.toThrow();

      // system_monitor NAO pode rodar em modo manual
      await expect(
        executeScientificMonitoringRun(sysActor, { triggerMode: "manual" }),
      ).rejects.toThrow(/modo 'scheduled'/i);

      // admin humano NAO pode rodar em modo scheduled
      const adminActor = createServerVerifiedActorContext({
        actorId: "admin-human-1",
        role: "admin",
      });
      await expect(
        executeScientificMonitoringRun(adminActor, { triggerMode: "scheduled" }),
      ).rejects.toThrow(/ator de sistema dedicado/i);
    });

    it("valida RLS de menor privilégio para system_monitor na migration 0009 (sem escrita em tabelas clínicas/snapshots)", () => {
      const sqlContent = fs
        .readFileSync(
          path.resolve(
            process.cwd(),
            "drizzle/migrations/0009_monitoring_precision_and_system_actor.sql",
          ),
          "utf8",
        )
        .replace(/--.*$/gm, "");

      expect(sqlContent).not.toMatch(/SECURITY\s+DEFINER/i);
      expect(sqlContent).toMatch(/scientific_monitoring_match_confidence_chk/i);
      expect(sqlContent).toMatch(/scientific_monitoring_evidence_tier_chk/i);
      expect(sqlContent).toMatch(/scientific_monitoring_national_stage_chk/i);
      expect(sqlContent).toMatch(/scientific_monitoring_runs_system_monitor/i);
      expect(sqlContent).toMatch(/trigger_mode = 'scheduled'/i);
      expect(sqlContent).toMatch(/triggered_by IS NULL/i);
      // Nunca concede INSERT/UPDATE/DELETE para system_monitor em diseases, clinical_claims ou content_versions
      expect(sqlContent).not.toMatch(
        /ON public\.(?:diseases|clinical_claims|content_versions|sources|profiles)\s+FOR\s+(?:ALL|INSERT|UPDATE|DELETE)[\s\S]*system_monitor/i,
      );
    });
  });

  describe("5. Interface Administrativa — Matriz de Cobertura e Visão Nacional", () => {
    it("alterna entre Fila de Alertas, Matriz das 29 Especialidades e Visão Nacional BR exibindo dados reais", () => {
      render(
        <MonitoringConsole
          events={[]}
          runs={[]}
          specialtyCoverageMatrix={[
            {
              specialtyId: "sp-cardio",
              slug: "cardiologia",
              name: "Cardiologia",
              nationalOrgCount: 4,
              internationalOrgCount: 7,
              activeSourcesCount: 4,
              chaptersCount: 1,
              chapterNames: ["Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)"],
              claimsCount: 3,
              clustersCount: 6,
              clusterLabels: ["Insuficiência cardíaca / ICFEr", "Síndrome coronariana aguda / DAC"],
              searchQueryConfigured: '("heart failure") AND guideline',
              brazilianJournals: ["Arquivos Brasileiros de Cardiologia"],
              eventsCount: 3,
              openAlertsCount: 2,
              lastSuccessfulRunAt: "2027-01-01T15:00:00.000Z",
              coverageStatus: "verified_active",
              gaps: [],
            },
          ]}
          filterOptions={{
            specialties: [{ id: "sp-cardio", name: "Cardiologia", slug: "cardiologia" }],
            organizations: [],
            chapters: [],
          }}
          canCloseAlerts={true}
        />,
      );

      fireEvent.click(
        screen.getByRole("tab", { name: /Matriz de cobertura/i }),
      );
      expect(
        screen.getByText(/Matriz de Cobertura Científica das 29 Especialidades/i),
      ).toBeInTheDocument();
      expect(screen.getByText("Cardiologia")).toBeInTheDocument();
      expect(screen.getByText("Ativa e testada")).toBeInTheDocument();

      fireEvent.click(
        screen.getByRole("tab", { name: /Visão nacional BR/i }),
      );
      expect(
        screen.getByText(/Inteligência Científica e Regulatória Brasileira/i),
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Limitações públicas documentadas/i),
      ).toBeInTheDocument();
    });
  });
});
