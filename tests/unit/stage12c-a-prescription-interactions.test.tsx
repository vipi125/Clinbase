import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { getTableConfig } from "drizzle-orm/pg-core";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import { activeIngredients } from "@/db/schema";
import {
  buildPharmacologicalComposition,
  evaluatePrescriptionInteractions,
  inferInteractionRuleStructure,
  type InteractionRuleRecord,
  type PrescriptionMatcherItem,
} from "@/services/pharmacology/interaction-matcher";
import { getPharmacologyDetailBySlug } from "@/services/pharmacology/pharmacology-service";
import { PrescriptionBuilderClient } from "@/components/prescriptions/PrescriptionBuilderClient";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const PUBLISHED_IECA_ARNI_FORWARD: InteractionRuleRecord = {
  id: "rule-ieca-arni-fwd",
  dedupKey: "inter:enalapril:sacubitril-valsartana",
  activeIngredientAId: "3300f4f6-40db-426a-96c0-f82a19a90372",
  activeIngredientBId: "97a79d00-79ca-491f-8c05-45e1be7f6141",
  sourceIngredientSlug: "maleato-de-enalapril",
  sourceIngredientName: "Maleato de Enalapril",
  interactingSubstanceName: "Sacubitril + Valsartana",
  severity: "contraindicated",
  evidenceLevel: "confirmed",
  mechanism: "Acúmulo sinérgico de bradicinina por inibição simultânea de ECA e neprilisina.",
  clinicalEffect: "Risco grave de angioedema potencialmente fatal.",
  management: "Contraindicado. Respeitar washout obrigatório mínimo de 36 horas.",
  populationContext: "ICFEr e troca entre IECA e ARNI",
  sourceCitation: "ESC 2021 Heart Failure Guidelines",
  sourceLocation: "Section 5.3.2 & Table 8",
  editorialStatus: "published",
};

const PUBLISHED_IECA_ARNI_REVERSE: InteractionRuleRecord = {
  id: "rule-ieca-arni-rev",
  dedupKey: "inter:sacubitril-valsartana:enalapril",
  activeIngredientAId: "97a79d00-79ca-491f-8c05-45e1be7f6141",
  activeIngredientBId: "3300f4f6-40db-426a-96c0-f82a19a90372",
  sourceIngredientSlug: "sacubitril-valsartana-sodica-hidratada",
  sourceIngredientName: "Sacubitril Valsartana Sódica Hidratada",
  interactingSubstanceName: "Maleato de Enalapril (e demais IECA)",
  severity: "contraindicated",
  evidenceLevel: "confirmed",
  mechanism: "Acúmulo sinérgico de bradicinina por inibição simultânea de neprilisina e ECA.",
  clinicalEffect: "Risco grave de angioedema.",
  management: "Washout obrigatório mínimo de 36 horas antes/após IECA.",
  populationContext: "ICFEr",
  sourceCitation: "ESC 2021 Heart Failure Guidelines",
  sourceLocation: "Section 5.3.2",
  editorialStatus: "published",
};

const PUBLISHED_IECA_NSAID: InteractionRuleRecord = {
  id: "rule-ieca-nsaid",
  dedupKey: "inter:enalapril:aines-triple-whammy",
  activeIngredientAId: "3300f4f6-40db-426a-96c0-f82a19a90372",
  activeIngredientBId: null,
  sourceIngredientSlug: "maleato-de-enalapril",
  sourceIngredientName: "Maleato de Enalapril",
  interactingSubstanceName:
    "Anti-inflamatórios não esteroides — AINEs (ex.: ibuprofeno, diclofenaco, naproxeno)",
  severity: "major",
  evidenceLevel: "confirmed",
  mechanism: "Vasoconstrição aferente (AINE) + vasodilatação eferente (IECA).",
  clinicalEffect: "Queda abrupta da TFG, lesão renal aguda e hipercalemia.",
  management: "Evitar AINEs em usuários de IECA/ICFEr.",
  populationContext: "ICFEr, DRC e idosos",
  sourceCitation: "ESC 2021 Table 10",
  sourceLocation: "Table 10",
  editorialStatus: "published",
};

const PUBLISHED_CARVEDILOL_VERAPAMIL_DILTIAZEM: InteractionRuleRecord = {
  id: "rule-carv-bcc",
  dedupKey: "inter:carvedilol:verapamil-diltiazem",
  activeIngredientAId: "a10868a0-e37c-461e-86cd-eca6266ad8cf",
  activeIngredientBId: null,
  sourceIngredientSlug: "carvedilol",
  sourceIngredientName: "Carvedilol",
  interactingSubstanceName:
    "Bloqueadores de canais de cálcio não di-hidropiridínicos (Verapamil / Diltiazem)",
  severity: "major",
  evidenceLevel: "confirmed",
  mechanism: "Efeito cronotrópico/dromotrópico/inotrópico negativo aditivo.",
  clinicalEffect: "Bradicardia grave, bloqueio AV e descompensação de ICFEr.",
  management: "Contraindicados na ICFEr; evitar associação.",
  populationContext: "ICFEr",
  sourceCitation: "ESC 2021 Table 10",
  sourceLocation: "Table 10",
  editorialStatus: "published",
};

const PUBLISHED_FUROSEMIDA_DIGOXINA: InteractionRuleRecord = {
  id: "rule-furo-dig",
  dedupKey: "inter:furosemida:digoxina",
  activeIngredientAId: "3bf8cbd0-2adf-4f20-9563-e8e183b17a23",
  activeIngredientBId: "1d55933c-037f-4ee7-97ba-b91f751c93fd",
  sourceIngredientSlug: "furosemida",
  sourceIngredientName: "Furosemida",
  interactingSubstanceName: "Digoxina",
  severity: "major",
  evidenceLevel: "confirmed",
  mechanism: "Hipocalemia e hipomagnesemia induzidas por diurético de alça.",
  clinicalEffect: "Toxicidade digitálica e arritmias ventriculares.",
  management: "Monitorar K+ e Mg2+; manter K+ >= 4,0 mEq/L.",
  populationContext: "ICFEr",
  sourceCitation: "ESC 2021",
  sourceLocation: "Section 5.3.5",
  editorialStatus: "published",
};

function makeProduct(overrides: Record<string, unknown> = {}) {
  return {
    id: "prod-1",
    commercialName: "PRODUTO OFICIAL",
    productType: "Genérico",
    holderName: "LAB EXEMPLO",
    holderCnpj: null,
    anvisaRegistration9: "100330066",
    anvisaRegistration13: "1003300660081",
    ggremCode: "50001",
    ean1: null,
    registrationStatus: "Ativo",
    registrationExpiresAt: null,
    therapeuticClass: "C09",
    presentationRaw: "10 MG COM CT BL X 30",
    concentrationText: "10 MG",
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
    ...overrides,
  };
}

function makeDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: "ai-default",
    slug: "default",
    displayName: "Default",
    dcbName: null,
    dcbCode: null,
    synonyms: [],
    therapeuticClasses: [],
    isCombination: false,
    isHighRiskMedication: false,
    highRiskCategory: null,
    matchConfidence: "official_id_confirmed",
    identityClassification: "official_anvisa_name",
    identitySourceVersion: "ANVISA",
    clinicalReviewStatus: "unreviewed_regulatory_only",
    sourceProvenance: null,
    hasPublishedClinicalMonograph: false,
    monograph: null,
    products: [makeProduct()],
    renameEntries: [],
    dosages: [],
    susAccess: [],
    interactions: [],
    relatedChapters: [],
    bularioAccessNote: "Bula",
    ...overrides,
  };
}

// ============================================================================
// CENÁRIOS A–I e L — MOTOR DETERMINÍSTICO DE COMPOSIÇÃO E INTERAÇÕES
// ============================================================================
describe("Stage 12C-A — F-14 & F-17: Composição estruturada e matcher de interações", () => {
  it("A & B: detecta IECA × ARNI (washout 36h) para todos os 7 IECAs monofármacos reais do catálogo", () => {
    const iecaMonodrugs: readonly [string, string, string][] = [
      ["3300f4f6-40db-426a-96c0-f82a19a90372", "maleato-de-enalapril", "Maleato de Enalapril"],
      ["77011e84-dd84-4bfc-99c4-6bc8aa24d893", "captopril", "Captopril"],
      ["6c14bc43-077d-40a0-ba37-e7fb4edd8aa3", "ramipril", "Ramipril"],
      ["9ce2bdc5-438f-4791-858b-bb877d09dd4a", "lisinopril", "Lisinopril"],
      ["aa5a0685-8ba9-4a6e-9784-370cc9b57623", "lisinopril-di-hidratado", "Lisinopril Di-hidratado"],
      ["575f0400-cb42-451d-be51-c4ae45e6906c", "perindopril", "Perindopril"],
      ["2a409e21-9067-4830-aadc-8793e671f01c", "cloridrato-de-benazepril", "Cloridrato de Benazepril"],
    ];

    const arniItem: PrescriptionMatcherItem = {
      localId: "item-arni",
      activeIngredientId: "97a79d00-79ca-491f-8c05-45e1be7f6141",
      ingredientSlug: "sacubitril-valsartana-sodica-hidratada",
      activeIngredientName: "Sacubitril Valsartana Sódica Hidratada",
    };

    for (const [id, slug, name] of iecaMonodrugs) {
      const comp = buildPharmacologicalComposition({
        activeIngredientId: id,
        ingredientSlug: slug,
        displayName: name,
      });
      expect(comp.pharmacologicalClasses).toContain("ACE_INHIBITOR");

      const evalRes = evaluatePrescriptionInteractions(
        [
          {
            localId: `item-${slug}`,
            activeIngredientId: id,
            ingredientSlug: slug,
            activeIngredientName: name,
          },
          arniItem,
        ],
        [PUBLISHED_IECA_ARNI_REVERSE],
      );

      expect(evalRes.status).toBe("confirmed_interactions_found");
      expect(evalRes.confirmedInteractions).toHaveLength(1);
      expect(evalRes.confirmedInteractions[0]?.severity).toBe("contraindicated");
      expect(evalRes.confirmedInteractions[0]?.management).toMatch(/36 horas/i);
      expect(evalRes.confirmedInteractions[0]?.sourceCitation).toBe(
        "ESC 2021 Heart Failure Guidelines",
      );
    }
  });

  it("C: detecta IECA × ARNI em todas as 8 associações fixas contendo IECA identificadas no banco", () => {
    const fixedCombos: readonly [string, string][] = [
      ["maleato-de-enalapril-hidroclorotiazida", "Maleato de Enalapril + Hidroclorotiazida"],
      ["besilato-de-anlodipino-ramipril", "Besilato de Anlodipino + Ramipril"],
      ["hidroclorotiazida-ramipril", "Hidroclorotiazida + Ramipril"],
      ["indapamida-perindopril", "Indapamida + Perindopril"],
      ["indapamida-perindopril-arginina", "Indapamida + Perindopril Arginina"],
      ["besilato-de-anlodipino-perindopril-arginina", "Besilato de Anlodipino + Perindopril Arginina"],
      [
        "besilato-de-anlodipino-indapamida-perindopril-arginina",
        "Besilato de Anlodipino + Indapamida + Perindopril Arginina",
      ],
      [
        "besilato-de-anlodipino-cloridrato-de-benazepril",
        "Besilato de Anlodipino + Cloridrato de Benazepril",
      ],
    ];

    const arniAliasItem: PrescriptionMatcherItem = {
      localId: "item-arni-alias",
      activeIngredientId: "03f9ab5f-4c38-4d6a-a01d-ff59acfb216e",
      ingredientSlug: "valsartana-sacubitril",
      activeIngredientName: "Valsartana + Sacubitril",
      isCombination: true,
    };

    for (const [slug, name] of fixedCombos) {
      const comp = buildPharmacologicalComposition({
        ingredientSlug: slug,
        displayName: name,
        isCombination: true,
      });
      expect(comp.isCombination).toBe(true);
      expect(comp.pharmacologicalClasses).toContain("ACE_INHIBITOR");

      const evalRes = evaluatePrescriptionInteractions(
        [
          {
            localId: `combo-${slug}`,
            ingredientSlug: slug,
            activeIngredientName: name,
            isCombination: true,
          },
          arniAliasItem,
        ],
        [PUBLISHED_IECA_ARNI_REVERSE],
      );

      expect(evalRes.status).toBe("confirmed_interactions_found");
      expect(evalRes.confirmedInteractions).toHaveLength(1);
      expect(evalRes.confirmedInteractions[0]?.severity).toBe("contraindicated");
    }
  });

  it("D & E: reconhece ambos os registros ARNI e ordem invertida de componentes", () => {
    const arni1 = buildPharmacologicalComposition({
      activeIngredientId: "97a79d00-79ca-491f-8c05-45e1be7f6141",
      ingredientSlug: "sacubitril-valsartana-sodica-hidratada",
      displayName: "Sacubitril Valsartana Sódica Hidratada",
    });
    const arni2 = buildPharmacologicalComposition({
      activeIngredientId: "03f9ab5f-4c38-4d6a-a01d-ff59acfb216e",
      ingredientSlug: "valsartana-sacubitril",
      displayName: "Valsartana + Sacubitril",
      isCombination: true,
    });
    const arni3 = buildPharmacologicalComposition({
      ingredientSlug: "sacubitril-valsartana",
      displayName: "Sacubitril + Valsartana",
      isCombination: true,
    });

    for (const c of [arni1, arni2, arni3]) {
      expect(c.activeMoieties).toEqual(["sacubitril", "valsartana"]);
      expect(c.pharmacologicalClasses).toContain("ARNI");
      expect(c.pharmacologicalClasses).not.toContain("ARB");
      expect(c.validatedAliases).toContain("sacubitril+valsartana");
    }

    // Ordem invertida na associacao com IECA
    const invertedCombo = buildPharmacologicalComposition({
      displayName: "Hidroclorotiazida + Maleato de Enalapril",
      isCombination: true,
    });
    expect(invertedCombo.activeMoieties).toEqual(["enalapril", "hidroclorotiazida"]);
    expect(invertedCombo.pharmacologicalClasses).toContain("ACE_INHIBITOR");
  });

  it("F: BRA isolado (Valsartana, Losartana, Valsartana + HCTZ) NUNCA é confundido com ARNI", () => {
    const arbCases: readonly string[] = [
      "Valsartana",
      "Losartana Potássica",
      "Valsartana + Hidroclorotiazida",
      "Candesartana Cilexetila",
    ];

    for (const name of arbCases) {
      const comp = buildPharmacologicalComposition({ displayName: name });
      expect(comp.pharmacologicalClasses).toContain("ARB");
      expect(comp.pharmacologicalClasses).not.toContain("ARNI");

      // Contra a regra especifica IECA x ARNI (washout 36h), BRA isolado NAO deve disparar
      const evalRes = evaluatePrescriptionInteractions(
        [
          {
            localId: "ieca-1",
            activeIngredientId: "3300f4f6-40db-426a-96c0-f82a19a90372",
            ingredientSlug: "maleato-de-enalapril",
            activeIngredientName: "Maleato de Enalapril",
          },
          {
            localId: "arb-1",
            ingredientSlug: name.toLowerCase().replace(/\s+/g, "-"),
            activeIngredientName: name,
          },
        ],
        [PUBLISHED_IECA_ARNI_FORWARD, PUBLISHED_IECA_ARNI_REVERSE],
      );

      expect(evalRes.confirmedInteractions).toHaveLength(0);
      expect(evalRes.status).toBe("no_registered_interaction");
    }
  });

  it("G: elimina falsos positivos por sais compartilhados (cloridrato, maleato, sulfato)", () => {
    const res1 = evaluatePrescriptionInteractions(
      [
        {
          localId: "a",
          ingredientSlug: "cloridrato-de-sertralina",
          activeIngredientName: "Cloridrato de Sertralina",
        },
        {
          localId: "b",
          ingredientSlug: "cloridrato-de-metformina",
          activeIngredientName: "Cloridrato de Metformina",
        },
      ],
      [
        PUBLISHED_IECA_ARNI_FORWARD,
        PUBLISHED_IECA_ARNI_REVERSE,
        PUBLISHED_CARVEDILOL_VERAPAMIL_DILTIAZEM,
        PUBLISHED_IECA_NSAID,
        PUBLISHED_FUROSEMIDA_DIGOXINA,
      ],
    );
    expect(res1.confirmedInteractions).toHaveLength(0);

    // Maleato de Dexclorfeniramina (anti-histaminico) + Sacubitril/Valsartana -> NAO e IECA!
    const res2 = evaluatePrescriptionInteractions(
      [
        {
          localId: "c",
          ingredientSlug: "maleato-de-dexclorfeniramina",
          activeIngredientName: "Maleato de Dexclorfeniramina",
        },
        {
          localId: "d",
          activeIngredientId: "97a79d00-79ca-491f-8c05-45e1be7f6141",
          ingredientSlug: "sacubitril-valsartana-sodica-hidratada",
          activeIngredientName: "Sacubitril Valsartana Sódica Hidratada",
        },
      ],
      [PUBLISHED_IECA_ARNI_FORWARD, PUBLISHED_IECA_ARNI_REVERSE],
    );
    expect(res2.confirmedInteractions).toHaveLength(0);
    expect(res2.status).toBe("no_registered_interaction");
  });

  it("H: bloqueia absolutamente interações draft, pending e rejected de aparecerem como confirmadas", () => {
    const draftRule: InteractionRuleRecord = {
      ...PUBLISHED_IECA_ARNI_REVERSE,
      id: "rule-draft",
      editorialStatus: "draft",
    };
    const pendingRule: InteractionRuleRecord = {
      ...PUBLISHED_IECA_ARNI_FORWARD,
      id: "rule-pending",
      editorialStatus: "in_review",
    };
    const rejectedRule: InteractionRuleRecord = {
      ...PUBLISHED_IECA_ARNI_FORWARD,
      id: "rule-rejected",
      editorialStatus: "rejected",
    };

    const evalRes = evaluatePrescriptionInteractions(
      [
        {
          localId: "i1",
          activeIngredientId: "3300f4f6-40db-426a-96c0-f82a19a90372",
          ingredientSlug: "maleato-de-enalapril",
          activeIngredientName: "Maleato de Enalapril",
        },
        {
          localId: "i2",
          activeIngredientId: "97a79d00-79ca-491f-8c05-45e1be7f6141",
          ingredientSlug: "sacubitril-valsartana-sodica-hidratada",
          activeIngredientName: "Sacubitril Valsartana Sódica Hidratada",
        },
      ],
      [draftRule, pendingRule, rejectedRule],
    );

    expect(evalRes.confirmedInteractions).toHaveLength(0);
    expect(evalRes.status).toBe("unvalidated_candidates_only");
    expect(evalRes.unvalidatedInteractions).toHaveLength(1);
  });

  it("I & L: funciona nos dois sentidos (A×B e B×A), sem duplicar alertas mesmo com regras bidirecionais no banco", () => {
    const enalapril: PrescriptionMatcherItem = {
      localId: "rx-1",
      activeIngredientId: "3300f4f6-40db-426a-96c0-f82a19a90372",
      ingredientSlug: "maleato-de-enalapril",
      activeIngredientName: "Maleato de Enalapril",
    };
    const arni: PrescriptionMatcherItem = {
      localId: "rx-2",
      activeIngredientId: "97a79d00-79ca-491f-8c05-45e1be7f6141",
      ingredientSlug: "sacubitril-valsartana-sodica-hidratada",
      activeIngredientName: "Sacubitril Valsartana Sódica Hidratada",
    };

    const ab = evaluatePrescriptionInteractions(
      [enalapril, arni],
      [PUBLISHED_IECA_ARNI_FORWARD, PUBLISHED_IECA_ARNI_REVERSE],
    );
    const ba = evaluatePrescriptionInteractions(
      [arni, enalapril],
      [PUBLISHED_IECA_ARNI_FORWARD, PUBLISHED_IECA_ARNI_REVERSE],
    );

    expect(ab.confirmedInteractions).toHaveLength(1);
    expect(ba.confirmedInteractions).toHaveLength(1);
  });

  it("classifica corretamente escopo dos 4 registros especiais (par digoxina, grupo verapamil/diltiazem, classe AINEs) e detecta quando publicados", () => {
    expect(
      inferInteractionRuleStructure({
        dedupKey: "inter:furosemida:digoxina",
        activeIngredientBId: "1d55933c-037f-4ee7-97ba-b91f751c93fd",
        interactingSubstanceName: "Digoxina",
      }).interactionScope,
    ).toBe("ingredient_pair");

    expect(
      inferInteractionRuleStructure({
        dedupKey: "inter:carvedilol:verapamil-diltiazem",
        activeIngredientBId: null,
        interactingSubstanceName: "Verapamil / Diltiazem",
      }),
    ).toMatchObject({
      interactionScope: "pharmacological_group",
      targetClassKey: "NON_DHP_CCB",
    });

    expect(
      inferInteractionRuleStructure({
        dedupKey: "inter:enalapril:aines-triple-whammy",
        activeIngredientBId: null,
        sourceIngredientName: "Maleato de Enalapril",
        interactingSubstanceName: "Anti-inflamatórios não esteroides — AINEs",
      }),
    ).toMatchObject({
      interactionScope: "pharmacological_class",
      sourceClassKey: "ACE_INHIBITOR",
      targetClassKey: "SYSTEMIC_NSAID",
    });

    // Furosemida + Digoxina (Nivel 1 por activeIngredientBId)
    const digRes = evaluatePrescriptionInteractions(
      [
        {
          localId: "f1",
          activeIngredientId: "3bf8cbd0-2adf-4f20-9563-e8e183b17a23",
          ingredientSlug: "furosemida",
          activeIngredientName: "Furosemida",
        },
        {
          localId: "d1",
          activeIngredientId: "1d55933c-037f-4ee7-97ba-b91f751c93fd",
          ingredientSlug: "digoxina",
          activeIngredientName: "Digoxina",
        },
      ],
      [PUBLISHED_FUROSEMIDA_DIGOXINA],
    );
    expect(digRes.confirmedInteractions).toHaveLength(1);
    expect(digRes.confirmedInteractions[0]?.matchLevel).toBe("level_1_structured_id");

    // Carvedilol + Cloridrato de Diltiazem (Nivel 3 grupo NON_DHP_CCB)
    const diltRes = evaluatePrescriptionInteractions(
      [
        {
          localId: "c1",
          activeIngredientId: "a10868a0-e37c-461e-86cd-eca6266ad8cf",
          ingredientSlug: "carvedilol",
          activeIngredientName: "Carvedilol",
        },
        {
          localId: "b1",
          activeIngredientId: "c6f313ac-5cee-41ad-8921-e082657a15ae",
          ingredientSlug: "cloridrato-de-diltiazem",
          activeIngredientName: "Cloridrato de Diltiazem",
        },
      ],
      [PUBLISHED_CARVEDILOL_VERAPAMIL_DILTIAZEM],
    );
    expect(diltRes.confirmedInteractions).toHaveLength(1);
    expect(diltRes.confirmedInteractions[0]?.matchLevel).toBe("level_3_editorial_class_rule");

    // Captopril + Diclofenaco Sódico (Nivel 3 classe ACE_INHIBITOR x SYSTEMIC_NSAID)
    const nsaidRes = evaluatePrescriptionInteractions(
      [
        {
          localId: "cap1",
          activeIngredientId: "77011e84-dd84-4bfc-99c4-6bc8aa24d893",
          ingredientSlug: "captopril",
          activeIngredientName: "Captopril",
        },
        {
          localId: "dic1",
          activeIngredientId: "d195bcb3-45ef-42ec-942c-70129fad909e",
          ingredientSlug: "diclofenaco-sodico",
          activeIngredientName: "Diclofenaco Sódico",
        },
      ],
      [PUBLISHED_IECA_NSAID],
    );
    expect(nsaidRes.confirmedInteractions).toHaveLength(1);
    expect(nsaidRes.confirmedInteractions[0]?.matchedClasses).toEqual([
      "ACE_INHIBITOR",
      "SYSTEMIC_NSAID",
    ]);
  });
});

// ============================================================================
// CENÁRIOS I (SERVIÇO), J, K, L, M — INTEGRAÇÃO SERVIÇO + UI + ZERO PHI
// ============================================================================
describe("Stage 12C-A — Integração serviço + UI (/prescricoes) + Zero PHI", () => {
  it("serviço getPharmacologyDetailBySlug consulta interações publicadas mesmo para IECA sem medication_id (ex.: captopril), mantendo filtro published para anon", async () => {
    const captoprilRow = {
      id: "77011e84-dd84-4bfc-99c4-6bc8aa24d893",
      slug: "captopril",
      normalized_name: "captopril",
      display_name: "Captopril",
      dcb_name: null,
      dcb_code: null,
      synonyms: [],
      therapeutic_classes: ["C09A - IECA"],
      is_combination: false,
      is_high_risk_medication: false,
      high_risk_category: null,
      medication_id: null,
      match_confidence: "official_id_confirmed",
      identity_classification: "official_rename_name",
      identity_verification_method: null,
      identity_source_version: "RENAME 2024",
      identity_verified_at: null,
      name_history: [],
      specialty_tags: [],
      clinical_review_status: "unreviewed_regulatory_only",
      ingestion_run_id: null,
      source_provenance: null,
      is_active: true,
      created_at: new Date(),
      updated_at: new Date(),
    };
    const captoprilTuple = getTableConfig(activeIngredients).columns.map(
      (col) => captoprilRow[col.name as keyof typeof captoprilRow] ?? null,
    );

    const capturedQueries: { text: string; values: readonly unknown[] }[] = [];
    const spyClient: PgClientLike = {
      async connect() {},
      async end() {},
      async query(q: string | PgQueryConfigLike, values?: readonly unknown[]) {
        const text = typeof q === "string" ? q : q.text;
        const vals = values ?? (typeof q === "string" ? [] : (q.values ?? []));
        capturedQueries.push({ text, values: vals });
        if (text.includes('from "active_ingredients"')) {
          return { rows: [captoprilTuple] };
        }
        return { rows: [] };
      },
    };

    const res = await getPharmacologyDetailBySlug(ANONYMOUS_ACTOR, "captopril", {
      env: {
        HYPERDRIVE: {
          connectionString: "postgresql://clinbase_app@hyperdrive.local/clinbase_dev",
        },
      },
      clientFactory: () => spyClient,
    });

    expect(res.status).toBe("ok");
    const interQuery = capturedQueries.find((q) =>
      q.text.includes('from "medication_interactions"'),
    );
    expect(interQuery).toBeDefined();
    expect(interQuery?.text).toContain('"medication_interactions"."editorial_status" = ');
    expect(interQuery?.values).toContain("published");

    // Editorial tambem consegue consultar sem quebrar
    const admin = createServerVerifiedActorContext({
      actorId: "admin-1",
      role: "admin",
    });
    const adminRes = await getPharmacologyDetailBySlug(admin, "captopril", {
      env: {
        HYPERDRIVE: {
          connectionString: "postgresql://clinbase_app@hyperdrive.local/clinbase_dev",
        },
      },
      clientFactory: () => spyClient,
    });
    expect(adminRes.status).toBe("ok");
  });

  it("J, K, L & M: inicialização via ?medicamento=, adição de 2º item (Maleato de Enalapril), edição de item e zero PHI", async () => {
    const arniDetail = makeDetail({
      id: "97a79d00-79ca-491f-8c05-45e1be7f6141",
      slug: "sacubitril-valsartana-sodica-hidratada",
      displayName: "Sacubitril Valsartana Sódica Hidratada",
      products: [
        makeProduct({
          id: "prod-arni",
          commercialName: "ENTRESTO",
          presentationRaw: "49/51 MG COM REV CT BL X 60",
        }),
      ],
      interactions: [PUBLISHED_IECA_ARNI_REVERSE],
    });

    const enalaprilDetail = makeDetail({
      id: "3300f4f6-40db-426a-96c0-f82a19a90372",
      slug: "maleato-de-enalapril",
      displayName: "Maleato de Enalapril",
      products: [
        makeProduct({
          id: "prod-ena",
          commercialName: "RENITEC",
          presentationRaw: "10 MG COM CT BL X 30",
        }),
      ],
      interactions: [PUBLISHED_IECA_ARNI_FORWARD],
    });

    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      // M: Zero PHI — somente requisicoes GET de leitura de catalogo
      expect((init?.method ?? "GET").toUpperCase()).toBe("GET");

      if (url.includes("/api/pharmacology/search")) {
        return {
          ok: true,
          json: async () => ({
            status: "ok",
            items: [
              {
                id: enalaprilDetail.id,
                slug: enalaprilDetail.slug,
                displayName: enalaprilDetail.displayName,
                sampleCommercialNames: ["RENITEC"],
                presentationsCount: 1,
              },
            ],
          }),
        };
      }
      if (url.includes("sacubitril-valsartana-sodica-hidratada")) {
        return {
          ok: true,
          json: async () => ({ status: "ok", detail: arniDetail }),
        };
      }
      if (url.includes("maleato-de-enalapril")) {
        return {
          ok: true,
          json: async () => ({ status: "ok", detail: enalaprilDetail }),
        };
      }
      return { ok: false, json: async () => ({ status: "not_found" }) };
    });

    vi.stubGlobal("fetch", fetchMock);

    // J: Inicializa com ?medicamento=sacubitril-valsartana-sodica-hidratada
    render(
      <PrescriptionBuilderClient initialIngredientSlug="sacubitril-valsartana-sodica-hidratada" />,
    );

    await waitFor(() => {
      expect(screen.getByText("Sacubitril Valsartana Sódica Hidratada")).toBeInTheDocument();
    });

    // Adiciona 1o item (ARNI)
    fireEvent.change(screen.getByLabelText(/Apresentação oficial confirmada/i), {
      target: { value: "prod-arni" },
    });
    fireEvent.change(screen.getByLabelText(/^Dose/i), { target: { value: "49/51" } });
    fireEvent.change(screen.getByLabelText(/^Via/i), { target: { value: "Oral" } });
    fireEvent.change(screen.getByLabelText(/^Frequência/i), {
      target: { value: "12/12h" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Adicionar à prescrição/i }));

    // Busca e adiciona 2o item (Maleato de Enalapril)
    fireEvent.change(screen.getByLabelText(/Pesquisar medicamento para prescrição/i), {
      target: { value: "enalapril" },
    });
    await waitFor(() => {
      expect(screen.getByText("Maleato de Enalapril")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: /Maleato de Enalapril/i }));

    await waitFor(() => {
      expect(screen.getByText(/RENITEC/i)).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText(/Apresentação oficial confirmada/i), {
      target: { value: "prod-ena" },
    });
    fireEvent.change(screen.getByLabelText(/^Dose/i), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText(/^Via/i), { target: { value: "Oral" } });
    fireEvent.change(screen.getByLabelText(/^Frequência/i), {
      target: { value: "12/12h" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Adicionar à prescrição/i }));

    // Deve detectar EXATAMENTE 1 alerta publicado (sem duplicar!) com washout 36h
    await waitFor(() => {
      expect(
        screen.getByText(/Alertas de interação clinicamente confirmados e publicados \(1\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/36 horas/i)).toBeInTheDocument();

    // K: Edita o 2o item existente e salva — alerta permanece unico e apresentacao ressincronizada
    const editButtons = screen.getAllByRole("button", { name: /^Editar$/i });
    fireEvent.click(editButtons[1]!);
    fireEvent.change(screen.getByLabelText(/^Dose/i), { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: /Salvar alterações do item/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Alertas de interação clinicamente confirmados e publicados \(1\)/i),
      ).toBeInTheDocument();
    });
    expect(screen.getByText(/20\s*·\s*Via\s*Oral/i)).toBeInTheDocument();
  });

  it("H (UI): interação em draft nunca aparece como confirmada na interface de prescrição", async () => {
    const arniDraftOnly = makeDetail({
      id: "97a79d00-79ca-491f-8c05-45e1be7f6141",
      slug: "sacubitril-valsartana-sodica-hidratada",
      displayName: "Sacubitril Valsartana Sódica Hidratada",
      products: [makeProduct({ id: "prod-a", commercialName: "ENTRESTO" })],
      interactions: [{ ...PUBLISHED_IECA_ARNI_REVERSE, editorialStatus: "draft" }],
    });
    const captoprilDetail = makeDetail({
      id: "77011e84-dd84-4bfc-99c4-6bc8aa24d893",
      slug: "captopril",
      displayName: "Captopril",
      products: [makeProduct({ id: "prod-c", commercialName: "CAPOTEN" })],
      interactions: [],
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url.includes("/api/pharmacology/search")) {
          return {
            ok: true,
            json: async () => ({
              status: "ok",
              items: [
                {
                  id: captoprilDetail.id,
                  slug: captoprilDetail.slug,
                  displayName: captoprilDetail.displayName,
                  sampleCommercialNames: ["CAPOTEN"],
                  presentationsCount: 1,
                },
              ],
            }),
          };
        }
        if (url.includes("sacubitril")) {
          return { ok: true, json: async () => ({ status: "ok", detail: arniDraftOnly }) };
        }
        return { ok: true, json: async () => ({ status: "ok", detail: captoprilDetail }) };
      }),
    );

    render(
      <PrescriptionBuilderClient initialIngredientSlug="sacubitril-valsartana-sodica-hidratada" />,
    );
    await waitFor(() => {
      expect(screen.getByText("Sacubitril Valsartana Sódica Hidratada")).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Apresentação oficial confirmada/i), {
      target: { value: "prod-a" },
    });
    fireEvent.change(screen.getByLabelText(/^Dose/i), { target: { value: "49/51" } });
    fireEvent.change(screen.getByLabelText(/^Via/i), { target: { value: "Oral" } });
    fireEvent.change(screen.getByLabelText(/^Frequência/i), { target: { value: "12/12h" } });
    fireEvent.click(screen.getByRole("button", { name: /Adicionar à prescrição/i }));

    fireEvent.change(screen.getByLabelText(/Pesquisar medicamento para prescrição/i), {
      target: { value: "captopril" },
    });
    await waitFor(() => expect(screen.getByText("Captopril")).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: /Captopril/i }));

    await waitFor(() => expect(screen.getByText(/CAPOTEN/i)).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText(/Apresentação oficial confirmada/i), {
      target: { value: "prod-c" },
    });
    fireEvent.change(screen.getByLabelText(/^Dose/i), { target: { value: "25" } });
    fireEvent.change(screen.getByLabelText(/^Via/i), { target: { value: "Oral" } });
    fireEvent.change(screen.getByLabelText(/^Frequência/i), { target: { value: "8/8h" } });
    fireEvent.click(screen.getByRole("button", { name: /Adicionar à prescrição/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Possível interação ainda não validada/i),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByText(/Alertas de interação clinicamente confirmados e publicados/i),
    ).not.toBeInTheDocument();
  });

  it("N: garante estaticamente ausência de split(' ')[0] em PrescriptionBuilderClient e correção dos 7 source_id em seed-icfer-monographs", () => {
    const rxSrc = fs.readFileSync(
      path.resolve(
        process.cwd(),
        "src/components/prescriptions/PrescriptionBuilderClient.tsx",
      ),
      "utf8",
    );
    expect(rxSrc).not.toContain('.split(" ")[0]');
    expect(rxSrc).toContain("evaluatePrescriptionInteractions");

    const seedSrc = fs.readFileSync(
      path.resolve(process.cwd(), "scripts/pharmacology/seed-icfer-monographs.ts"),
      "utf8",
    );
    expect(seedSrc).toContain("sourceId: sql`excluded.source_id`");
    expect(seedSrc).toContain("[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA]");
    // Garante que nenhum dos 7 esquemas F-07 volte a apontar para RENAME 2024 ou SBC IC
    expect(seedSrc).not.toContain('sourceLocation: "RENAME 2024 (CBAF) / Diretriz Brasileira de HAS"');
    expect(seedSrc).not.toContain('sourceLocation: "PCDT DM2 / PCDT DRC / ADA Standards of Care"');
  });
});
