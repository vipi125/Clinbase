import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  buildAnvisaRegistryIndex,
  buildAnvisaRestrictionIndex,
  buildCmedPmvgIndex,
  parseBrlCents,
  parseCmedPresentationParts,
  parseSemicolonCsvLine,
  reconcileOfficialAnvisaCmedBatch,
} from "@/services/pharmacology/ingestion-engine";
import {
  classifyStripeDispensingGuidance,
  detectHighRiskCategory,
  formatCentsBrl,
} from "@/services/pharmacology/constants";
import { PharmacologyCatalogClient } from "@/components/pharmacology/PharmacologyCatalogClient";
import { PrescriptionBuilderClient } from "@/components/prescriptions/PrescriptionBuilderClient";
import type { PharmacologyCatalogSearchResult } from "@/services/pharmacology";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Etapa 9 — Engine oficial ANVISA/CMED e normalização", () => {
  it("faz parsing seguro de CSV separado por ponto e vírgula, valores BRL e apresentações CMED", () => {
    expect(
      parseSemicolonCsvLine('CARVEDILOL;"LAB ""EXEMPLO"" LTDA";1000100010011;37,48'),
    ).toEqual(["CARVEDILOL", 'LAB "EXEMPLO" LTDA', "1000100010011", "37,48"]);

    expect(parseBrlCents("37,48")).toBe(3748);
    expect(parseBrlCents("1.234,56")).toBe(123456);
    expect(parseBrlCents("-")).toBeNull();
    expect(parseBrlCents("")).toBeNull();
    expect(parseBrlCents("0,00")).toBeNull();

    const oral = parseCmedPresentationParts("12,5 MG COM CT BL AL PLAS INC X 30");
    expect(oral.concentrationText).toBe("12,5 MG");
    expect(oral.pharmaceuticalForm).toBe("Comprimido");
    expect(oral.routeHint).toBe("Oral");

    const inj = parseCmedPresentationParts(
      "10 MG/ML SOL INJ CT 5 AMP VD INC X 5 ML",
    );
    expect(inj.concentrationText).toBe("10 MG/ML");
    expect(inj.pharmaceuticalForm).toBe("Solução injetável");
    expect(inj.routeHint).toBe("Parenteral");
  });

  it("aborta criticamente se o cabeçalho CMED for incompatível", () => {
    const res = reconcileOfficialAnvisaCmedBatch({
      cmedPmcCsvText: "COLUNA_A;COLUNA_B\nfoo;bar",
      anvisaRegistryIndex: new Map(),
      anvisaRestrictionIndex: new Map(),
      cmedPmvgIndex: new Map(),
    });
    expect(res.abortedCritical).toBe(true);
    expect(res.products).toHaveLength(0);
    expect(res.inconsistencies[0]?.code).toBe("INVALID_CMED_HEADER");
  });

  it("reconcilia por registro oficial ANVISA 9 dígitos + PMVG + restrições e isola conflitos", () => {
    const anvisaCsv = [
      "TIPO_PRODUTO;NOME_PRODUTO;DATA_FINALIZACAO_PROCESSO;CATEGORIA_REGULATORIA;NUMERO_REGISTRO_PRODUTO;DATA_VENCIMENTO_REGISTRO;NUMERO_PROCESSO;CLASSE_TERAPEUTICA;EMPRESA_DETENTORA_REGISTRO;SITUACAO_REGISTRO;PRINCIPIO_ATIVO",
      "MEDICAMENTO;CARDILOL;01/01/2020;Similar;100010001;01/01/2030;000;BETABLOQUEADORES;LAB TESTE;Válido;CARVEDILOL",
      "MEDICAMENTO;OUTROPROD;01/01/2020;Genérico;200020002;01/01/2030;000;ANTIBIOTICOS;LAB DOIS;Válido;AMOXICILINA",
    ].join("\n");

    const restrCsv = [
      "NO_PRODUTO;NO_PRINICIPIO_ATIVO;DS_CONCENTRACAO;DS_FORMA_FARMACEUTICA;DS_RESTRICAO_PRESCRICAO;TP_RESTRICAO_HOSPITALAR;DS_RESTRICAO_USO",
      "CARDILOL;CARVEDILOL;12,5 MG;COM;Venda sob Prescrição Médica;N;Uso adulto",
    ].join("\n");

    const pmvgCsv = [
      "SUBSTÂNCIA;CNPJ;LABORATÓRIO;CÓDIGO GGREM;REGISTRO;PMVG Sem Impostos;PMVG 18%",
      "CARVEDILOL;00.000.000/0001-00;LAB TESTE;50001;1000100010011;15,00;18,29",
    ].join("\n");

    const cmedCsv = [
      "SUBSTÂNCIA;CNPJ;LABORATÓRIO;CÓDIGO GGREM;REGISTRO;EAN 1;PRODUTO;APRESENTAÇÃO;CLASSE TERAPÊUTICA;TIPO DE PRODUTO (STATUS DO PRODUTO);REGIME DE PREÇO;PF Sem Impostos;PF 18%;PMC Sem Impostos;PMC 18%;PMC 20%;RESTRIÇÃO HOSPITALAR;CAP;CONFAZ 87;ICMS 0%;COMERCIALIZAÇÃO 2024;TARJA",
      "CARVEDILOL;00.000.000/0001-00;LAB TESTE;50001;1000100010011;7890000000011;CARDILOL;12,5 MG COM CT BL X 30;C7A - BETABLOQUEADORES;Similar;Regulado;20,00;24,39;27,65;33,72;34,56;Não;Não;Não;Não;Sim;Tarja Vermelha",
      "CARVEDILOL;00.000.000/0001-00;LAB TESTE;50001;1000100010011;7890000000011;CARDILOL;12,5 MG COM CT BL X 30;C7A - BETABLOQUEADORES;Similar;Regulado;20,00;24,39;27,65;33,72;34,56;Não;Não;Não;Não;Sim;Tarja Vermelha",
      "CARVEDILOL;00.000.000/0002-00;LAB DOIS;50002;2000200020012;7890000000022;PRODCONFLITO;25 MG COM CT BL X 30;C7A - BETABLOQUEADORES;Genérico;Regulado;10,00;12,19;13,82;16,86;17,28;Não;Não;Não;Não;Sim;Tarja Vermelha",
      "CARVEDILOL;00.000.000/0002-00;LAB DOIS;50003;3000300030013;; ;25 MG COM;;;Regulado;10,00;;;;;;;;;;",
    ].join("\n");

    const reg = buildAnvisaRegistryIndex(anvisaCsv);
    const restr = buildAnvisaRestrictionIndex(restrCsv);
    const pmvg = buildCmedPmvgIndex(pmvgCsv);

    expect(reg.headerValid).toBe(true);
    expect(restr.headerValid).toBe(true);
    expect(pmvg.headerValid).toBe(true);

    const batch = reconcileOfficialAnvisaCmedBatch({
      cmedPmcCsvText: cmedCsv,
      anvisaRegistryIndex: reg.index,
      anvisaRestrictionIndex: restr.index,
      cmedPmvgIndex: pmvg.index,
    });

    expect(batch.abortedCritical).toBe(false);
    expect(batch.confirmedCount).toBe(1);
    expect(batch.conflictingCount).toBe(1);
    expect(batch.duplicatesSkipped).toBe(1);
    expect(batch.rejectedCount).toBe(1);

    const confirmed = batch.products.find(
      (p) => p.matchConfidence === "official_id_confirmed",
    );
    expect(confirmed).toBeDefined();
    expect(confirmed?.commercialName).toBe("CARDILOL");
    expect(confirmed?.pf18Cents).toBe(2439);
    expect(confirmed?.pmc18Cents).toBe(3372);
    expect(confirmed?.pmvg18Cents).toBe(1829);
    expect(confirmed?.registrationStatus).toBe("Válido");

    const conflict = batch.products.find(
      (p) => p.matchConfidence === "conflicting",
    );
    expect(conflict).toBeDefined();
  });

  it("classifica medicamentos de alta vigilância e restrições de tarja/dispensação", () => {
    expect(detectHighRiskCategory("varfarina sodica").isHighRisk).toBe(true);
    expect(detectHighRiskCategory("amoxicilina").isHighRisk).toBe(true);
    expect(detectHighRiskCategory("brometo de rocuronio").isHighRisk).toBe(true);
    expect(detectHighRiskCategory("paracetamol").isHighRisk).toBe(false);

    const black = classifyStripeDispensingGuidance("Tarja Preta", null, false);
    expect(black.requiresSpecialNotice).toBe(true);
    expect(black.severity).toBe("high");

    const hosp = classifyStripeDispensingGuidance("Tarja Vermelha", null, true);
    expect(hosp.requiresSpecialNotice).toBe(true);
    expect(hosp.label).toContain("restrito a hospitais");

    const ret = classifyStripeDispensingGuidance(
      "Tarja Vermelha sob restrição",
      "Venda sob Prescrição Médica - Só Pode ser Vendido com Retenção da Receita",
      false,
    );
    expect(ret.requiresSpecialNotice).toBe(true);
    expect(ret.severity).toBe("moderate");

    expect(formatCentsBrl(3372)).toContain("33,72");
    expect(formatCentsBrl(null)).toBe("—");
  });
});

describe("Etapa 9 — Auditoria estática da Migration 0010 (RLS e segurança)", () => {
  const sql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "drizzle/migrations/0010_pharmacology_official_catalog_and_ingestion.sql",
    ),
    "utf8",
  );

  it("ativa ENABLE e FORCE ROW LEVEL SECURITY nas 4 novas tabelas sem SECURITY DEFINER", () => {
    const sqlWithoutComments = sql.replace(/--.*$/gm, "");
    const newTables = [
      "pharmacology_ingestion_runs",
      "active_ingredients",
      "anvisa_regulatory_products",
      "disease_active_ingredient_links",
    ];
    for (const tbl of newTables) {
      expect(sqlWithoutComments).toContain(
        `ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`,
      );
      expect(sqlWithoutComments).toContain(
        `ALTER TABLE public.${tbl} FORCE ROW LEVEL SECURITY;`,
      );
    }
    expect(sqlWithoutComments).not.toMatch(/SECURITY\s+DEFINER/i);
    expect(sqlWithoutComments).toContain("TO clinbase_app");
  });

  it("isola registros conflitantes e vínculos de capítulos em draft no RLS", () => {
    expect(sql).toContain(
      "match_confidence IN ('official_id_confirmed', 'strong_documentary_match')",
    );
    expect(sql).toContain("d.published_version_id IS NOT NULL");
    expect(sql).toContain("d.visibility = 'public_selected'");
  });
});

describe("Etapa 9 — Catálogo Farmacológico e Prescrição Estruturada (UI + Zero PHI)", () => {
  const mockCatalog: PharmacologyCatalogSearchResult = {
    status: "ok",
    totalActiveIngredients: 1,
    totalRegulatoryProducts: 2,
    totalRenameEntries: 1,
    items: [
      {
        id: "ai-1",
        slug: "carvedilol",
        displayName: "Carvedilol",
        dcbName: "CARVEDILOL",
        therapeuticClasses: ["C7A - BETABLOQUEADORES"],
        isCombination: false,
        isHighRiskMedication: false,
        highRiskCategory: null,
        matchConfidence: "official_id_confirmed",
        identityClassification: "official_rename_name",
        clinicalReviewStatus: "unreviewed_regulatory_only",
        presentationsCount: 2,
        sampleCommercialNames: ["COREG", "CARVEDILOL"],
        sampleConcentrations: ["6,25 MG", "12,5 MG"],
        sampleForms: ["Comprimido"],
        sampleStripes: ["Tarja Vermelha"],
        hospitalRestrictedAny: false,
        renameComponents: ["basico"],
        renameEntriesCount: 1,
        cmedPmc18MinCents: 1850,
        cmedPmc18MaxCents: 3372,
        linkedPublishedChaptersCount: 1,
        matchedPresentationHighlight: null,
      },
    ],
  };

  it("exibe separação explícita entre teto regulatório CMED e preço comercial no catálogo", () => {
    render(<PharmacologyCatalogClient initialData={mockCatalog} />);

    expect(screen.getByText("Carvedilol")).toBeInTheDocument();
    expect(screen.getByText("Presente na RENAME 2024")).toBeInTheDocument();
    expect(
      screen.getByText(/sem revisão posológica\/clínica da CLINBASE/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/teto CMED não representa preço praticado em balcão/i)).toBeInTheDocument();
  });

  it("exige seleção e posologia explícitas na prescrição sem inventar doses e sem enviar PHI ao servidor", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: "ok",
        detail: {
          id: "ai-1",
          slug: "carvedilol",
          displayName: "Carvedilol",
          dcbName: "CARVEDILOL",
          therapeuticClasses: ["C7A - BETABLOQUEADORES"],
          isCombination: false,
          isHighRiskMedication: false,
          highRiskCategory: null,
          matchConfidence: "official_id_confirmed",
          identityClassification: "official_rename_name",
          identitySourceVersion: "RENAME 2024 (2ª edição)",
          clinicalReviewStatus: "unreviewed_regulatory_only",
          hasPublishedClinicalMonograph: false,
          monograph: null,
          sourceProvenance: null,
          susAccess: [],
          interactions: [],
          products: [
            {
              id: "prod-1",
              commercialName: "CARVEDILOL",
              productType: "Genérico",
              holderName: "LAB TESTE",
              holderCnpj: null,
              anvisaRegistration9: "100010001",
              anvisaRegistration13: "1000100010011",
              ggremCode: "50001",
              ean1: "7890000000011",
              registrationStatus: "Válido",
              registrationExpiresAt: "01/01/2030",
              therapeuticClass: "C7A - BETABLOQUEADORES",
              presentationRaw: "12,5 MG COM CT BL AL PLAS INC X 30",
              concentrationText: "12,5 MG",
              pharmaceuticalForm: "Comprimido",
              routeHint: "Oral",
              stripeClassification: "Tarja Vermelha",
              dispensingRestriction: "Venda sob Prescrição Médica",
              hospitalRestricted: false,
              useRestriction: "Uso adulto",
              priceRegime: "Regulado",
              capApplicable: false,
              confaz87: false,
              icms0: false,
              commercializedRecently: true,
              pfSemImpostosCents: 2000,
              pf18Cents: 2439,
              pmcSemImpostosCents: 2765,
              pmc18Cents: 3372,
              pmc20Cents: 3456,
              pmvgSemImpostosCents: 1500,
              pmvg18Cents: 1829,
              cmedCompetence: "09/10/2026",
              matchConfidence: "official_id_confirmed",
            },
          ],
          renameEntries: [
            {
              id: "ren-1",
              activeIngredient: "carvedilol",
              presentation: "12,5 mg comprimido",
              concentration: "12,5 mg",
              pharmaceuticalForm: "comprimido",
              financingComponent: "basico",
              classificationCode: "C07AG02",
              renameVersion: "RENAME 2024 (2ª edição)",
              verificationStatus: "verified",
              matchConfidence: "strong_documentary_match",
              documentLocator: "p. 68",
            },
          ],
          relatedChapters: [],
          dosages: [],
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<PrescriptionBuilderClient initialIngredientSlug="carvedilol" />);

    await waitFor(() => {
      expect(
        screen.getByText(/Posologia não revisada na CLINBASE/i),
      ).toBeInTheDocument();
    });

    // Seleciona explicitamente a apresentacao oficial confirmada
    fireEvent.change(
      screen.getByLabelText(/Apresentação oficial confirmada/i),
      { target: { value: "prod-1" } },
    );

    // Tenta incluir sem dose/frequencia -> deve recusar sem inventar posologia
    fireEvent.click(
      screen.getByRole("button", { name: /Adicionar à prescrição/i }),
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();

    // Preenche explicitamente dose, via e frequencia
    fireEvent.change(screen.getByLabelText(/^Dose \*/i), {
      target: { value: "12,5" },
    });
    fireEvent.change(screen.getByLabelText(/^Unidade/i), {
      target: { value: "mg" },
    });
    fireEvent.change(screen.getByLabelText(/^Via \*/i), {
      target: { value: "Oral" },
    });
    fireEvent.change(screen.getByLabelText(/^Frequência \*/i), {
      target: { value: "12/12h" },
    });
    fireEvent.change(screen.getByLabelText(/^Duração/i), {
      target: { value: "uso contínuo" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Adicionar à prescrição/i }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/2\. Revisão da prescrição \(1\)/i),
      ).toBeInTheDocument();
      expect(screen.getByText(/12\/12h/i)).toBeInTheDocument();
    });

    // Garante que NENHUMA requisicao de escrita (POST/PUT/PATCH) foi enviada ao servidor
    for (const call of fetchMock.mock.calls) {
      const [url, init] = call as [string, RequestInit | undefined];
      const method = (init?.method ?? "GET").toUpperCase();
      expect(method).toBe("GET");
      expect(String(url)).toMatch(/^\/api\/pharmacology\//);
    }
  });
});
