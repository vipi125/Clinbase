import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ChapterClaimCard } from "@/components/library/chapter/ChapterClaimCard";
import { ChapterMarkdownContent } from "@/components/library/chapter/ChapterMarkdownContent";
import {
  createClaimSourceLinkSchema,
  isGenericPortalIndexUrl,
} from "@/services/evidence";

const UUID_CLAIM = "11111111-1111-4111-8111-111111111111";
const UUID_SRC_GOLD2026 = "22222222-2222-4222-8222-222222222222";
const UUID_SRC_ATS2025 = "33333333-3333-4333-8333-333333333333";

describe("CLINBASE — Etapa 5.1 (Atualização Direcionada DPOC GOLD 2026 / PCDT 2025 e PAC ATS 2025 vs. IDSA 2026)", () => {
  afterEach(() => {
    cleanup();
  });

  it("aceita URL específica do PDF oficial do PCDT DPOC 2025 e continua rejeitando link genérico do índice CONITEC", () => {
    expect(
      isGenericPortalIndexUrl(
        "https://www.gov.br/saude/pt-br/assuntos/pcdt/d/doenca-pulmonar-obstrutiva-cronica",
      ),
    ).toBe(false);

    expect(
      isGenericPortalIndexUrl(
        "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
      ),
    ).toBe(true);
  });

  it("valida localização 'exact' com página/figura para GOLD 2026 e permite 'partial' documentado para ATS 2025 com paywall", () => {
    const goldExact = createClaimSourceLinkSchema.safeParse({
      claimId: UUID_CLAIM,
      sourceId: UUID_SRC_GOLD2026,
      precision: "exact",
      documentPage: "43, 64–65",
      sectionLabel: "Chapter 2 (ABE Assessment) e Chapter 3",
      figureLabel: "Figure 2.13 e Figure 3.8",
    });
    expect(goldExact.success).toBe(true);

    const atsPartial = createClaimSourceLinkSchema.safeParse({
      claimId: UUID_CLAIM,
      sourceId: UUID_SRC_ATS2025,
      precision: "partial",
      sectionLabel: "Question 2: Respiratory Virus Positive",
      locatorInstructions:
        "Texto integral sob paywall no AJRCCM (PMID 40679934); conferir tabela GRADE completa na revisão clínica humana.",
    });
    expect(atsPartial.success).toBe(true);
  });

  it("exibe claramente a divergência entre GOLD 2026 (Grupo E >= 1 exacerbação) e PCDT DPOC 2025 no ChapterClaimCard", () => {
    render(
      <ChapterClaimCard
        claim={{
          id: "cl-dpoc-abe-2026",
          sectionId: "sec-dpoc-pharm",
          statementText:
            "Classificar no Grupo E pacientes com >= 1 exacerbação moderada ou grave no último ano (GOLD 2026) e iniciar LABA + LAMA nos Grupos B e E.",
          recommendationSummary:
            "GOLD 2026 reduziu o limiar do Grupo E visando estado de baixa atividade da doença.",
          originalScaleLabel: "GOLD 2026 Report — Figure 2.13 e Figure 3.8",
          evidenceQualityLabel: "Alta / ECRs e coortes observacionais (GOLD 2026)",
          strengthLabel: "Recomendado",
          sortOrder: 20,
          links: [
            {
              linkId: "lk-gold-2026",
              sourceId: UUID_SRC_GOLD2026,
              sourceTitle:
                "Global Strategy for the Diagnosis, Management, and Prevention of Chronic Obstructive Pulmonary Disease (2026 Report)",
              sourceInstitution: "Global Initiative for Chronic Obstructive Lung Disease (GOLD)",
              sourcePublicationYear: 2026,
              sourceUrl:
                "https://goldcopd.org/wp-content/uploads/2026/01/GOLD-REPORT-2026-v1.3-8Dec2025_WMV2.pdf",
              doi: null,
              pmid: null,
              verificationStatus: "verified",
              lastVerifiedAt: "2027-01-01T00:00:00.000Z",
              precision: "exact",
              locationSummary: "Página 43, 64–65 · Figure 2.13 e Figure 3.8",
              deepLinkUrl:
                "https://goldcopd.org/wp-content/uploads/2026/01/GOLD-REPORT-2026-v1.3-8Dec2025_WMV2.pdf",
              locatorInstructions: null,
              excerptNote: null,
              abntCitation: "GOLD. 2026.",
              vancouverCitation: "GOLD. 2026.",
            },
          ],
          brazilianApplicability: {
            id: "ba-dpoc-2025",
            alignmentStatus: "divergent",
            internationalEvidenceNote: null,
            internationalRecommendationNote: "GOLD 2026 Grupo E >= 1 exacerbação moderada ou grave.",
            brazilianSocietyNote: "SBPT acompanha priorização de dupla broncodilatação.",
            msProtocolNote:
              "PCDT DPOC 2025 (Portaria Conjunta SAES/SCTIE nº 29/2025) mantém Grupo E = >= 2 moderadas ou >= 1 internação e restringe terapia tripla fixa a GOLD 3–4.",
            anvisaRegulatoryStatus: "Registro ativo na ANVISA.",
            susIncorporationStatus: "Incorporado via CEAF sob critérios do PCDT 2025.",
            susAvailabilityNote: null,
            divergenceSummary:
              "PCDT DPOC 2025 mantém Grupo E >= 2 moderadas ou >= 1 internação e restringe terapias triplas fixas a GOLD 3–4 (VEF1 < 50%).",
            lastVerifiedAt: "2027-01-01T00:00:00.000Z",
          },
        }}
      />,
    );

    expect(screen.getByText(/Página 43, 64–65/i)).toBeInTheDocument();
    expect(
      screen.getByText(/PCDT DPOC 2025 mantém Grupo E >= 2 moderadas/i),
    ).toBeInTheDocument();
  });

  it("exibe explicitamente a divergência institucional ATS 2025 vs. IDSA 2026 na PAC sem atribuir ATS 2025 à IDSA", () => {
    const md = [
      "> [!WARNING] **Distinção institucional obrigatória — ATS 2025 NÃO é diretriz conjunta ATS/IDSA:** a IDSA (PMID: 41340493) concordou com 8/10 recomendações mas declinou o endosso.",
      "",
      "| Estrato clínico | Posição ATS 2025 | Posição IDSA 2026 |",
      "| --- | --- | --- |",
      "| **Ambulatorial sem comorbidades** | Não prescrever antibióticos empíricos | Concorda |",
      "| **Internado — PAC não grave** | Sugere prescrever antibióticos empíricos | Diverge (não endossou) |",
    ].join("\n");

    render(<ChapterMarkdownContent markdown={md} />);

    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(
      screen.getByText(/ATS 2025 NÃO é diretriz conjunta ATS\/IDSA/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Diverge \(não endossou\)/i)).toBeInTheDocument();
  });
});
