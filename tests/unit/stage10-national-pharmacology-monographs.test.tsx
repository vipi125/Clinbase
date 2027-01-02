import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  buildAnvisaRegistryIndex,
  buildAnvisaRestrictionIndex,
  buildCmedPmvgIndex,
  buildOfficialDcbIndex,
  classifyIngredientIdentity,
  inferSpecialtySlugsFromClasses,
  reconcileOfficialAnvisaCmedBatch,
} from "@/services/pharmacology/ingestion-engine";
import { MonographSections } from "@/components/pharmacology/MonographSections";
import { PrescriptionBuilderClient } from "@/components/prescriptions/PrescriptionBuilderClient";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Etapa 10 — Identidade Farmacológica (DCB / ANVISA / RENAME) e Quarentena", () => {
  it("faz parsing auditável da Lista Consolidada Oficial DCB e rejeita cabeçalho inválido", () => {
    const invalid = buildOfficialDcbIndex("COL1;COL2\n1;abc");
    expect(invalid.headerValid).toBe(false);
    expect(invalid.index.size).toBe(0);

    const validCsv = [
      "N° DCB;DENOMINAÇÃO COMUM BRASILEIRA;N° CAS;CLASSIFICAÇÃO",
      "01850;carvedilol;72956-09-3;IFA",
      "03412;maleato de enalapril;76095-16-4;IFA",
    ].join("\n");
    const parsed = buildOfficialDcbIndex(validCsv);
    expect(parsed.headerValid).toBe(true);
    expect(parsed.index.size).toBe(2);
    expect(parsed.index.get("carvedilol")?.dcbCode).toBe("01850");
  });

  it("nunca declara official_dcb_confirmed sem correspondência real na lista DCB independente", () => {
    const renameSet = new Set(["carvedilol"]);
    const dcb = buildOfficialDcbIndex(
      "N° DCB;DENOMINAÇÃO COMUM BRASILEIRA;N° CAS;CLASSIFICAÇÃO\n01850;carvedilol;72956-09-3;IFA",
    ).index;

    // Sem arquivo DCB -> mesmo estando na RENAME e ANVISA, classifica como official_rename_name (NUNCA official_dcb_confirmed)
    const noDcbRename = classifyIngredientIdentity({
      normalizedName: "carvedilol",
      hasConfirmedAnvisaProduct: true,
      hasOnlyConflictingProducts: false,
      renameNormalizedSet: renameSet,
    });
    expect(noDcbRename.classification).toBe("official_rename_name");
    expect(noDcbRename.dcbCode).toBeNull();

    // Sem arquivo DCB e fora da RENAME -> official_anvisa_name
    const anvisaOnly = classifyIngredientIdentity({
      normalizedName: "empagliflozina",
      hasConfirmedAnvisaProduct: true,
      hasOnlyConflictingProducts: false,
      renameNormalizedSet: renameSet,
    });
    expect(anvisaOnly.classification).toBe("official_anvisa_name");

    // Com arquivo DCB oficial -> official_dcb_confirmed + codigo DCB
    const withDcb = classifyIngredientIdentity({
      normalizedName: "carvedilol",
      hasConfirmedAnvisaProduct: true,
      hasOnlyConflictingProducts: false,
      officialDcbIndex: dcb,
      renameNormalizedSet: renameSet,
    });
    expect(withDcb.classification).toBe("official_dcb_confirmed");
    expect(withDcb.dcbCode).toBe("01850");

    // Somente conflitos -> conflicting
    const conflict = classifyIngredientIdentity({
      normalizedName: "substancia divergente",
      hasConfirmedAnvisaProduct: false,
      hasOnlyConflictingProducts: true,
    });
    expect(conflict.classification).toBe("conflicting");
  });

  it("coloca conflitos reais ANVISA vs CMED em quarentena explícita com justificativa documental", () => {
    const anvisaCsv = [
      "TIPO_PRODUTO;NOME_PRODUTO;DATA_FINALIZACAO_PROCESSO;CATEGORIA_REGULATORIA;NUMERO_REGISTRO_PRODUTO;DATA_VENCIMENTO_REGISTRO;NUMERO_PROCESSO;CLASSE_TERAPEUTICA;EMPRESA_DETENTORA_REGISTRO;SITUACAO_REGISTRO;PRINCIPIO_ATIVO",
      "MEDICAMENTO;TESTECONFLITO;01/01/2020;Genérico;167250010;01/01/2030;000;ANALGESICOS;LAB X;Ativo;paracetamol",
    ].join("\n");
    const cmedCsv = [
      "SUBSTÂNCIA;CNPJ;LABORATÓRIO;CÓDIGO GGREM;REGISTRO;EAN 1;PRODUTO;APRESENTAÇÃO;CLASSE TERAPÊUTICA;TIPO DE PRODUTO (STATUS DO PRODUTO);REGIME DE PREÇO;PF Sem Impostos;PF 18%;PMC Sem Impostos;PMC 18%;PMC 20%;RESTRIÇÃO HOSPITALAR;CAP;CONFAZ 87;ICMS 0%;COMERCIALIZAÇÃO 2024;TARJA",
      "CAPTOPRIL;00.000.000/0001-00;LAB X;90001;1672500100011;7890000000099;TESTECONFLITO;25 MG COM CT BL X 30;C9A - IECA;Genérico;Regulado;5,00;6,10;6,90;8,42;8,63;Não;Não;Não;Não;Sim;Tarja Vermelha",
    ].join("\n");

    const batch = reconcileOfficialAnvisaCmedBatch({
      cmedPmcCsvText: cmedCsv,
      anvisaRegistryIndex: buildAnvisaRegistryIndex(anvisaCsv).index,
      anvisaRestrictionIndex: buildAnvisaRestrictionIndex("").index,
      cmedPmvgIndex: buildCmedPmvgIndex("").index,
    });

    expect(batch.conflictingCount).toBe(1);
    expect(batch.products[0]?.quarantineStatus).toBe("quarantined");
    expect(batch.products[0]?.quarantineReason).toContain("167250010");
    expect(batch.products[0]?.quarantineReason).toContain("CAPTOPRIL");
    expect(batch.products[0]?.quarantineReason).toContain("paracetamol");
  });

  it("mapeia classes terapêuticas para múltiplas especialidades médicas (não restrito à Cardiologia)", () => {
    expect(inferSpecialtySlugsFromClasses(["C7A - BETABLOQUEADORES"])).toContain("cardiologia");
    expect(inferSpecialtySlugsFromClasses(["N01A - ANESTÉSICOS GERAIS"])).toContain("anestesiologia");
    expect(inferSpecialtySlugsFromClasses(["L01 - ANTINEOPLÁSICOS"])).toContain("oncologia");
    expect(inferSpecialtySlugsFromClasses(["N06A - ANTIDEPRESSIVOS"])).toContain("psiquiatria");
    expect(inferSpecialtySlugsFromClasses(["J01 - ANTIBIÓTICOS SISTÊMICOS"])).toContain("infectologia");
  });
});

describe("Etapa 10 — Auditoria estática da Migration 0011 (Quarentena, Monografias e RLS)", () => {
  const sql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "drizzle/migrations/0011_stage10_pharmacology_identity_quarantine_monographs.sql",
    ),
    "utf8",
  );
  const sqlNoComments = sql.replace(/--.*$/gm, "");

  it("reforça quarentena explícita no RLS público sem SECURITY DEFINER e cria índices pg_trgm", () => {
    expect(sqlNoComments).not.toMatch(/SECURITY\s+DEFINER/i);
    expect(sqlNoComments).toContain("quarantine_status IN ('none', 'resolved_confirmed')");
    expect(sqlNoComments).toContain("active_ingredients_identity_classification_chk");
    expect(sqlNoComments).toContain("medication_dosages_therapeutic_goal_chk");
    expect(sqlNoComments).toContain("medication_interactions_evidence_chk");
    expect(sqlNoComments).toContain("gin_trgm_ops");
    expect(sqlNoComments).toContain("TO clinbase_app");
  });
});

describe("Etapa 10 — Monografia Terapêutica e Prescrição com Esquemas Revisados vs. Não Revisados", () => {
  it("renderiza monografia em rascunho com banner de não revisado, campos ausentes e aviso de interações parciais", () => {
    render(
      <MonographSections
        monograph={{
          id: "med-1",
          workflowStage: "draft",
          editorialStatus: "draft",
          pharmacologicalClass: "Betabloqueador",
          mechanismOfAction: "Bloqueio beta1/beta2 e alfa1.",
          indications: "ICFEr",
          renalAdjustment: null,
          hepaticAdjustment: "Contraindicado em Child-Pugh C.",
          contraindications: "Asma grave.",
          adverseReactions: "Bradicardia.",
          pregnancyLactation: null,
          pediatricUse: null,
          geriatricUse: "Iniciar 3,125 mg.",
          specialPrecautions: "Administrar com alimentos.",
          specialSituations: null,
          monitoring: "FC e PA.",
          brazilianDivergenceSummary: "Alinhado ao PCDT ICFEr 2024.",
          references: [
            { citation: "ESC 2021 Heart Failure Guidelines", location: "Table 8" },
          ],
        }}
        dosages={[
          {
            id: "dos-1",
            schemeTitle: "ICFEr — Iniciação e titulação",
            population: "adult",
            indicationContext: "ICFEr FEVE <= 40%",
            therapeuticGoal: "continuous",
            severityContext: "NYHA II-IV",
            careSetting: "Ambulatorial",
            route: "Oral",
            startingDose: "3,125 mg",
            maintenanceDose: "6,25 a 25 mg",
            targetDose: "25 mg 12/12h",
            loadingDose: null,
            dosePerAdministration: "3,125 mg",
            dailyDose: "25 mg 12/12h",
            weightBasedDose: null,
            maxDose: "50 mg 12/12h",
            doseUnit: "mg",
            frequency: "12/12h",
            doseInterval: "com alimentos",
            duration: "Uso contínuo",
            titrationSchedule: "Dobrar a cada 2 semanas",
            specialPopulationNotes: null,
            renalAdjustmentNote: null,
            hepaticAdjustmentNote: null,
            brazilianAlignmentNote: "Disponível no CBAF.",
            notes: null,
            sourceId: null,
            sourceLocation: "ESC 2021 Table 8",
            clinicalReviewStatus: "draft_extracted",
          },
        ]}
        interactions={[
          {
            id: "int-1",
            interactingSubstanceName: "Verapamil",
            severity: "major",
            evidenceLevel: "confirmed",
            mechanism: "Cronotropismo negativo aditivo",
            clinicalEffect: "Bradicardia e BAV.",
            management: "Evitar na ICFEr.",
            populationContext: "ICFEr",
            sourceCitation: "ESC 2021",
            sourceLocation: "Table 10",
            editorialStatus: "draft",
          },
        ]}
        susAccess={[]}
      />,
    );

    expect(screen.getByText(/Não revisado por médico/i)).toBeInTheDocument();
    expect(screen.getByText(/ICFEr — Iniciação e titulação/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Sem informação revisada registrada\./i).length).toBeGreaterThan(0);
    expect(
      screen.getByText(/não realiza verificação completa de interações/i),
    ).toBeInTheDocument();
  });

  it("bloqueia preenchimento automático para esquema draft_extracted e permite somente para esquema clinically_reviewed publicado (zero PHI)", async () => {
    const baseDetail = {
      id: "ai-1",
      slug: "carvedilol",
      displayName: "Carvedilol",
      dcbName: null,
      dcbCode: null,
      synonyms: [],
      therapeuticClasses: ["C7A - BETABLOQUEADORES"],
      isCombination: false,
      isHighRiskMedication: false,
      highRiskCategory: null,
      matchConfidence: "official_id_confirmed",
      identityClassification: "official_rename_name",
      identitySourceVersion: "RENAME 2024",
      clinicalReviewStatus: "unreviewed_regulatory_only",
      sourceProvenance: null,
      monograph: null,
      products: [
        {
          id: "prod-1",
          commercialName: "CARDILOL",
          productType: "Similar",
          holderName: "LIBBS",
          holderCnpj: null,
          anvisaRegistration9: "100330066",
          anvisaRegistration13: "1003300660081",
          ggremCode: "50001",
          ean1: null,
          registrationStatus: "Ativo",
          registrationExpiresAt: null,
          therapeuticClass: "C7A",
          presentationRaw: "3,125 MG COM CT BL X 30",
          concentrationText: "3,125 MG",
          pharmaceuticalForm: "Comprimido",
          routeHint: "Oral",
          stripeClassification: "Tarja Vermelha",
          dispensingRestriction: null,
          hospitalRestricted: false,
          useRestriction: null,
          priceRegime: "Regulado",
          capApplicable: false,
          confaz87: false,
          icms0: false,
          commercializedRecently: true,
          pfSemImpostosCents: 1000,
          pf18Cents: 1200,
          pmcSemImpostosCents: 1400,
          pmc18Cents: 1700,
          pmc20Cents: 1800,
          pmvgSemImpostosCents: 900,
          pmvg18Cents: 1100,
          cmedCompetence: "09/10/2026",
          matchConfidence: "official_id_confirmed",
        },
      ],
      renameEntries: [],
      susAccess: [],
      interactions: [],
      relatedChapters: [],
      bularioAccessNote: "Nota bula",
    };

    const draftDosage = {
      id: "dos-draft",
      schemeTitle: "Esquema Rascunho Não Revisado",
      population: "adult",
      indicationContext: "ICFEr",
      therapeuticGoal: "continuous",
      severityContext: null,
      careSetting: null,
      route: "Oral",
      startingDose: "3,125",
      maintenanceDose: null,
      targetDose: null,
      loadingDose: null,
      dosePerAdministration: "3,125",
      dailyDose: null,
      weightBasedDose: null,
      maxDose: null,
      doseUnit: "mg",
      frequency: "12/12h",
      doseInterval: "com alimentos",
      duration: "Uso contínuo",
      titrationSchedule: null,
      specialPopulationNotes: null,
      renalAdjustmentNote: null,
      hepaticAdjustmentNote: null,
      brazilianAlignmentNote: null,
      notes: null,
      sourceId: null,
      sourceLocation: "ESC 2021 Table 8",
      clinicalReviewStatus: "draft_extracted",
    };

    // 1. Esquema nao revisado -> NUNCA exibe botao de aplicacao automatica
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: "ok",
          detail: {
            ...baseDetail,
            hasPublishedClinicalMonograph: false,
            dosages: [draftDosage],
          },
        }),
      }),
    );

    const { unmount } = render(
      <PrescriptionBuilderClient initialIngredientSlug="carvedilol" />,
    );
    await waitFor(() => {
      expect(
        screen.getByText(/esquemas em rascunho não alimentam sugestões/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: /Aplicar esquema revisado/i }),
    ).not.toBeInTheDocument();
    unmount();

    // 2. Monografia publicada + esquema clinically_reviewed -> permite aplicar, editar e incluir (zero POST/PHI)
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: "ok",
        detail: {
          ...baseDetail,
          hasPublishedClinicalMonograph: true,
          dosages: [
            {
              ...draftDosage,
              id: "dos-reviewed",
              schemeTitle: "ICFEr — Iniciação revisada (ESC 2021)",
              clinicalReviewStatus: "clinically_reviewed",
            },
          ],
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<PrescriptionBuilderClient initialIngredientSlug="carvedilol" />);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /Aplicar esquema revisado/i }),
      ).toBeInTheDocument();
    });

    fireEvent.change(
      screen.getByLabelText(/Apresentação oficial confirmada/i),
      { target: { value: "prod-1" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Aplicar esquema revisado/i }),
    );

    expect(screen.getByLabelText(/^Dose \*/i)).toHaveValue("3,125");
    expect(screen.getByLabelText(/^Frequência \*/i)).toHaveValue("12/12h");

    fireEvent.click(
      screen.getByRole("button", { name: /Adicionar à prescrição/i }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(/2\. Revisão da prescrição \(1\)/i),
      ).toBeInTheDocument();
    });

    // Zero POST/PUT/PATCH enviado ao servidor
    for (const call of fetchMock.mock.calls) {
      const [url, init] = call as [string, RequestInit | undefined];
      expect((init?.method ?? "GET").toUpperCase()).toBe("GET");
      expect(String(url)).toMatch(/^\/api\/pharmacology\//);
    }
  });
});
