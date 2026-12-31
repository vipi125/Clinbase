import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AlgorithmViewer } from "@/components/evidence/AlgorithmViewer";
import { BrazilianApplicabilityBanner } from "@/components/evidence/BrazilianApplicabilityBanner";
import { EvidenceReferencePanel } from "@/components/evidence/EvidenceReferencePanel";
import { ChapterEvidenceSection } from "@/components/library/chapter/ChapterEvidenceSection";
import { CLINBASE_ADAPTATION_DISCLAIMER } from "@/services/evidence/constants";

describe("CLINBASE — Componentes de UI de Inteligência Científica, Citações, Aplicabilidade e Algoritmos", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("EvidenceReferencePanel exibe metadados, localização, última verificação documental, alerta de retratação e copia ABNT/Vancouver", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <EvidenceReferencePanel
        indexNumber={1}
        reference={{
          id: "src-1",
          title: "Diretriz de Teste Documental",
          institution: "Sociedade Brasileira de Cardiologia",
          author: "Comitê Científico",
          publicationYear: 2025,
          sourceType: "clinical_guideline",
          evidenceCategory: "evidence_based_guideline",
          versionLabel: "Atualização 2025",
          doi: "10.36660/abc.20250001",
          pmid: "39999999",
          pmcid: "PMC1234567",
          nctId: "NCT01234567",
          url: "https://abccardiol.org/diretriz-2025",
          accessedAt: "2026-12-20T12:00:00.000Z",
          verificationStatus: "retracted",
          lastVerifiedAt: "2026-12-30T12:00:00.000Z",
          retractionNote: "Nota de retratação registrada pelo periódico em 2026.",
          locationSummary: "Recomendação 3.1 · Seção: Terapia inicial · p. 14",
          locationPrecision: "exact",
          locatorInstructions: "Tabela 2 no final da seção 3.",
        }}
      />,
    );

    expect(screen.getByText("Diretriz de Teste Documental")).toBeInTheDocument();
    expect(screen.getByText("DOI: 10.36660/abc.20250001")).toBeInTheDocument();
    expect(screen.getByText("PMID: 39999999")).toBeInTheDocument();
    expect(screen.getByText("PMCID: PMC1234567")).toBeInTheDocument();
    expect(screen.getByText("NCT: NCT01234567")).toBeInTheDocument();
    expect(
      screen.getByText(/Última verificação documental: 30\/12\/2026/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Recomendação 3\.1 · Seção: Terapia inicial · p\. 14/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(/Retratada/i);

    // Expande painel de citacoes ABNT / Vancouver
    fireEvent.click(
      screen.getByRole("button", { name: /ABNT \/ Vancouver e detalhes/i }),
    );
    expect(screen.getByText(/Citação ABNT \(NBR 6023\)/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Citação Vancouver \(ICMJE\)/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copiar ABNT" }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining("Diretriz de Teste Documental"),
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Copiar Vancouver" }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining("PMID: 39999999."),
      );
    });
  });

  it("BrazilianApplicabilityBanner exibe aviso oficial da Seção 9 e diferencia ANVISA, incorporação SUS e disponibilidade", () => {
    render(
      <BrazilianApplicabilityBanner
        assessment={{
          id: "ba-1",
          alignmentStatus: "regulatory_pending_verification",
          internationalEvidenceNote: "Ensaio fase III duplo-cego.",
          internationalRecommendationNote: "Classe I em diretriz europeia.",
          brazilianSocietyNote: "Posicionamento nacional em elaboração.",
          msProtocolNote: "Não contemplado no PCDT vigente.",
          anvisaRegulatoryStatus: "Registrado na ANVISA para uso adulto.",
          susIncorporationStatus: "Não incorporado ao SUS até a última verificação.",
          susAvailabilityNote: "Disponível apenas no mercado privado.",
          divergenceSummary: "Terapia ainda não incorporada pela CONITEC.",
          lastVerifiedAt: "2026-12-30T00:00:00.000Z",
        }}
      />,
    );

    expect(
      screen.getByText(
        "RECOMENDAÇÃO INTERNACIONAL — APLICABILIDADE BRASILEIRA EM VERIFICAÇÃO",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/registro sanitário na ANVISA não equivale a incorporação no SUS/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Registrado na ANVISA para uso adulto/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Última verificação documental: 30\/12\/2026/i),
    ).toBeInTheDocument();
  });

  it("AlgorithmViewer exibe aviso obrigatório para adaptação editorial CLINBASE, zoom e respeita allowDownloadPrint", () => {
    render(
      <AlgorithmViewer
        algorithms={[
          {
            id: "alg-adapted",
            title: "Fluxograma de Estratificação de Risco",
            description: "Resumo visual adaptado da diretriz.",
            originType: "clinbase_editorial_adaptation",
            sourceTitle: "Diretriz Internacional 2025",
            sourceInstitution: "ESC",
            sourceUrl: "https://www.escardio.org/",
            sourceLocationNote: "Figura 4, p. 32",
            versionLabel: "2025",
            publishedDate: "2025-08-30",
            lastVerifiedAt: "2026-12-30T00:00:00.000Z",
            licenseNote: "Uso educacional sem reprodução literal da imagem original.",
            allowDownloadPrint: false,
            externalUrl: null,
            diagramDefinition: "Passo 1: Avaliação clínica\nPasso 2: Exame inicial",
          },
          {
            id: "alg-authorized",
            title: "Algoritmo Oficial MS (Imprimível)",
            description: "Reprodução autorizada pelo domínio público governamental.",
            originType: "authorized_original",
            sourceTitle: "PCDT Ministério da Saúde",
            sourceInstitution: "Ministério da Saúde",
            sourceUrl: "https://www.gov.br/saude",
            sourceLocationNote: "Anexo I",
            versionLabel: "2024",
            publishedDate: "2024-06-01",
            lastVerifiedAt: "2026-12-30T00:00:00.000Z",
            licenseNote: "Domínio público governamental (Brasil).",
            allowDownloadPrint: true,
            externalUrl: null,
            diagramDefinition: "Etapa A: Triagem\nEtapa B: Encaminhamento",
          },
        ]}
      />,
    );

    // Aviso obrigatorio para adaptacao editorial CLINBASE
    expect(screen.getByText(CLINBASE_ADAPTATION_DISCLAIMER)).toBeInTheDocument();

    // Abre o algoritmo adaptado (allowDownloadPrint = false): nao deve exibir botao Imprimir
    const openButtons = screen.getAllByRole("button", {
      name: /Ampliar algoritmo/i,
    });
    fireEvent.click(openButtons[0]!);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Imprimir/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Download e impressão desabilitados conforme restrição de licença/i),
    ).toBeInTheDocument();

    // Testa zoom
    fireEvent.click(screen.getByRole("button", { name: "Ampliar zoom" }));
    expect(screen.getByText("125%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reduzir zoom" }));
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Fecha modal e abre o algoritmo imprimivel (allowDownloadPrint = true)
    fireEvent.click(
      screen.getByRole("button", { name: "Fechar visualizador de algoritmo" }),
    );
    fireEvent.click(openButtons[1]!);
    expect(
      screen.getByRole("button", { name: /Imprimir/i }),
    ).toBeInTheDocument();
  });

  it("ChapterEvidenceSection integra aplicabilidade brasileira, afirmações rastreáveis, algoritmos e referências", () => {
    render(
      <ChapterEvidenceSection
        referencesLoadFailed={false}
        references={[
          {
            id: "ref-1",
            title: "Diretriz Oficial Integrada",
            institution: "SBC",
            author: null,
            publicationYear: 2025,
            sourceType: "clinical_guideline",
            versionLabel: null,
            citationDetail: "Seção 2",
            doi: null,
            url: "https://www.portal.cardiol.br/",
            accessedAt: "2026-12-30T00:00:00.000Z",
          },
        ]}
        claims={[
          {
            id: "cl-1",
            sectionId: null,
            statementText: "Afirmação clínica rastreável por passagem.",
            recommendationSummary: "Aplicável em adultos sintomáticos.",
            originalScaleLabel: "Classe I / Nível A",
            evidenceQualityLabel: "Alta",
            strengthLabel: "Forte",
            sortOrder: 1,
            links: [
              {
                linkId: "lk-1",
                sourceId: "ref-1",
                sourceTitle: "Diretriz Oficial Integrada",
                sourceInstitution: "SBC",
                sourceUrl: "https://www.portal.cardiol.br/",
                doi: null,
                pmid: null,
                verificationStatus: "verified",
                lastVerifiedAt: "2026-12-30T00:00:00.000Z",
                abntCitation: null,
                vancouverCitation: null,
                precision: "exact",
                locationSummary: "Recomendação 1.1 · p. 9",
                deepLinkUrl: null,
                locatorInstructions: null,
                excerptNote: "Trecho de recomendação principal.",
              },
            ],
          },
        ]}
        brazilianApplicability={[
          {
            id: "ba-1",
            alignmentStatus: "aligned",
            internationalEvidenceNote: null,
            internationalRecommendationNote: null,
            brazilianSocietyNote: "Compatível com diretriz brasileira vigente.",
            msProtocolNote: null,
            anvisaRegulatoryStatus: null,
            susIncorporationStatus: null,
            susAvailabilityNote: null,
            divergenceSummary: null,
            lastVerifiedAt: "2026-12-30T00:00:00.000Z",
          },
        ]}
        algorithms={[
          {
            id: "alg-1",
            title: "Fluxograma Terapêutico",
            description: null,
            originType: "didactic_flowchart",
            sourceTitle: "Diretriz Oficial Integrada",
            sourceInstitution: "SBC",
            sourceUrl: null,
            sourceLocationNote: "p. 11",
            versionLabel: "2025",
            publishedDate: null,
            lastVerifiedAt: null,
            licenseNote: null,
            allowDownloadPrint: false,
            externalUrl: null,
            diagramDefinition: "Passo 1: Diagnóstico",
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("heading", { name: "Aplicabilidade brasileira" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Afirmações clínicas e localização exata nas fontes",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Recomendação 1\.1 · p\. 9/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Algoritmos e fluxogramas" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "Referências da versão publicada",
      }),
    ).toBeInTheDocument();
  });
});
