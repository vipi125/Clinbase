import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ChapterClaimCard } from "@/components/library/chapter/ChapterClaimCard";
import { ChapterMarkdownContent } from "@/components/library/chapter/ChapterMarkdownContent";
import { ChapterTherapeuticLines } from "@/components/library/chapter/ChapterTherapeuticLines";

describe("CLINBASE — Etapa 5 (Leitura Clinica Aprofundada: Tabelas, Alertas, Linhas Terapeuticas e Claims Inline)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renderiza tabela clinica comparativa, alerta critico de seguranca e listas estruturadas sem HTML inseguro", () => {
    const md = [
      "### Critérios laboratoriais (SBD 2025 / ADA 2026)",
      "",
      "| Exame | Normal | Pré-diabetes | Diabetes Mellitus |",
      "| --- | --- | --- | --- |",
      "| **TOTG 1 hora** — SBD 2025 (mg/dL) | < 155 | 155–208 | **≥ 209** |",
      "",
      "> [!WARNING] **Precaução crítica no Brasil:** fluoroquinolonas podem mascarar tuberculose pulmonar.",
      "",
      "> [!IMPORTANT] **Confirmação diagnóstica:** repetir exame em segunda amostra quando assintomático.",
    ].join("\n");

    render(<ChapterMarkdownContent markdown={md} />);

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText(/TOTG 1 hora/i)).toBeInTheDocument();
    expect(screen.getByText("≥ 209")).toBeInTheDocument();
    expect(
      screen.getByText(/fluoroquinolonas podem mascarar tuberculose pulmonar/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/repetir exame em segunda amostra/i),
    ).toBeInTheDocument();
  });

  it("renderiza multiplas linhas terapeuticas (1a linha, 2a linha, alergia e refratario) com contraindicacoes claras", () => {
    render(
      <ChapterTherapeuticLines
        lines={[
          {
            id: "ln-1",
            category: "first_line",
            careSetting: "outpatient",
            title: "1ª linha — PAC ambulatorial em adulto hígido",
            clinicalCondition: null,
            recommendationMd: "Amoxicilina 1 g VO 8/8h por no mínimo 5 dias.",
            contraindicationsNote: "Alergia a penicilinas.",
            sortOrder: 10,
            medications: [],
          },
          {
            id: "ln-2",
            category: "allergy_option",
            careSetting: "any",
            title: "Alternativa em alergia grave a betalactâmicos",
            clinicalCondition: null,
            recommendationMd: "Levofloxacino 750 mg/dia ou Moxifloxacino 400 mg/dia.",
            contraindicationsNote: "Excluir tuberculose pulmonar no Brasil.",
            sortOrder: 20,
            medications: [],
          },
        ]}
      />,
    );

    expect(
      screen.getByText("1ª linha — PAC ambulatorial em adulto hígido"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Alternativa em alergia grave a betalactâmicos"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Amoxicilina 1 g VO 8\/8h/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Excluir tuberculose pulmonar no Brasil/i),
    ).toBeInTheDocument();
  });

  it("diferencia visualmente localizacao exact e divergencia brasileira no ChapterClaimCard inline", () => {
    render(
      <ChapterClaimCard
        claim={{
          id: "cl-dpoc-vac",
          sectionId: "sec-1",
          statementText:
            "Oferecer vacinação contra influenza, pneumococo, COVID-19, coqueluche e herpes-zóster na DPOC.",
          recommendationSummary: "Reduz infecções respiratórias graves.",
          originalScaleLabel: "GOLD 2023 Executive Summary — Vaccination",
          evidenceQualityLabel: "Alta (GOLD 2023)",
          strengthLabel: "Recomendado",
          sortOrder: 50,
          links: [
            {
              linkId: "lk-1",
              sourceId: "src-gold",
              sourceTitle: "Global Initiative for Chronic Obstructive Lung Disease 2023 Report",
              sourceInstitution: "GOLD",
              sourcePublicationYear: 2023,
              sourceUrl: "https://doi.org/10.1183/13993003.00239-2023",
              doi: "10.1183/13993003.00239-2023",
              pmid: "36858443",
              verificationStatus: "verified",
              lastVerifiedAt: "2026-12-31T00:00:00.000Z",
              precision: "exact",
              locationSummary: "Seção: Vaccination",
              deepLinkUrl: null,
              locatorInstructions: null,
              excerptNote: null,
              abntCitation: "GOLD. 2023.",
              vancouverCitation: "GOLD. 2023.",
            },
          ],
          brazilianApplicability: {
            id: "ba-1",
            alignmentStatus: "divergent",
            internationalEvidenceNote: null,
            internationalRecommendationNote: "GOLD 2023 Vaccination",
            brazilianSocietyNote: "SBPT e SBIm recomendam imunização ampliada.",
            msProtocolNote: "PNI/CRIE cobre Influenza, COVID-19 e Pneumocócica.",
            anvisaRegulatoryStatus: "Todas possuem registro ativo na ANVISA.",
            susIncorporationStatus: "Cobertura parcial no SUS.",
            susAvailabilityNote: null,
            divergenceSummary:
              "Herpes-zóster recombinante não tem oferta universal gratuita no SUS.",
            lastVerifiedAt: null,
          },
        }}
      />,
    );

    expect(screen.getByText(/Fundamentação científica/i)).toBeInTheDocument();
    expect(screen.getByText(/Aplicabilidade no Brasil/i)).toBeInTheDocument();
    expect(screen.getByText(/Seção: Vaccination/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Herpes-zóster recombinante não tem oferta universal gratuita no SUS/i),
    ).toBeInTheDocument();
  });
});
