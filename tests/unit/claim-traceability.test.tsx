import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { ChapterClaimCard } from "@/components/library/chapter/ChapterClaimCard";
import { ChapterEvidenceSection } from "@/components/library/chapter/ChapterEvidenceSection";
import {
  parseDiseasePublishedSnapshot,
  type ChapterClaimEvidenceItem,
} from "@/services/library/snapshot";

describe("CLINBASE — Etapa 2: Rastreabilidade Científica por Afirmação Clínica Inline", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("congela aplicabilidade brasileira por claim, versão da diretriz, documento nacional e alerta posterior no published_snapshot", () => {
    const parsed = parseDiseasePublishedSnapshot(
      {
        schemaVersion: 1,
        entityType: "disease",
        entityId: "dis-100",
        capturedAt: "2026-12-31T20:00:00.000Z",
        data: {
          name: "Capítulo Clínico de Teste",
          summary: "Resumo técnico para teste de snapshot.",
          sections: [
            {
              id: "sec-tratamento",
              sectionType: "pharmacological_treatment",
              title: "Tratamento farmacológico",
              contentMd: "Texto introdutório da seção.",
              sortOrder: 1,
            },
          ],
          claims: [
            {
              id: "claim-1",
              sectionId: "sec-tratamento",
              statementText:
                "Recomendação terapêutica fundamentada em diretriz internacional.",
              originalScaleLabel: "Classe I / Nível A",
              evidenceQualityLabel: "GRADE Alta",
              strengthLabel: "Forte",
              sortOrder: 1,
              links: [
                {
                  linkId: "lk-1",
                  sourceId: "src-intl",
                  sourceTitle: "ESC Guidelines 2025",
                  sourceInstitution: "European Society of Cardiology",
                  sourceVersionLabel: "Atualização 2025",
                  sourcePublicationYear: 2025,
                  sourceUrl: "https://www.escardio.org/guidelines",
                  doi: "10.1093/eurheartj/ehaf000",
                  verificationStatus: "verified",
                  lastVerifiedAt: "2026-12-30T00:00:00.000Z",
                  hasPosteriorUpdateAlert: true,
                  precision: "exact",
                  locationSummary: "Recomendação 4.1 · Seção 5 · p. 22",
                },
              ],
              brazilianApplicability: {
                id: "app-claim-1",
                claimId: "claim-1",
                alignmentStatus: "under_national_evaluation",
                brazilianSocietyNote: "Compatível com posicionamento SBC.",
                msProtocolNote: "Em atualização no PCDT.",
                anvisaRegulatoryStatus: "Registrado na ANVISA.",
                susIncorporationStatus: "Em avaliação pela CONITEC.",
                divergenceSummary: "Indicação ainda restrita no SUS.",
                nationalSourceTitle: "Diretriz Brasileira de Referência",
                nationalSourceInstitution: "SBC",
                nationalSourceVersion: "2024",
                nationalSourceUrl: "https://abccardiol.org/",
                lastVerifiedAt: "2026-12-30T00:00:00.000Z",
              },
            },
          ],
        },
        resolvedReferences: { sourceIds: ["src-intl"] },
      },
      "dis-100",
    );

    expect(parsed).not.toBeNull();
    expect(parsed?.claims).toHaveLength(1);
    const claim = parsed!.claims[0]!;
    expect(claim.sectionId).toBe("sec-tratamento");
    expect(claim.links[0]?.sourceVersionLabel).toBe("Atualização 2025");
    expect(claim.links[0]?.hasPosteriorUpdateAlert).toBe(true);
    expect(claim.brazilianApplicability?.alignmentStatus).toBe(
      "under_national_evaluation",
    );
    expect(claim.brazilianApplicability?.nationalSourceTitle).toBe(
      "Diretriz Brasileira de Referência",
    );
    expect(claim.brazilianApplicability?.nationalSourceUrl).toBe(
      "https://abccardiol.org/",
    );
  });

  it("ChapterClaimCard exibe Fundamentação científica + Aplicabilidade no Brasil, cópia ABNT/Vancouver e alerta de atualização posterior", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const sampleClaim: ChapterClaimEvidenceItem = {
      id: "claim-1",
      sectionId: "sec-1",
      statementText:
        "Iniciar terapia de primeira linha conforme estratificação clínica.",
      recommendationSummary: "Aplicável em adultos sem contraindicações.",
      originalScaleLabel: "Classe I / Nível A",
      evidenceQualityLabel: "GRADE Alta",
      strengthLabel: "Forte",
      sortOrder: 1,
      links: [
        {
          linkId: "lk-1",
          sourceId: "src-1",
          sourceTitle: "Diretriz Internacional de Referência",
          sourceInstitution: "ESC",
          sourceVersionLabel: "Ed. 2025",
          sourcePublicationYear: 2025,
          sourceUrl: "https://www.escardio.org/doc",
          doi: "10.1093/eurheartj/test",
          pmid: "39000001",
          verificationStatus: "verified",
          lastVerifiedAt: "2026-12-30T00:00:00.000Z",
          retractionNote: null,
          hasPosteriorUpdateAlert: true,
          abntCitation: "ESC. Diretriz Internacional de Referência. 2025.",
          vancouverCitation: "ESC. Diretriz Internacional de Referência. 2025.",
          precision: "exact",
          locationSummary: "Recomendação 2.3 · Seção: Terapia · p. 19",
          deepLinkUrl: "https://www.escardio.org/doc#sec2",
          locatorInstructions: "Tabela 4 no bloco de tratamento.",
          excerptNote: null,
        },
      ],
      brazilianApplicability: {
        id: "app-1",
        claimId: "claim-1",
        alignmentStatus: "under_national_evaluation",
        internationalEvidenceNote: null,
        internationalRecommendationNote: null,
        brazilianSocietyNote: "Acolhida em posicionamento nacional.",
        msProtocolNote: "PCDT em consulta pública.",
        anvisaRegulatoryStatus: "Registro ativo na ANVISA.",
        susIncorporationStatus: "Aguardando deliberação CONITEC.",
        susAvailabilityNote: "Disponível na rede privada.",
        divergenceSummary: "Ainda sem dispensação no CEAF.",
        nationalSourceTitle: "Diretriz Nacional SBC",
        nationalSourceInstitution: "SBC",
        nationalSourceVersion: "2024",
        nationalSourceUrl: "https://abccardiol.org/",
        lastVerifiedAt: "2026-12-30T00:00:00.000Z",
      },
    };

    render(<ChapterClaimCard claim={sampleClaim} indexNumber={1} />);

    // Bloco Fundamentacao cientifica
    expect(screen.getByText(/Fundamentação científica/i)).toBeInTheDocument();
    expect(screen.getByText("Verificada")).toBeInTheDocument();
    expect(
      screen.getByText("Diretriz Internacional de Referência"),
    ).toBeInTheDocument();
    expect(screen.getByText(/ESC · Ed\. 2025 · 2025/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Recomendação 2\.3 · Seção: Terapia · p\. 19/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Última verificação documental: 30\/12\/2026/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /alerta posterior de atualização/i,
    );

    // Bloco Aplicabilidade no Brasil
    expect(screen.getByText(/Aplicabilidade no Brasil/i)).toBeInTheDocument();
    expect(screen.getByText("Em avaliação nacional")).toBeInTheDocument();
    expect(screen.getByText(/Diretriz Nacional SBC/i)).toBeInTheDocument();
    expect(screen.getByText("Registro ativo na ANVISA.")).toBeInTheDocument();
    expect(
      screen.getByText(/Aguardando deliberação CONITEC/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Ainda sem dispensação no CEAF."),
    ).toBeInTheDocument();

    // Copiar ABNT e Vancouver
    fireEvent.click(screen.getByRole("button", { name: "Copiar ABNT" }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        "ESC. Diretriz Internacional de Referência. 2025.",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Copiar Vancouver" }));
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        "ESC. Diretriz Internacional de Referência. 2025.",
      );
    });
  });

  it("ChapterEvidenceSection não duplica afirmações que já foram renderizadas inline em suas seções", () => {
    const inlineClaim: ChapterClaimEvidenceItem = {
      id: "cl-inline",
      sectionId: "sec-1",
      statementText: "Afirmação exibida inline na seção 1.",
      recommendationSummary: null,
      originalScaleLabel: null,
      evidenceQualityLabel: null,
      strengthLabel: null,
      sortOrder: 1,
      links: [],
      brazilianApplicability: null,
    };

    const generalClaim: ChapterClaimEvidenceItem = {
      id: "cl-general",
      sectionId: null,
      statementText: "Afirmação geral do capítulo.",
      recommendationSummary: null,
      originalScaleLabel: null,
      evidenceQualityLabel: null,
      strengthLabel: null,
      sortOrder: 2,
      links: [],
      brazilianApplicability: null,
    };

    render(
      <ChapterEvidenceSection
        references={[]}
        claims={[inlineClaim, generalClaim]}
        brazilianApplicability={[]}
        algorithms={[]}
        referencesLoadFailed={false}
        inlineSectionClaimsRendered
      />,
    );

    expect(
      screen.queryByText("Afirmação exibida inline na seção 1."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Afirmação geral do capítulo."),
    ).toBeInTheDocument();
  });
});
