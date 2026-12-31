import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatAbntCitation,
  formatSourceLocationSummary,
  formatVancouverCitation,
} from "@/services/evidence/citation-formatter";
import {
  ALGORITHM_ORIGIN_TYPES,
  BRAZILIAN_ALIGNMENT_LABELS,
  BRAZILIAN_ALIGNMENT_STATUSES,
  BRAZILIAN_APPLICABILITY_WARNINGS,
  CLINBASE_ADAPTATION_DISCLAIMER,
  EVIDENCE_CATEGORIES,
  MONITORING_EVENT_STATUSES,
  MONITORING_IMPACT_LEVELS,
  SOURCE_VERIFICATION_STATUSES,
} from "@/services/evidence/constants";
import { verifyExternalDocumentUrl } from "@/services/evidence/discovery-service";
import {
  createClaimSourceLinkSchema,
  createClinicalClaimSchema,
  createGuidelineAlgorithmSchema,
  createMonitoringEventSchema,
  createRenameEntrySchema,
  upsertBrazilianApplicabilitySchema,
} from "@/services/evidence/schemas";
import { parseDiseasePublishedSnapshot } from "@/services/library/snapshot";

describe("CLINBASE — Inteligência Científica, Citações, SSRF, Aplicabilidade Brasileira e Snapshot", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Formatação ABNT (NBR 6023) e Vancouver (ICMJE)", () => {
    it("formata ABNT corretamente com autor institucional, DOI, URL e data de acesso em PT-BR", () => {
      const citation = formatAbntCitation({
        title: "Protocolo Clínico e Diretrizes Terapêuticas da Insuficiência Cardíaca",
        institution: "Ministério da Saúde",
        publicationYear: 2024,
        versionLabel: "Portaria Conjunta SAES/SECTICS nº 12",
        doi: "10.1000/ms-pcdt-2024",
        url: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        accessedAt: "2026-05-15T12:00:00.000Z",
      });

      expect(citation).toContain("MINISTÉRIO DA SAÚDE.");
      expect(citation).toContain(
        "Protocolo Clínico e Diretrizes Terapêuticas da Insuficiência Cardíaca.",
      );
      expect(citation).toContain("Portaria Conjunta SAES/SECTICS nº 12");
      expect(citation).toContain("2024.");
      expect(citation).toContain("DOI: 10.1000/ms-pcdt-2024.");
      expect(citation).toContain("Disponível em: <https://www.gov.br/conitec");
      expect(citation).toContain("Acesso em: 15 maio 2026.");
    });

    it("aplica et al. na ABNT acima de 3 autores e no Vancouver acima de 6 autores", () => {
      const abnt = formatAbntCitation({
        title: "Ensaio Multicêntrico de Terapia Intensiva",
        institution: "NEJM",
        authors: "Maria Silva; João Souza; Ana Costa; Pedro Oliveira",
        journalOrPublisher: "N Engl J Med",
        volume: "390",
        issue: "4",
        pages: "312-324",
        publicationYear: 2024,
      });
      expect(abnt).toMatch(/^SILVA, Maria et al\./);
      expect(abnt).toContain("v. 390, n. 4, p. 312-324, 2024.");

      const vancouver = formatVancouverCitation({
        title: "Ensaio Multicêntrico de Terapia Intensiva",
        institution: "NEJM",
        authors:
          "Maria Silva; João Souza; Ana Costa; Pedro Oliveira; Carla Lima; Bruno Dias; Lucas Rocha",
        journalOrPublisher: "N Engl J Med",
        volume: "390",
        issue: "4",
        pages: "312-324",
        publicationYear: 2024,
        doi: "10.1056/NEJMoa000000",
        pmid: "38123456",
        url: "https://www.nejm.org/doi/full/10.1056/NEJMoa000000",
        accessedAt: "2026-02-08T00:00:00.000Z",
      });
      expect(vancouver).toContain(
        "Silva M, Souza J, Costa A, Oliveira P, Lima C, Dias B, et al.",
      );
      expect(vancouver).toContain("N Engl J Med. 2024;390(4):312-324.");
      expect(vancouver).toContain("doi:10.1056/NEJMoa000000.");
      expect(vancouver).toContain("PMID: 38123456.");
      expect(vancouver).toContain("[cited 2026 Feb 8].");
    });

    it("não inventa campos ausentes na citação quando DOI, URL ou páginas não foram informados", () => {
      const abnt = formatAbntCitation({
        title: "Consenso de Conduta Perioperatória",
        institution: "SBA",
        publicationYear: 2025,
      });
      expect(abnt).not.toContain("DOI:");
      expect(abnt).not.toContain("Disponível em:");
      expect(abnt).not.toContain("v. ");
      expect(abnt).not.toContain("p. ");
    });
  });

  describe("Rastreabilidade e localização exata na fonte", () => {
    it("formata localização completa combinando recomendação, seção, páginas documento/PDF, tabela e linhas", () => {
      const summary = formatSourceLocationSummary({
        precision: "exact",
        recommendationNumber: "4.2",
        sectionLabel: "Tratamento farmacológico inicial",
        subsectionLabel: "Pacientes com doença renal crônica",
        paragraphLabel: "§ 3",
        documentPage: "18",
        viewerPage: "22",
        tableLabel: "3",
        figureLabel: "2",
        supplementLabel: "Apêndice B",
        lineReference: "14-21",
      });

      expect(summary).toContain("Recomendação 4.2");
      expect(summary).toContain("Seção: Tratamento farmacológico inicial");
      expect(summary).toContain("Subseção: Pacientes com doença renal crônica");
      expect(summary).toContain("Parágrafo: § 3");
      expect(summary).toContain("p. 18 (PDF p. 22)");
      expect(summary).toContain("Tabela 3");
      expect(summary).toContain("Figura 2");
      expect(summary).toContain("Suplemento: Apêndice B");
      expect(summary).toContain("Linhas: 14-21");
    });

    it("declara honestamente quando a localização ainda não foi verificada sem inventar página", () => {
      const unverified = formatSourceLocationSummary({
        precision: "unverified",
      });
      expect(unverified).toMatch(/não verificada/i);

      const partialWithInstructions = formatSourceLocationSummary({
        precision: "partial",
        locatorInstructions:
          "Consultar capítulo de manejo ambulatorial no documento oficial.",
      });
      expect(partialWithInstructions).toBe(
        "Consultar capítulo de manejo ambulatorial no documento oficial.",
      );
    });
  });

  describe("Proteção SSRF e verificação HTTP documental", () => {
    it("bloqueia URLs locais, privadas, loopback, metadata cloud e esquemas não HTTP(S)", async () => {
      const blockedUrls = [
        "http://localhost:3000/api/admin",
        "http://127.0.0.1/secret",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/internal",
        "http://192.168.1.1/router",
        "http://172.16.0.10/private",
        "javascript:alert(1)",
        "file:///etc/passwd",
        "not-a-valid-url",
      ];

      const fetchSpy = vi.spyOn(globalThis, "fetch");

      for (const url of blockedUrls) {
        const res = await verifyExternalDocumentUrl(url);
        expect(res.status).toBe("verification_failed");
        expect(res.httpStatusCode).toBeNull();
      }

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("classifica corretamente HTTP 200 (verified), 403/429 (in_review) e 404 (verification_failed)", async () => {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response(null, { status: 200 }))
        .mockResolvedValueOnce(new Response(null, { status: 403 }))
        .mockResolvedValueOnce(new Response(null, { status: 404 }));

      const okRes = await verifyExternalDocumentUrl("https://pubmed.ncbi.nlm.nih.gov/");
      expect(okRes.status).toBe("verified");
      expect(okRes.httpStatusCode).toBe(200);

      const wafRes = await verifyExternalDocumentUrl("https://www.nejm.org/");
      expect(wafRes.status).toBe("in_review");
      expect(wafRes.httpStatusCode).toBe(403);

      const brokenRes = await verifyExternalDocumentUrl("https://example.org/broken-doc");
      expect(brokenRes.status).toBe("verification_failed");
      expect(brokenRes.httpStatusCode).toBe(404);

      expect(fetchMock).toHaveBeenCalled();
    });
  });

  describe("Governança científica, Aplicabilidade Brasileira e Schemas Zod (.strict)", () => {
    it("define todos os 8 estados de aplicabilidade brasileira com avisos oficiais sem confundir ANVISA e SUS", () => {
      expect(BRAZILIAN_ALIGNMENT_STATUSES).toHaveLength(8);
      for (const status of BRAZILIAN_ALIGNMENT_STATUSES) {
        expect(BRAZILIAN_ALIGNMENT_LABELS[status]).toBeTruthy();
        expect(BRAZILIAN_APPLICABILITY_WARNINGS[status].headline).toBeTruthy();
        expect(BRAZILIAN_APPLICABILITY_WARNINGS[status].detail).toBeTruthy();
      }
      expect(
        BRAZILIAN_APPLICABILITY_WARNINGS.regulatory_pending_verification.headline,
      ).toBe(
        "RECOMENDAÇÃO INTERNACIONAL — APLICABILIDADE BRASILEIRA EM VERIFICAÇÃO",
      );
      expect(
        BRAZILIAN_APPLICABILITY_WARNINGS.sus_incorporation_unidentified.detail,
      ).toMatch(/Registro na ANVISA não equivale a incorporação no SUS/i);
      expect(CLINBASE_ADAPTATION_DISCLAIMER).toBe(
        "Adaptação editorial CLINBASE — não é reprodução oficial do documento original.",
      );
      expect(EVIDENCE_CATEGORIES).toHaveLength(15);
      expect(SOURCE_VERIFICATION_STATUSES).toHaveLength(8);
      expect(ALGORITHM_ORIGIN_TYPES).toHaveLength(4);
      expect(MONITORING_IMPACT_LEVELS).toHaveLength(5);
      expect(MONITORING_EVENT_STATUSES).toHaveLength(6);
    });

    it("rejeita campos extras (mass assignment) nos schemas de evidência, RENAME, algoritmo e monitoramento", () => {
      const claimRes = createClinicalClaimSchema.safeParse({
        diseaseId: "550e8400-e29b-41d4-a716-446655440000",
        statementText: "Afirmação clínica estruturada para revisão.",
        injectedRole: "admin",
      });
      expect(claimRes.success).toBe(false);

      const linkRes = createClaimSourceLinkSchema.safeParse({
        claimId: "550e8400-e29b-41d4-a716-446655440000",
        sourceId: "550e8400-e29b-41d4-a716-446655440001",
        precision: "exact",
        documentPage: "12",
        bypassRls: true,
      });
      expect(linkRes.success).toBe(false);

      const appRes = upsertBrazilianApplicabilitySchema.safeParse({
        diseaseId: "550e8400-e29b-41d4-a716-446655440000",
        alignmentStatus: "divergent",
        divergenceSummary: "Diferença de ponto de corte terapêutico.",
      });
      expect(appRes.success).toBe(true);

      const renameRes = createRenameEntrySchema.safeParse({
        activeIngredient: "Losartana potássica",
        presentation: "Comprimido 50 mg",
        pharmaceuticalForm: "Comprimido",
        financingComponent: "cbaf_atencao_basica",
        renameVersion: "RENAME 2024",
      });
      expect(renameRes.success).toBe(true);

      const algRes = createGuidelineAlgorithmSchema.safeParse({
        specialtyId: "550e8400-e29b-41d4-a716-446655440000",
        sourceId: "550e8400-e29b-41d4-a716-446655440001",
        title: "Fluxograma diagnóstico inicial",
        originType: "clinbase_editorial_adaptation",
        allowDownloadPrint: false,
      });
      expect(algRes.success).toBe(true);

      const monRes = createMonitoringEventSchema.safeParse({
        eventType: "retraction",
        impactLevel: "critical",
        title: "Retratação detectada via Crossref",
        summary: "Documento sinalizado com retratação editorial.",
      });
      expect(monRes.success).toBe(true);
    });
  });

  describe("Congelamento e retrocompatibilidade do published_snapshot", () => {
    it("mantém retrocompatibilidade com snapshots v1 antigos e congela claims, aplicabilidade e algoritmos sanitizando URLs inseguras", () => {
      const legacySnapshot = parseDiseasePublishedSnapshot(
        {
          schemaVersion: 1,
          entityType: "disease",
          entityId: "dis-1",
          capturedAt: "2026-12-30T10:00:00.000Z",
          data: {
            name: "Capítulo v1",
            summary: "Resumo validado.",
            sections: [],
          },
        },
        "dis-1",
      );
      expect(legacySnapshot).not.toBeNull();
      expect(legacySnapshot?.claims).toEqual([]);
      expect(legacySnapshot?.brazilianApplicability).toEqual([]);
      expect(legacySnapshot?.algorithms).toEqual([]);

      const enrichedSnapshot = parseDiseasePublishedSnapshot(
        {
          schemaVersion: 1,
          entityType: "disease",
          entityId: "dis-2",
          capturedAt: "2026-12-31T10:00:00.000Z",
          data: {
            name: "Capítulo Enriquecido",
            summary: "Resumo validado com evidências congeladas.",
            sections: [],
            claims: [
              {
                id: "cl-1",
                statementText: "Recomendação fundamentada em diretriz.",
                originalScaleLabel: "Classe I / Nível A",
                evidenceQualityLabel: "Alta (GRADE)",
                strengthLabel: "Forte",
                sortOrder: 1,
                links: [
                  {
                    linkId: "lk-1",
                    sourceId: "src-1",
                    sourceTitle: "Diretriz Oficial",
                    sourceInstitution: "Sociedade Médica",
                    sourceUrl: "https://diretriz.org/doc",
                    deepLinkUrl: "javascript:alert(1)",
                    precision: "exact",
                    locationSummary: "Recomendação 2.1 · p. 14",
                    verificationStatus: "verified",
                    lastVerifiedAt: "2026-12-30T00:00:00.000Z",
                  },
                ],
              },
            ],
            brazilianApplicability: [
              {
                id: "ba-1",
                alignmentStatus: "regulatory_pending_verification",
                internationalRecommendationNote: "Consta em diretriz internacional.",
                anvisaRegulatoryStatus: "Registro ativo para indicação adulta.",
                susIncorporationStatus: "Não incorporado na RENAME vigente.",
              },
            ],
            algorithms: [
              {
                id: "alg-1",
                title: "Algoritmo de estratificação",
                originType: "clinbase_editorial_adaptation",
                sourceTitle: "Diretriz Oficial",
                sourceInstitution: "Sociedade Médica",
                allowDownloadPrint: false,
                externalUrl: "javascript:void(0)",
                diagramDefinition: "Passo 1: Avaliação inicial\nPasso 2: Conduta",
              },
            ],
          },
          resolvedReferences: { sourceIds: ["src-1"] },
        },
        "dis-2",
      );

      expect(enrichedSnapshot).not.toBeNull();
      expect(enrichedSnapshot?.claims).toHaveLength(1);
      expect(enrichedSnapshot?.claims[0]?.links[0]?.deepLinkUrl).toBeNull();
      expect(enrichedSnapshot?.claims[0]?.links[0]?.sourceUrl).toBe(
        "https://diretriz.org/doc",
      );
      expect(enrichedSnapshot?.brazilianApplicability).toHaveLength(1);
      expect(enrichedSnapshot?.algorithms).toHaveLength(1);
      expect(enrichedSnapshot?.algorithms[0]?.externalUrl).toBeNull();
      expect(enrichedSnapshot?.algorithms[0]?.allowDownloadPrint).toBe(false);
    });
  });
});
