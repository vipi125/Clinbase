import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildAnvisaRegistryIndex,
  buildOfficialDcbIndex,
  reconcileOfficialAnvisaCmedBatch,
} from "@/services/pharmacology/ingestion-engine";
import {
  assertConnectedDatabaseIdentity,
  assertSafePharmacologyIngestionEnv,
  decomposeSubstanceComponents,
  evaluateAnvisaCmedSubstanceAgreement,
  extractActiveMoietySignature,
  mergeIngredientStateForIngestion,
  mergeProductStateForIngestion,
  resolveIngestionRunStatus,
  type ExistingIngredientSnapshot,
  type ExistingProductSnapshot,
  type IncomingIngredientSnapshot,
  type IncomingProductSnapshot,
} from "@/services/pharmacology/ingestion-integrity";

const BASE_EXISTING_INGREDIENT: ExistingIngredientSnapshot = {
  id: "ing-001",
  slug: "carvedilol",
  normalizedName: "carvedilol",
  displayName: "Carvedilol",
  dcbName: "Carvedilol",
  dcbCode: "01850",
  matchConfidence: "official_id_confirmed",
  identityClassification: "official_dcb_confirmed",
  identityVerificationMethod: "exact_match_official_dcb_anvisa",
  identitySourceVersion: "DCB_RDC_955_2024.csv",
  identityVerifiedAt: new Date("2026-12-01T10:00:00.000Z"),
  nameHistory: [],
};

const BASE_INCOMING_INGREDIENT_NO_DCB: IncomingIngredientSnapshot = {
  displayName: "Carvedilol",
  dcbName: null,
  dcbCode: null,
  matchConfidence: "official_id_confirmed",
  identityClassification: "official_anvisa_name",
  identityVerificationMethod: "anvisa_reg9_confirmed_without_independent_dcb_file",
  identitySourceVersion: "ANVISA Dados Abertos 01/01/2027 + CMED 09/10/2026",
};

const BASE_EXISTING_PRODUCT: ExistingProductSnapshot = {
  dedupKey: "anvisa:1004309990011:5000001",
  activeIngredientId: "ing-001",
  commercialName: "COREG",
  holderName: "LAB EXEMPLO LTDA",
  anvisaRegistration9: "100430999",
  anvisaRegistration13: "1004309990011",
  ggremCode: "5000001",
  ean1: "7891234567890",
  registrationStatus: "Ativo",
  registrationExpiresAt: "2029-05-01",
  presentationRaw: "25 MG COM REV CT BL AL PLAS INC X 30",
  stripeClassification: "Tarja Vermelha",
  dispensingRestriction: "Venda sob prescrição médica",
  hospitalRestricted: false,
  pf18Cents: 2500,
  pmc18Cents: 3450,
  pmvg18Cents: 1980,
  cmedCompetence: "2026-10-09",
  matchConfidence: "official_id_confirmed",
  quarantineStatus: "none",
  quarantineReason: null,
  quarantineAuditNote: null,
  quarantinedAt: null,
  quarantineResolvedAt: null,
  quarantineResolvedBy: null,
  regulatoryHistory: [],
};

const BASE_INCOMING_PRODUCT: IncomingProductSnapshot = {
  activeIngredientId: "ing-001",
  commercialName: "COREG",
  holderName: "LAB EXEMPLO LTDA",
  anvisaRegistration9: "100430999",
  anvisaRegistration13: "1004309990011",
  ggremCode: "5000001",
  ean1: "7891234567890",
  registrationStatus: "Ativo",
  registrationExpiresAt: "2029-05-01",
  presentationRaw: "25 MG COM REV CT BL AL PLAS INC X 30",
  stripeClassification: "Tarja Vermelha",
  dispensingRestriction: "Venda sob prescrição médica",
  hospitalRestricted: false,
  pf18Cents: 2500,
  pmc18Cents: 3450,
  pmvg18Cents: 1980,
  cmedCompetence: "2026-10-09",
  matchConfidence: "official_id_confirmed",
  quarantineStatus: "none",
  quarantineReason: null,
};

// ============================================================================
// F-02 — IDEMPOTÊNCIA E PRESERVAÇÃO DE DECISÕES HUMANAS / DCB
// ============================================================================
describe("Stage 12B — F-02: Idempotência e preservação de decisões humanas e DCB", () => {
  it("primeira ingestão de ingrediente e produto grava estado inicial limpo sem histórico retroativo", () => {
    const ing = mergeIngredientStateForIngestion({
      existing: null,
      incoming: BASE_INCOMING_INGREDIENT_NO_DCB,
      hasDcbFile: false,
      runId: "run-1",
      sourceName: "CMED/ANVISA",
      referenceDate: "2026-10-09",
      recordedAtIso: "2027-01-01T12:00:00.000Z",
    });

    expect(ing.changed).toBe(true);
    expect(ing.historyAppended).toBe(false);
    expect(ing.nameHistory).toEqual([]);
    expect(ing.identityClassification).toBe("official_anvisa_name");
    expect(ing.dcbCode).toBeNull();

    const prod = mergeProductStateForIngestion({
      existing: null,
      incoming: BASE_INCOMING_PRODUCT,
      runId: "run-1",
      sourceName: "CMED/ANVISA",
      competenceLabel: "2026-10-09",
      recordedAtIso: "2027-01-01T12:00:00.000Z",
    });

    expect(prod.changed).toBe(true);
    expect(prod.historyAppended).toBe(false);
    expect(prod.regulatoryHistory).toEqual([]);
    expect(prod.newlyQuarantined).toBe(false);
  });

  it("reexecução idêntica preserva 100% o estado final sem gerar alterações nem duplicar históricos", () => {
    const prod = mergeProductStateForIngestion({
      existing: BASE_EXISTING_PRODUCT,
      incoming: BASE_INCOMING_PRODUCT,
      runId: "run-2",
      sourceName: "CMED/ANVISA",
      competenceLabel: "2026-10-09",
      recordedAtIso: "2027-01-01T13:00:00.000Z",
    });

    expect(prod.changed).toBe(false);
    expect(prod.historyAppended).toBe(false);
    expect(prod.regulatoryHistory).toHaveLength(0);
    expect(prod.matchConfidence).toBe("official_id_confirmed");
    expect(prod.quarantineStatus).toBe("none");

    const ing = mergeIngredientStateForIngestion({
      existing: {
        ...BASE_EXISTING_INGREDIENT,
        dcbCode: null,
        dcbName: null,
        identityClassification: "official_anvisa_name",
      },
      incoming: BASE_INCOMING_INGREDIENT_NO_DCB,
      hasDcbFile: false,
      runId: "run-2",
      sourceName: "CMED/ANVISA",
      referenceDate: "2026-10-09",
      recordedAtIso: "2027-01-01T13:00:00.000Z",
    });

    expect(ing.changed).toBe(false);
    expect(ing.historyAppended).toBe(false);
    expect(ing.nameHistory).toHaveLength(0);
  });

  it("reexecução sem --dcb-csv NUNCA apaga official_dcb_confirmed, dcb_code ou dcb_name", () => {
    const merged = mergeIngredientStateForIngestion({
      existing: BASE_EXISTING_INGREDIENT,
      incoming: BASE_INCOMING_INGREDIENT_NO_DCB,
      hasDcbFile: false,
      runId: "run-without-dcb",
      sourceName: "CMED/ANVISA",
      referenceDate: "2026-10-09",
      recordedAtIso: "2027-01-01T14:00:00.000Z",
    });

    expect(merged.identityClassification).toBe("official_dcb_confirmed");
    expect(merged.dcbCode).toBe("01850");
    expect(merged.dcbName).toBe("Carvedilol");
    expect(merged.identitySourceVersion).toBe("DCB_RDC_955_2024.csv");
    expect(merged.changed).toBe(false);
    expect(merged.historyAppended).toBe(false);
    expect(merged.dcbDivergence).toBeNull();
  });

  it("reexecução com --dcb-csv igual é idempotente; com --dcb-csv divergente preserva decisão anterior e registra divergência", () => {
    const sameDcb = mergeIngredientStateForIngestion({
      existing: BASE_EXISTING_INGREDIENT,
      incoming: {
        ...BASE_INCOMING_INGREDIENT_NO_DCB,
        dcbCode: "01850",
        dcbName: "Carvedilol",
        identityClassification: "official_dcb_confirmed",
        identityVerificationMethod: "exact_match_official_dcb_anvisa",
        identitySourceVersion: "DCB_RDC_955_2024.csv",
      },
      hasDcbFile: true,
      runId: "run-dcb-same",
      sourceName: "DCB ANVISA",
      referenceDate: "2026-12-01",
      recordedAtIso: "2027-01-01T14:10:00.000Z",
    });

    expect(sameDcb.changed).toBe(false);
    expect(sameDcb.dcbDivergence).toBeNull();
    expect(sameDcb.nameHistory).toHaveLength(0);

    const divergentDcb = mergeIngredientStateForIngestion({
      existing: BASE_EXISTING_INGREDIENT,
      incoming: {
        ...BASE_INCOMING_INGREDIENT_NO_DCB,
        dcbCode: "09999",
        dcbName: "Carvedilol Alterado",
        identityClassification: "official_dcb_confirmed",
        identityVerificationMethod: "exact_match_official_dcb_anvisa",
        identitySourceVersion: "DCB_2027.csv",
      },
      hasDcbFile: true,
      runId: "run-dcb-div",
      sourceName: "DCB ANVISA 2027",
      referenceDate: "2027-01-01",
      recordedAtIso: "2027-01-01T14:20:00.000Z",
    });

    expect(divergentDcb.dcbCode).toBe("01850");
    expect(divergentDcb.dcbName).toBe("Carvedilol");
    expect(divergentDcb.identityClassification).toBe("official_dcb_confirmed");
    expect(divergentDcb.dcbDivergence?.code).toBe("DCB_CONFIRMATION_DIVERGENCE");
    expect(divergentDcb.historyAppended).toBe(true);
    expect(divergentDcb.nameHistory).toHaveLength(1);
    expect(divergentDcb.nameHistory[0]?.origin).toBe("system_reconciliation");
    expect(divergentDcb.nameHistory[0]?.previousValues).toEqual({
      dcbCode: "01850",
      dcbName: "Carvedilol",
    });
    expect(divergentDcb.nameHistory[0]?.newValues).toEqual({
      dcbCode: "09999",
      dcbName: "Carvedilol Alterado",
    });
  });

  it("registro resolved_confirmed preserva quarantineStatus E matchConfidence mesmo quando reexecução detecta conflito", () => {
    const resolvedProduct: ExistingProductSnapshot = {
      ...BASE_EXISTING_PRODUCT,
      matchConfidence: "official_id_confirmed",
      quarantineStatus: "resolved_confirmed",
      quarantineReason: "Conflito inicial CMED vs ANVISA",
      quarantineAuditNote: "Confirmado manualmente via bula oficial ANVISA",
      quarantinedAt: new Date("2026-11-01T10:00:00.000Z"),
      quarantineResolvedAt: new Date("2026-11-05T15:00:00.000Z"),
      quarantineResolvedBy: "reviewer-1",
    };

    const merged = mergeProductStateForIngestion({
      existing: resolvedProduct,
      incoming: {
        ...BASE_INCOMING_PRODUCT,
        matchConfidence: "conflicting",
        quarantineStatus: "quarantined",
        quarantineReason: "Divergência recorrente na fonte CMED",
      },
      runId: "run-reingest",
      sourceName: "CMED/ANVISA",
      competenceLabel: "2026-10-09",
      recordedAtIso: "2027-01-01T15:00:00.000Z",
    });

    expect(merged.quarantineStatus).toBe("resolved_confirmed");
    expect(merged.matchConfidence).toBe("official_id_confirmed");
    expect(merged.quarantineReason).toBe("Conflito inicial CMED vs ANVISA");
    expect(merged.quarantineAuditNote).toBe(
      "Confirmado manualmente via bula oficial ANVISA",
    );
    expect(merged.quarantineResolvedBy).toBe("reviewer-1");
    expect(merged.changed).toBe(false);
    expect(merged.historyAppended).toBe(false);
  });

  it("registro resolved_rejected também é preservado integralmente entre execuções", () => {
    const rejectedProduct: ExistingProductSnapshot = {
      ...BASE_EXISTING_PRODUCT,
      matchConfidence: "conflicting",
      quarantineStatus: "resolved_rejected",
      quarantineReason: "Registro ANVISA trocado na CMED (CAPTOPRIL vs PARACETAMOL)",
      quarantineAuditNote: "Mantido bloqueado após conferência no Bulário ANVISA",
      quarantinedAt: new Date("2026-11-01T10:00:00.000Z"),
      quarantineResolvedAt: new Date("2026-11-06T11:00:00.000Z"),
      quarantineResolvedBy: "reviewer-1",
    };

    const merged = mergeProductStateForIngestion({
      existing: rejectedProduct,
      incoming: {
        ...BASE_INCOMING_PRODUCT,
        matchConfidence: "official_id_confirmed",
        quarantineStatus: "none",
        quarantineReason: null,
      },
      runId: "run-reingest-2",
      sourceName: "CMED/ANVISA",
      competenceLabel: "2026-10-09",
      recordedAtIso: "2027-01-01T15:30:00.000Z",
    });

    expect(merged.quarantineStatus).toBe("resolved_rejected");
    expect(merged.matchConfidence).toBe("conflicting");
    expect(merged.changed).toBe(false);
  });

  it("alteração real na fonte entre execuções (preço e competência CMED) atualiza registro e registra histórico", () => {
    const merged = mergeProductStateForIngestion({
      existing: BASE_EXISTING_PRODUCT,
      incoming: {
        ...BASE_INCOMING_PRODUCT,
        pmc18Cents: 3690,
        cmedCompetence: "2026-12-01",
      },
      runId: "run-dec-2026",
      sourceName: "CMED Dezembro 2026",
      competenceLabel: "2026-12-01",
      recordedAtIso: "2027-01-01T16:00:00.000Z",
    });

    expect(merged.changed).toBe(true);
    expect(merged.historyAppended).toBe(true);
    expect(merged.regulatoryHistory).toHaveLength(1);
    expect(merged.regulatoryHistory[0]?.changedFields).toEqual([
      "pmc18Cents",
      "cmedCompetence",
    ]);
    expect(merged.regulatoryHistory[0]?.previousValues).toEqual({
      pmc18Cents: 3450,
      cmedCompetence: "2026-10-09",
    });
    expect(merged.regulatoryHistory[0]?.newValues).toEqual({
      pmc18Cents: 3690,
      cmedCompetence: "2026-12-01",
    });
  });
});

// ============================================================================
// F-04 — RECONCILIAÇÃO ANVISA 9 DÍGITOS E IDENTIDADE FARMACOLÓGICA
// ============================================================================
describe("Stage 12B — F-04: Reconciliação ANVISA 9 dígitos e regra 'na dúvida, não confirmar'", () => {
  it("confirma identidade inequívoca (mesma substância e mesmo sal)", () => {
    const res = evaluateAnvisaCmedSubstanceAgreement({
      reg9: "100430999",
      cmedRawSubstance: "CLORIDRATO DE SERTRALINA",
      anvisaRawActiveIngredient: "cloridrato de sertralina",
      anvisaProductName: "ZOLOFT",
      holderName: "LAB A",
    });

    expect(res.status).toBe("exact_match");
    expect(res.matchConfidence).toBe("official_id_confirmed");
    expect(res.quarantineStatus).toBe("none");
    expect(res.reason).toBeNull();
  });

  it("rejeita falso positivo por firstSubToken em substâncias distintas que compartilham prefixo de sal", () => {
    const pairs: [string, string][] = [
      ["CLORIDRATO DE SERTRALINA", "CLORIDRATO DE FLUOXETINA"],
      ["MALEATO DE ENALAPRIL", "MALEATO DE DEXCLORFENIRAMINA"],
      ["SULFATO DE MORFINA", "SULFATO FERROSO"],
      ["FOSFATO DE CODEINA", "FOSFATO DE OSELTAMIVIR"],
    ];

    for (const [cmedSub, anvisaSub] of pairs) {
      const res = evaluateAnvisaCmedSubstanceAgreement({
        reg9: "100430111",
        cmedRawSubstance: cmedSub,
        anvisaRawActiveIngredient: anvisaSub,
        anvisaProductName: "PRODUTO TESTE",
        holderName: "LAB TESTE",
      });
      expect(res.status).toBe("substance_conflict");
      expect(res.matchConfidence).toBe("conflicting");
      expect(res.quarantineStatus).toBe("quarantined");
      expect(res.inconsistencyCode).toBe("SUBSTANCE_CONFLICT_ANVISA_CMED");
    }
  });

  it("bloqueia campo PRINCIPIO_ATIVO vazio ou insuficiente na ANVISA (nunca confirma)", () => {
    for (const emptyVal of ["", "   ", null, undefined]) {
      const res = evaluateAnvisaCmedSubstanceAgreement({
        reg9: "100430222",
        cmedRawSubstance: "CARVEDILOL",
        anvisaRawActiveIngredient: emptyVal,
        anvisaProductName: "PRODUTO SEM PA",
        holderName: "LAB TESTE",
      });
      expect(res.status).toBe("missing_anvisa_active_ingredient");
      expect(res.matchConfidence).toBe("unconfirmed");
      expect(res.quarantineStatus).toBe("quarantined");
      expect(res.inconsistencyCode).toBe("ANVISA_EMPTY_ACTIVE_INGREDIENT");
    }
  });

  it("classifica mesmo princípio ativo com sais/hidratos diferentes como probable_text_match em quarentena (não confirma)", () => {
    const saltPairs: [string, string][] = [
      ["CLORIDRATO DE DOXICICLINA", "HICLATO DE DOXICICLINA"],
      ["LOSARTANA POTÁSSICA", "LOSARTANA SÓDICA"],
      ["AMOXICILINA TRI-HIDRATADA", "AMOXICILINA"],
      ["SUCCINATO DE METOPROLOL", "TARTARATO DE METOPROLOL"],
    ];

    for (const [cmedSub, anvisaSub] of saltPairs) {
      const res = evaluateAnvisaCmedSubstanceAgreement({
        reg9: "100430333",
        cmedRawSubstance: cmedSub,
        anvisaRawActiveIngredient: anvisaSub,
        anvisaProductName: "PRODUTO SAL",
        holderName: "LAB TESTE",
      });
      expect(res.status).toBe("salt_or_form_divergence");
      expect(res.matchConfidence).toBe("probable_text_match");
      expect(res.quarantineStatus).toBe("quarantined");
      expect(res.inconsistencyCode).toBe("SALT_OR_FORM_DIVERGENCE_ANVISA_CMED");
    }
  });

  it("trata associações de 2+ princípios ativos exigindo correspondência integral independente da ordem", () => {
    expect(
      decomposeSubstanceComponents("CLAVULANATO DE POTASSIO + AMOXICILINA"),
    ).toEqual(["amoxicilina", "clavulanato de potassio"]);
    expect(extractActiveMoietySignature("cloridrato de sertralina")).toBe(
      "sertralina",
    );

    const exactReordered = evaluateAnvisaCmedSubstanceAgreement({
      reg9: "100430444",
      cmedRawSubstance: "AMOXICILINA;CLAVULANATO DE POTÁSSIO",
      anvisaRawActiveIngredient: "CLAVULANATO DE POTASSIO + AMOXICILINA",
      anvisaProductName: "CLAVULIN",
      holderName: "LAB TESTE",
    });
    expect(exactReordered.status).toBe("exact_match");
    expect(exactReordered.matchConfidence).toBe("official_id_confirmed");
    expect(exactReordered.quarantineStatus).toBe("none");

    const tripleExact = evaluateAnvisaCmedSubstanceAgreement({
      reg9: "100430445",
      cmedRawSubstance: "PARACETAMOL;CAFEÍNA;CARISOPRODOL",
      anvisaRawActiveIngredient: "CARISOPRODOL + CAFEINA + PARACETAMOL",
      anvisaProductName: "ASSOC TRIPLA",
      holderName: "LAB TESTE",
    });
    expect(tripleExact.status).toBe("exact_match");
    expect(tripleExact.matchConfidence).toBe("official_id_confirmed");

    const partialAssociation = evaluateAnvisaCmedSubstanceAgreement({
      reg9: "100430446",
      cmedRawSubstance: "AMOXICILINA;CLAVULANATO DE POTÁSSIO",
      anvisaRawActiveIngredient: "AMOXICILINA",
      anvisaProductName: "AMOXIL",
      holderName: "LAB TESTE",
    });
    expect(partialAssociation.status).toBe("substance_conflict");
    expect(partialAssociation.matchConfidence).toBe("conflicting");
    expect(partialAssociation.quarantineStatus).toBe("quarantined");
  });

  it("detecta conflito entre códigos DCB quando CMED e ANVISA divergem na lista DCB oficial", () => {
    const dcbCsv = [
      "NUMERO_DCB;DENOMINACAO_COMUM_BRASILEIRA",
      "03230;cloridrato de doxiciclina",
      "03231;hiclato de doxiciclina",
    ].join("\n");
    const { index: officialDcbIndex } = buildOfficialDcbIndex(dcbCsv);

    const conflict = evaluateAnvisaCmedSubstanceAgreement({
      reg9: "100430555",
      cmedRawSubstance: "CLORIDRATO DE DOXICICLINA",
      anvisaRawActiveIngredient: "HICLATO DE DOXICICLINA",
      anvisaProductName: "VIBRAMICINA",
      holderName: "LAB TESTE",
      officialDcbIndex,
    });

    expect(conflict.status).toBe("dcb_anvisa_conflict");
    expect(conflict.matchConfidence).toBe("conflicting");
    expect(conflict.quarantineStatus).toBe("quarantined");
    expect(conflict.inconsistencyCode).toBe("DCB_ANVISA_CODE_CONFLICT");
  });

  it("reconcileOfficialAnvisaCmedBatch end-to-end: bloqueia conflito real (167250010), PRINCIPIO_ATIVO vazio, reg9 ausente e diferencia apresentações por concentração/forma", () => {
    const anvisaCsv = [
      "TIPO_PRODUTO;NOME_PRODUTO;DATA_FINALIZACAO_PROCESSO;CATEGORIA_REGULATORIA;NUMERO_REGISTRO_PRODUTO;DATA_VENCIMENTO_REGISTRO;NUMERO_PROCESSO;CLASSE_TERAPEUTICA;EMPRESA_DETENTORA_REGISTRO;SITUACAO_REGISTRO;PRINCIPIO_ATIVO",
      "MEDICAMENTO;PARACETAMOL GEN;01/01/2020;Genérico;167250010;01/01/2030;001;ANALGESICOS;LAB X;Válido;PARACETAMOL",
      "MEDICAMENTO;SEM PA PROD;01/01/2020;Similar;100430888;01/01/2030;002;CARDIO;LAB Y;Válido;",
      "MEDICAMENTO;CARVEDILOL REF;01/01/2020;Referência;100430777;01/01/2030;003;BETABLOQUEADORES;LAB Z;Válido;CARVEDILOL",
    ].join("\n");

    const cmedCsv = [
      "SUBSTÂNCIA;CNPJ;LABORATÓRIO;CÓDIGO GGREM;REGISTRO;EAN 1;PRODUTO;APRESENTAÇÃO;CLASSE TERAPÊUTICA;TIPO DE PRODUTO (STATUS DO PRODUTO);REGIME DE PREÇO;PF Sem Impostos;PF 18 %;PMC Sem Impostos;PMC 18 %;PMC 20 %;RESTRIÇÃO HOSPITALAR;CAP;CONFAZ 87;ICMS 0%;COMERCIALIZAÇÃO 2024;TARJA",
      "CAPTOPRIL;00.000.000/0001-01;LAB X;5001001;1672500100011;7890001000011;CAPTOPRIL X;25 MG COM CT BL X 30;C09A - IECA;Genérico;Regulado;10,00;12,20;13,82;16,85;17,30;Não;Não;Não;Não;Sim;Tarja Vermelha",
      "CLORIDRATO DE PROPRANOLOL;00.000.000/0001-02;LAB Y;5001002;1004308880011;7890001000022;PROPRANOLOL Y;40 MG COM CT BL X 30;C07A - BETABLOQ;Similar;Regulado;8,00;9,76;11,06;13,49;13,85;Não;Não;Não;Não;Sim;Tarja Vermelha",
      "FUROSEMIDA;00.000.000/0001-03;LAB W;5001003;1999999990011;7890001000033;FUROSEMIDA W;40 MG COM CT BL X 20;C03C - DIURETICOS;Similar;Regulado;5,00;6,10;6,91;8,43;8,65;Não;Não;Não;Não;Sim;Tarja Vermelha",
      "CARVEDILOL;00.000.000/0001-04;LAB Z;5001004;1004307770011;7890001000044;CARVEDILOL REF;12,5 MG COM REV CT BL X 30;C07A - BETABLOQ;Referência;Regulado;20,00;24,40;27,65;33,72;34,60;Não;Não;Não;Não;Sim;Tarja Vermelha",
      "CARVEDILOL;00.000.000/0001-04;LAB Z;5001005;1004307770022;7890001000055;CARVEDILOL REF;25 MG SOL OR FR X 100 ML;C07A - BETABLOQ;Referência;Regulado;40,00;48,80;55,30;67,44;69,20;Não;Não;Não;Não;Sim;Tarja Vermelha",
    ].join("\n");

    const { index: anvisaRegistryIndex } = buildAnvisaRegistryIndex(anvisaCsv);
    const batch = reconcileOfficialAnvisaCmedBatch({
      cmedPmcCsvText: cmedCsv,
      anvisaRegistryIndex,
      anvisaRestrictionIndex: new Map(),
      cmedPmvgIndex: new Map(),
    });

    expect(batch.abortedCritical).toBe(false);
    expect(batch.products).toHaveLength(5);

    const captopril = batch.products.find((p) => p.anvisaRegistration9 === "167250010");
    expect(captopril?.matchConfidence).toBe("conflicting");
    expect(captopril?.quarantineStatus).toBe("quarantined");

    const propranolol = batch.products.find((p) => p.anvisaRegistration9 === "100430888");
    expect(propranolol?.matchConfidence).toBe("unconfirmed");
    expect(propranolol?.quarantineStatus).toBe("quarantined");
    const propranololIng = batch.ingredients.find(
      (i) => i.normalizedName === "cloridrato de propranolol",
    );
    expect(propranololIng?.matchConfidence).toBe("unconfirmed");
    expect(propranololIng?.identityClassification).toBe("unverified");

    const furosemida = batch.products.find((p) => p.anvisaRegistration9 === "199999999");
    expect(furosemida?.matchConfidence).toBe("probable_text_match");
    expect(furosemida?.quarantineStatus).toBe("quarantined");
    expect(furosemida?.quarantineReason).toContain("não localizado em DADOS_ABERTOS_MEDICAMENTOS");

    // Apresentacoes com concentracao e forma farmaceutica distintas sob mesmo reg9
    const carvedilolProds = batch.products.filter(
      (p) => p.anvisaRegistration9 === "100430777",
    );
    expect(carvedilolProds).toHaveLength(2);
    expect(carvedilolProds[0]?.dedupKey).not.toBe(carvedilolProds[1]?.dedupKey);
    expect(carvedilolProds[0]?.concentrationText).not.toBe(
      carvedilolProds[1]?.concentrationText,
    );
    expect(carvedilolProds[0]?.pharmaceuticalForm).not.toBe(
      carvedilolProds[1]?.pharmaceuticalForm,
    );
    // Sem arquivo DCB, Carvedilol fica como official_anvisa_name (jamais official_dcb_confirmed)
    const carvedilolIng = batch.ingredients.find((i) => i.normalizedName === "carvedilol");
    expect(carvedilolIng?.identityClassification).toBe("official_anvisa_name");
    expect(carvedilolIng?.dcbCode).toBeNull();
  });
});

// ============================================================================
// F-08 — HISTÓRICO DE NOMES E HISTÓRICO REGULATÓRIO
// ============================================================================
describe("Stage 12B — F-08: name_history e regulatory_history rastreáveis e sem duplicatas", () => {
  it("registra mudança real de nome preservando anterior/novo, origem source_raw, fonte, data e runId", () => {
    const merged = mergeIngredientStateForIngestion({
      existing: {
        ...BASE_EXISTING_INGREDIENT,
        dcbCode: null,
        dcbName: null,
        identityClassification: "official_anvisa_name",
      },
      incoming: {
        ...BASE_INCOMING_INGREDIENT_NO_DCB,
        displayName: "Carvedilol Micronizado",
      },
      hasDcbFile: false,
      runId: "run-name-change",
      sourceName: "CMED Jan/2027",
      referenceDate: "2027-01-01",
      recordedAtIso: "2027-01-01T17:00:00.000Z",
    });

    expect(merged.changed).toBe(true);
    expect(merged.historyAppended).toBe(true);
    expect(merged.nameHistory).toHaveLength(1);
    expect(merged.nameHistory[0]).toMatchObject({
      previousName: "Carvedilol",
      newName: "Carvedilol Micronizado",
      changedFields: ["displayName"],
      previousValues: { displayName: "Carvedilol" },
      newValues: { displayName: "Carvedilol Micronizado" },
      source: "CMED Jan/2027",
      referenceDate: "2027-01-01",
      runId: "run-name-change",
      origin: "source_raw",
    });
  });

  it("registra mudança de identificadores (ean1, ggremCode, anvisaRegistration13) e situação regulatória", () => {
    const merged = mergeProductStateForIngestion({
      existing: BASE_EXISTING_PRODUCT,
      incoming: {
        ...BASE_INCOMING_PRODUCT,
        ean1: "7899999999999",
        registrationStatus: "Caduco/Cancelado",
      },
      runId: "run-reg-id-change",
      sourceName: "ANVISA Dados Abertos",
      competenceLabel: "2027-01-01",
      recordedAtIso: "2027-01-01T17:10:00.000Z",
    });

    expect(merged.changed).toBe(true);
    expect(merged.historyAppended).toBe(true);
    expect(merged.regulatoryHistory).toHaveLength(1);
    expect(merged.regulatoryHistory[0]).toMatchObject({
      runId: "run-reg-id-change",
      sourceName: "ANVISA Dados Abertos",
      competenceLabel: "2027-01-01",
      origin: "source_raw",
      changedFields: ["ean1", "registrationStatus"],
      previousValues: { ean1: "7891234567890", registrationStatus: "Ativo" },
      newValues: { ean1: "7899999999999", registrationStatus: "Caduco/Cancelado" },
    });
  });

  it("reexecução sem alteração não gera evento e reexecução com nova alteração real anexa 2º evento sem perder o 1º", () => {
    const afterFirstChange = mergeProductStateForIngestion({
      existing: BASE_EXISTING_PRODUCT,
      incoming: { ...BASE_INCOMING_PRODUCT, pmc18Cents: 3500 },
      runId: "run-A",
      sourceName: "CMED Nov/2026",
      competenceLabel: "2026-11-01",
      recordedAtIso: "2026-11-01T10:00:00.000Z",
    });
    expect(afterFirstChange.regulatoryHistory).toHaveLength(1);

    const stateAfterA: ExistingProductSnapshot = {
      ...BASE_EXISTING_PRODUCT,
      pmc18Cents: 3500,
      regulatoryHistory: afterFirstChange.regulatoryHistory,
    };

    // Reexecucao identica -> 0 eventos novos
    const identicalReplay = mergeProductStateForIngestion({
      existing: stateAfterA,
      incoming: { ...BASE_INCOMING_PRODUCT, pmc18Cents: 3500 },
      runId: "run-A-replay",
      sourceName: "CMED Nov/2026",
      competenceLabel: "2026-11-01",
      recordedAtIso: "2026-11-02T10:00:00.000Z",
    });
    expect(identicalReplay.changed).toBe(false);
    expect(identicalReplay.historyAppended).toBe(false);
    expect(identicalReplay.regulatoryHistory).toHaveLength(1);

    // Nova alteracao real -> anexa 2o evento preservando o 1o
    const afterSecondChange = mergeProductStateForIngestion({
      existing: stateAfterA,
      incoming: { ...BASE_INCOMING_PRODUCT, pmc18Cents: 3800 },
      runId: "run-B",
      sourceName: "CMED Dez/2026",
      competenceLabel: "2026-12-01",
      recordedAtIso: "2026-12-01T10:00:00.000Z",
    });
    expect(afterSecondChange.changed).toBe(true);
    expect(afterSecondChange.historyAppended).toBe(true);
    expect(afterSecondChange.regulatoryHistory).toHaveLength(2);
    expect(afterSecondChange.regulatoryHistory[0]?.runId).toBe("run-A");
    expect(afterSecondChange.regulatoryHistory[1]?.runId).toBe("run-B");
  });

  it("impede duplicação de histórico mesmo em replay acidental com mesmo runId e payload", () => {
    const first = mergeProductStateForIngestion({
      existing: BASE_EXISTING_PRODUCT,
      incoming: { ...BASE_INCOMING_PRODUCT, pmc18Cents: 3600 },
      runId: "run-dup-test",
      sourceName: "CMED",
      competenceLabel: "2026-11-01",
      recordedAtIso: "2026-11-01T10:00:00.000Z",
    });
    expect(first.regulatoryHistory).toHaveLength(1);

    // Simula snapshot antigo que ja contem o evento do mesmo runId
    const replayWithSameRunId = mergeProductStateForIngestion({
      existing: {
        ...BASE_EXISTING_PRODUCT,
        regulatoryHistory: first.regulatoryHistory,
      },
      incoming: { ...BASE_INCOMING_PRODUCT, pmc18Cents: 3600 },
      runId: "run-dup-test",
      sourceName: "CMED",
      competenceLabel: "2026-11-01",
      recordedAtIso: "2026-11-01T10:00:00.000Z",
    });
    expect(replayWithSameRunId.historyAppended).toBe(false);
    expect(replayWithSameRunId.regulatoryHistory).toHaveLength(1);
  });

  it("preserva null em referenceDate/competenceLabel quando a fonte não possui data conhecida e não transforma ausência (null->null) em evento", () => {
    const ingNoDate = mergeIngredientStateForIngestion({
      existing: {
        ...BASE_EXISTING_INGREDIENT,
        dcbCode: null,
        dcbName: null,
        identityClassification: "official_anvisa_name",
      },
      incoming: {
        ...BASE_INCOMING_INGREDIENT_NO_DCB,
        displayName: "Carvedilol Base",
      },
      hasDcbFile: false,
      runId: "run-no-date",
      sourceName: "Fonte sem data publicada",
      referenceDate: null,
      recordedAtIso: "2027-01-01T18:00:00.000Z",
    });
    expect(ingNoDate.nameHistory[0]?.referenceDate).toBeNull();

    const prodNoDate = mergeProductStateForIngestion({
      existing: {
        ...BASE_EXISTING_PRODUCT,
        registrationExpiresAt: null,
        dispensingRestriction: null,
        cmedCompetence: null,
      },
      incoming: {
        ...BASE_INCOMING_PRODUCT,
        registrationExpiresAt: null,
        dispensingRestriction: null,
        cmedCompetence: null,
        pf18Cents: 2600,
      },
      runId: "run-no-date-prod",
      sourceName: "Fonte sem competência",
      competenceLabel: null,
      recordedAtIso: "2027-01-01T18:00:00.000Z",
    });
    expect(prodNoDate.regulatoryHistory).toHaveLength(1);
    expect(prodNoDate.regulatoryHistory[0]?.competenceLabel).toBeNull();
    // Campos que continuaram null nao devem aparecer como alterados
    expect(prodNoDate.regulatoryHistory[0]?.changedFields).toEqual(["pf18Cents"]);
  });
});

// ============================================================================
// F-16 — QUARENTENA, TRAVAS DE AMBIENTE E STATUS DE FALHA
// ============================================================================
describe("Stage 12B — F-16: Guarda explícita de ambiente, quarentena inviolável e falhas parciais", () => {
  const VALID_DEV_URL =
    "postgresql://clinbase_app:secret@ep-dev-123.sa-east-1.aws.neon.tech/clinbase_dev?sslmode=require";

  it("aprova exclusivamente ambiente dev válido (CLINBASE_DB_ENV=dev, clinbase_dev, clinbase_app, sem pooler)", () => {
    const target = assertSafePharmacologyIngestionEnv({
      env: {
        CLINBASE_DB_ENV: "dev",
        NODE_ENV: "development",
        LOCAL_APP_DATABASE_URL: VALID_DEV_URL,
      },
    });
    expect(target.environment).toBe("dev");
    expect(target.database).toBe("clinbase_dev");
    expect(target.username).toBe("clinbase_app");
  });

  it("bloqueia configuração ausente sem fallback silencioso", () => {
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: { LOCAL_APP_DATABASE_URL: VALID_DEV_URL },
      }),
    ).toThrow(/CLINBASE_DB_ENV ausente/);

    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: { CLINBASE_DB_ENV: "dev" },
      }),
    ).toThrow(/LOCAL_APP_DATABASE_URL ausente/);
  });

  it("bloqueia ambientes incompatíveis, produção, pooler, banco incorreto ou role privilegiada", () => {
    // staging / production / NODE_ENV=production
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: { CLINBASE_DB_ENV: "staging", LOCAL_APP_DATABASE_URL: VALID_DEV_URL },
      }),
    ).toThrow(/não autorizado/);
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: { CLINBASE_DB_ENV: "production", LOCAL_APP_DATABASE_URL: VALID_DEV_URL },
      }),
    ).toThrow(/não autorizado/);
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: {
          CLINBASE_DB_ENV: "dev",
          NODE_ENV: "production",
          LOCAL_APP_DATABASE_URL: VALID_DEV_URL,
        },
      }),
    ).toThrow(/NODE_ENV=production/);

    // Pooler endpoint
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: {
          CLINBASE_DB_ENV: "dev",
          LOCAL_APP_DATABASE_URL:
            "postgresql://clinbase_app:s@ep-dev-123-pooler.sa-east-1.aws.neon.tech/clinbase_dev",
        },
      }),
    ).toThrow(/pooler/);

    // Marcador prod no banco/host
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: {
          CLINBASE_DB_ENV: "dev",
          LOCAL_APP_DATABASE_URL:
            "postgresql://clinbase_app:s@ep-prod-123.sa-east-1.aws.neon.tech/clinbase_dev",
        },
      }),
    ).toThrow(/marcador de produção/);

    // Banco errado
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: {
          CLINBASE_DB_ENV: "dev",
          LOCAL_APP_DATABASE_URL:
            "postgresql://clinbase_app:s@ep-dev-123.sa-east-1.aws.neon.tech/neondb",
        },
      }),
    ).toThrow(/banco alvo/);

    // Role privilegiada (neondb_owner / clinbase_migrator)
    expect(() =>
      assertSafePharmacologyIngestionEnv({
        env: {
          CLINBASE_DB_ENV: "dev",
          LOCAL_APP_DATABASE_URL:
            "postgresql://neondb_owner:s@ep-dev-123.sa-east-1.aws.neon.tech/clinbase_dev",
        },
      }),
    ).toThrow(/role 'neondb_owner' não permitida/);
  });

  it("assertConnectedDatabaseIdentity valida SELECT current_database(), current_user", async () => {
    const okExecutor = {
      execute: async () => ({
        rows: [{ db: "clinbase_dev", usr: "clinbase_app" }],
      }),
    };
    const identity = await assertConnectedDatabaseIdentity(okExecutor);
    expect(identity).toEqual({ db: "clinbase_dev", usr: "clinbase_app" });

    const wrongDbExecutor = {
      execute: async () => ({
        rows: [{ db: "clinbase_prod", usr: "clinbase_app" }],
      }),
    };
    await expect(assertConnectedDatabaseIdentity(wrongDbExecutor)).rejects.toThrow(
      /identidade real do banco conectado/,
    );
  });

  it("impede remoção automática da quarentena em reexecução", () => {
    const quarantinedProd: ExistingProductSnapshot = {
      ...BASE_EXISTING_PRODUCT,
      matchConfidence: "conflicting",
      quarantineStatus: "quarantined",
      quarantineReason: "Divergência documental pendente de revisão",
      quarantinedAt: new Date("2026-12-10T10:00:00.000Z"),
    };

    const merged = mergeProductStateForIngestion({
      existing: quarantinedProd,
      incoming: {
        ...BASE_INCOMING_PRODUCT,
        matchConfidence: "official_id_confirmed",
        quarantineStatus: "none",
        quarantineReason: null,
      },
      runId: "run-attempt-auto-release",
      sourceName: "CMED/ANVISA",
      competenceLabel: "2026-10-09",
      recordedAtIso: "2027-01-01T19:00:00.000Z",
    });

    expect(merged.quarantineStatus).toBe("quarantined");
    expect(merged.matchConfidence).toBe("conflicting");
    expect(merged.quarantineReason).toBe(
      "Divergência documental pendente de revisão",
    );
  });

  it("classifica corretamente falha parcial, execução interrompida, avisos e execução limpa", () => {
    expect(resolveIngestionRunStatus({ fatalError: true })).toBe("failed");
    expect(resolveIngestionRunStatus({ abortedCritical: true })).toBe("failed");
    expect(resolveIngestionRunStatus({ failedChunks: 2 })).toBe("partial_failure");
    expect(resolveIngestionRunStatus({ conflictingCount: 1 })).toBe(
      "completed_with_warnings",
    );
    expect(resolveIngestionRunStatus({ rejectedCount: 3 })).toBe(
      "completed_with_warnings",
    );
    expect(resolveIngestionRunStatus({ dcbDivergencesCount: 1 })).toBe(
      "completed_with_warnings",
    );
    expect(
      resolveIngestionRunStatus({
        abortedCritical: false,
        fatalError: false,
        failedChunks: 0,
        conflictingCount: 0,
        rejectedCount: 0,
        dcbDivergencesCount: 0,
      }),
    ).toBe("completed");
  });

  it("verifica estaticamente que todos os scripts de ingestão/seed farmacológica usam guarda de ambiente e quarentena", () => {
    const scriptsDir = path.resolve(process.cwd(), "scripts", "pharmacology");
    const national = fs.readFileSync(
      path.join(scriptsDir, "ingest-national-br.ts"),
      "utf8",
    );
    const official = fs.readFileSync(
      path.join(scriptsDir, "ingest-official-br.ts"),
      "utf8",
    );
    const monographs = fs.readFileSync(
      path.join(scriptsDir, "seed-icfer-monographs.ts"),
      "utf8",
    );

    for (const src of [national, official, monographs]) {
      expect(src).toContain("assertSafePharmacologyIngestionEnv");
      expect(src).toContain("assertConnectedDatabaseIdentity");
    }

    // F-16: ingest-official-br.ts agora popula quarentena explicitamente
    expect(official).toContain("quarantineStatus: prod.quarantineStatus");
    expect(official).toContain("quarantineReason: prod.quarantineReason");
    expect(official).toContain("quarantinedAt:");

    // F-02 & F-16: ingest-national-br.ts protege matchConfidence, quarentena, DCB e falha fatal
    expect(national).toContain("mergeIngredientStateForIngestion");
    expect(national).toContain("mergeProductStateForIngestion");
    expect(national).toContain("IN ('resolved_confirmed', 'resolved_rejected')");
    expect(national).toContain("INGESTION_INTERRUPTED_FATAL");
  });
});
