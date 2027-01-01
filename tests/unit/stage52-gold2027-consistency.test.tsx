import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { ChapterClaimCard } from "@/components/library/chapter/ChapterClaimCard";
import { ChapterMarkdownContent } from "@/components/library/chapter/ChapterMarkdownContent";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import {
  createBrazilianApplicabilityAssessment,
  createClaimSourceLinkSchema,
  isGenericPortalIndexUrl,
} from "@/services/evidence";

const UUID_CLAIM = "11111111-1111-4111-8111-111111111111";
const UUID_SRC_GOLD2027 = "91c677f2-bce5-4dc1-ba8a-73ffb350878f";
const UUID_SRC_PCDT_OLD = "0f01bcf2-8731-491c-9eb2-769f0231455a";
const UUID_SRC_ATS2025 = "1d7ab95c-f8fb-4b09-8cf1-74b77c2a878f";

const FAKE_ENV = {
  HYPERDRIVE: {
    connectionString: "postgresql://clinbase_app:x@hyperdrive.local/clinbase_dev",
  },
  HYPERDRIVE_AUTH: {
    connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/clinbase_dev",
  },
};

const editorActor = createServerVerifiedActorContext({
  actorId: "usr-editor-stage52",
  role: "editor",
});

function createMockPgClient(
  responder: (text: string, values: readonly unknown[]) => unknown[][],
) {
  const client: PgClientLike = {
    async connect() {},
    async query(
      queryTextOrConfig: string | (PgQueryConfigLike & { rowMode?: string }),
      values?: readonly unknown[],
    ) {
      const text =
        typeof queryTextOrConfig === "string"
          ? queryTextOrConfig
          : queryTextOrConfig.text;
      const params =
        values ??
        (typeof queryTextOrConfig === "string"
          ? []
          : (queryTextOrConfig.values ?? []));
      return { rows: responder(text, params) };
    },
    async end() {},
  };
  return client;
}

describe("CLINBASE — Etapa 5.2 (Regressão GOLD 2027, PCDT DPOC 2025 e Consistência PAC)", () => {
  afterEach(() => {
    cleanup();
  });

  it("valida localização exata GOLD 2027 (página impressa + viewerPage + Figure 2.14 / 3.8) e rejeita 'aligned' com fonte nacional superseded", async () => {
    const gold2027Exact = createClaimSourceLinkSchema.safeParse({
      claimId: UUID_CLAIM,
      sourceId: UUID_SRC_GOLD2027,
      precision: "exact",
      documentPage: "45, 68–69",
      viewerPage: "56, 79–80",
      sectionLabel: "Chapter 2 (ABE) e Chapter 3 (Initial pharmacological management)",
      figureLabel: "Figure 2.14 e Figure 3.8",
    });
    expect(gold2027Exact.success).toBe(true);

    expect(
      isGenericPortalIndexUrl(
        "https://www.gov.br/saude/pt-br/assuntos/pcdt/d/doenca-pulmonar-obstrutiva-cronica",
      ),
    ).toBe(false);

    // Fonte nacional marcada como superseded não pode sustentar 'aligned'
    const supersededMock = createMockPgClient((text) => {
      if (/from\s+"sources"/i.test(text)) {
        return [
          [
            UUID_SRC_PCDT_OLD,
            "national_br",
            "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
            "superseded",
          ],
        ];
      }
      return [];
    });

    await expect(
      createBrazilianApplicabilityAssessment(
        editorActor,
        {
          claimId: UUID_CLAIM,
          alignmentStatus: "aligned",
          nationalSourceId: UUID_SRC_PCDT_OLD,
        },
        { env: FAKE_ENV, clientFactory: () => supersededMock },
      ),
    ).rejects.toMatchObject({
      status: 422,
      code: "ALIGNED_REQUIRES_VALID_NATIONAL_DOCUMENT",
    });
  });

  it("exibe claramente a atualização do Grupo A (LAMA inicial no GOLD 2027) e a divergência com o PCDT DPOC 2025", () => {
    render(
      <ChapterClaimCard
        claim={{
          id: "cl-dpoc-gold2027-group-a",
          sectionId: "sec-dpoc-pharm",
          statementText:
            "Classificar no Grupo E pacientes com >= 1 exacerbação moderada ou grave (Figure 2.14) e iniciar LAMA no Grupo A (atualização GOLD 2027, Figure 3.8).",
          recommendationSummary:
            "GOLD 2027 alterou o tratamento inicial do Grupo A para LAMA.",
          originalScaleLabel: "GOLD 2027 Report — Figure 2.14 e Figure 3.8",
          evidenceQualityLabel: "Alta / ECRs e estudos observacionais (GOLD 2027)",
          strengthLabel: "Recomendado",
          sortOrder: 20,
          links: [
            {
              linkId: "lk-gold-2027",
              sourceId: UUID_SRC_GOLD2027,
              sourceTitle:
                "Global Strategy for the Diagnosis, Management, and Prevention of Chronic Obstructive Pulmonary Disease (2027 Report)",
              sourceInstitution:
                "Global Initiative for Chronic Obstructive Lung Disease (GOLD)",
              sourcePublicationYear: 2027,
              sourceUrl:
                "https://goldcopd.org/wp-content/uploads/2026/11/GOLD-Report-2027-FINAL-v1.1-20Nov2026_WMV.pdf",
              doi: null,
              pmid: null,
              verificationStatus: "verified",
              lastVerifiedAt: "2027-01-01T00:00:00.000Z",
              precision: "exact",
              locationSummary: "Página 45, 68–69 · Figure 2.14 e Figure 3.8",
              deepLinkUrl:
                "https://goldcopd.org/wp-content/uploads/2026/11/GOLD-Report-2027-FINAL-v1.1-20Nov2026_WMV.pdf",
              locatorInstructions: null,
              excerptNote: null,
              abntCitation: "GOLD. 2027.",
              vancouverCitation: "GOLD. 2027.",
            },
          ],
          brazilianApplicability: {
            id: "ba-dpoc-2027",
            alignmentStatus: "divergent",
            internationalEvidenceNote: null,
            internationalRecommendationNote: "GOLD 2027 Grupo A LAMA inicial.",
            brazilianSocietyNote: "SBPT acompanha broncodilatação de longa ação.",
            msProtocolNote:
              "PCDT DPOC 2025 não disponibiliza LAMA isolado no Grupo A e restringe terapias triplas fixas a GOLD 3–4 + Grupo E.",
            anvisaRegulatoryStatus: "Registro ativo na ANVISA.",
            susIncorporationStatus: "Incorporação parcial sob critérios do PCDT 2025.",
            susAvailabilityNote: null,
            divergenceSummary:
              "GOLD 2027 recomenda LAMA inicial no Grupo A, enquanto o PCDT 2025 prevê SAMA/SABA ou LABA sem LAMA isolado no SUS.",
            lastVerifiedAt: "2027-01-01T00:00:00.000Z",
          },
        }}
      />,
    );

    expect(screen.getByText(/Página 45, 68–69/i)).toBeInTheDocument();
    expect(
      screen.getByText(/GOLD 2027 recomenda LAMA inicial no Grupo A/i),
    ).toBeInTheDocument();
  });

  it("assegura explicitação de hiperglicemia e contraindicação na influenza para corticoides na PAC grave com precisão 'partial' honesta", () => {
    const partialAts = createClaimSourceLinkSchema.safeParse({
      claimId: UUID_CLAIM,
      sourceId: UUID_SRC_ATS2025,
      precision: "partial",
      sectionLabel: "Question 4: Systemic Corticosteroids in Severe CAP",
      locatorInstructions:
        "Texto integral sob paywall no AJRCCM (PMID 40679934); manter 'partial' até revisão humana do PDF completo.",
    });
    expect(partialAts.success).toBe(true);

    const md = [
      "### Corticosteroides sistêmicos (ATS/IDSA 2019 vs. ATS 2025)",
      "- **PAC não grave:** forte recomendação CONTRA.",
      "- **PAC grave (ATS 2025, concordância IDSA):** sugestão condicional a favor. **Contraindicação / ressalvas críticas:** evitar na pneumonia grave por influenza (maior mortalidade e infecções secundárias) e monitorar ativamente hiperglicemia.",
    ].join("\n");

    render(<ChapterMarkdownContent markdown={md} />);

    expect(screen.getByText(/pneumonia grave por influenza/i)).toBeInTheDocument();
    expect(screen.getByText(/monitorar ativamente hiperglicemia/i)).toBeInTheDocument();
  });
});
