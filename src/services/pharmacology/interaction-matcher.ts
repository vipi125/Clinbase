import {
  decomposeSubstanceComponents,
  extractActiveMoietySignature,
} from "./ingestion-integrity";

// ============================================================================
// Etapa 12C-A (F-14 & F-17) — Identidade Farmacológica Estruturada e Matcher
// Determinístico de Interações Medicamentosas (Zero split(" ")[0], Zero draft)
// ============================================================================

export type PharmacologicalInteractionClass =
  | "ACE_INHIBITOR"
  | "ARNI"
  | "ARB"
  | "NON_DHP_CCB"
  | "DIGITALIS"
  | "SYSTEMIC_NSAID"
  | "BETA_BLOCKER_HF"
  | "LOOP_DIURETIC"
  | "MRA"
  | "SGLT2I";

export type InteractionRuleScope =
  | "ingredient_pair"
  | "pharmacological_class"
  | "pharmacological_group";

export type InteractionMatchLevel =
  | "level_1_structured_id"
  | "level_2_validated_equivalence"
  | "level_3_editorial_class_rule";

export type InteractionEvaluationStatus =
  | "confirmed_interactions_found"
  | "unvalidated_candidates_only"
  | "no_registered_interaction";

/**
 * Contra-ions/sais adicionais presentes em apresentacoes oficiais ANVISA/CMED
 * (ex.: "perindopril arginina", "diclofenaco dietilamonio", "cetorolaco trometamina",
 * "resinato de diclofenaco", "piroxicam betaciclodextrina", "lisinato de cetoprofeno").
 */
const EXTENDED_SALT_AND_EXCIPIENT_STOPWORDS = new Set<string>([
  "arginina",
  "betaciclodextrina",
  "cilexetila",
  "colestiramina",
  "dietilamonio",
  "erbumina",
  "levolisinato",
  "lisinato",
  "medoxomila",
  "olamina",
  "resinato",
  "trometamina",
  "trometamol",
]);

/**
 * Listas fechadas e explicitas de radicais moleculares ativos canonicos
 * por classe terapeutica de seguranca clinica.
 * Nunca utiliza regex frouxa ou correspondencia textual simplista.
 */
const ACE_INHIBITOR_MOIETIES = new Set<string>([
  "benazepril",
  "captopril",
  "cilazapril",
  "delapril",
  "enalapril",
  "fosinopril",
  "imidapril",
  "lisinopril",
  "perindopril",
  "quinapril",
  "ramipril",
  "trandolapril",
  "zofenopril",
]);

const ARB_MOIETIES = new Set<string>([
  "azilsartana",
  "candesartana",
  "irbesartana",
  "losartana",
  "olmesartana",
  "telmisartana",
  "valsartana",
]);

const NON_DHP_CCB_MOIETIES = new Set<string>(["verapamil", "diltiazem"]);

const DIGITALIS_MOIETIES = new Set<string>(["digoxina", "metildigoxina"]);

const SYSTEMIC_NSAID_MOIETIES = new Set<string>([
  "aceclofenaco",
  "acido mefenamico",
  "celecoxibe",
  "cetoprofeno",
  "cetorolaco",
  "diclofenaco",
  "etoricoxibe",
  "ibuprofeno",
  "indometacina",
  "lornoxicam",
  "meloxicam",
  "naproxeno",
  "nimesulida",
  "piroxicam",
  "tenoxicam",
]);

const BETA_BLOCKER_HF_MOIETIES = new Set<string>([
  "bisoprolol",
  "carvedilol",
  "metoprolol",
  "nebivolol",
]);

const LOOP_DIURETIC_MOIETIES = new Set<string>([
  "bumetanida",
  "furosemida",
  "torasemida",
]);

const MRA_MOIETIES = new Set<string>(["eplerenona", "espironolactona"]);

const SGLT2I_MOIETIES = new Set<string>([
  "canagliflozina",
  "dapagliflozina",
  "empagliflozina",
]);

/**
 * Aliases validados de compostos complexos cuja grafia oficial brasileira
 * nem sempre inclui separador '+' (ex.: "Sacubitril Valsartana Sódica Hidratada"
 * na RENAME 2024 vs "Valsartana + Sacubitril" na CMED).
 */
const VALIDATED_COMPOUND_EXPANSIONS: readonly {
  readonly pattern: RegExp;
  readonly moieties: readonly string[];
  readonly aliasKey: string;
}[] = [
  {
    pattern: /\bsacubitril\b.*\bvalsartana\b|\bvalsartana\b.*\bsacubitril\b/i,
    moieties: ["sacubitril", "valsartana"],
    aliasKey: "sacubitril+valsartana",
  },
];

function stripAccentsLower(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function cleanMoietyWithExtendedSalts(normalizedComponent: string): string {
  const base = extractActiveMoietySignature(normalizedComponent);
  if (!base) return "";
  const filtered = base
    .split(/\s+/)
    .filter((token) => token.length > 0 && !EXTENDED_SALT_AND_EXCIPIENT_STOPWORDS.has(token));
  return filtered.sort().join(" ").trim();
}

export interface PharmacologicalCompositionInput {
  readonly activeIngredientId?: string | null;
  readonly ingredientSlug?: string | null;
  readonly displayName: string;
  readonly dcbName?: string | null;
  readonly dcbCode?: string | null;
  readonly synonyms?: readonly string[];
  readonly isCombination?: boolean;
}

export interface PharmacologicalComposition {
  readonly activeIngredientId: string | null;
  readonly ingredientSlug: string;
  readonly displayName: string;
  readonly dcbCode: string | null;
  readonly rawComponents: readonly string[];
  readonly activeMoieties: readonly string[];
  readonly canonicalMoietyKey: string;
  readonly isCombination: boolean;
  readonly validatedAliases: readonly string[];
  readonly pharmacologicalClasses: readonly PharmacologicalInteractionClass[];
}

/**
 * Constroi a representacao estruturada da composicao farmacologica de um item
 * (componentes individuais, radicais ativos sem sais/hidratos, aliases validados
 * e classes terapeuticas fechadas).
 */
export function buildPharmacologicalComposition(
  input: PharmacologicalCompositionInput,
): PharmacologicalComposition {
  const candidateTexts = [
    input.displayName,
    input.dcbName ?? "",
    (input.ingredientSlug ?? "").replace(/-/g, " "),
    ...(input.synonyms ?? []),
  ]
    .map((t) => stripAccentsLower(t))
    .filter(Boolean);

  const primaryText = stripAccentsLower(input.displayName || input.dcbName || "");
  const rawComponents = decomposeSubstanceComponents(input.displayName);
  const moietySet = new Set<string>();
  const aliasSet = new Set<string>();

  // 1. Verifica compostos complexos validados (ex.: sacubitril + valsartana sem '+')
  let matchedValidatedCompound = false;
  for (const exp of VALIDATED_COMPOUND_EXPANSIONS) {
    if (candidateTexts.some((txt) => exp.pattern.test(txt))) {
      for (const m of exp.moieties) moietySet.add(m);
      aliasSet.add(exp.aliasKey);
      matchedValidatedCompound = true;
    }
  }

  // 2. Decompoe cada componente da declaracao da substancia em seu radical ativo
  if (!matchedValidatedCompound || rawComponents.length > 1) {
    for (const comp of rawComponents) {
      const cleaned = cleanMoietyWithExtendedSalts(comp);
      if (cleaned) {
        // Caso o componente unico contenha "sacubitril valsartana" sem '+', evita poluir com string composta
        const isValidatedMerged = VALIDATED_COMPOUND_EXPANSIONS.some((exp) =>
          exp.pattern.test(cleaned),
        );
        if (!isValidatedMerged) {
          moietySet.add(cleaned);
        }
      }
    }
  }

  // Fallback seguro apenas quando displayName trouxe forma especial (ex.: "acido mefenamico")
  if (moietySet.size === 0 && primaryText) {
    const cleanedPrimary = cleanMoietyWithExtendedSalts(primaryText);
    if (cleanedPrimary) moietySet.add(cleanedPrimary);
  }

  const activeMoieties = Array.from(moietySet).sort();
  const canonicalMoietyKey = activeMoieties.join(" + ");
  const classes = new Set<PharmacologicalInteractionClass>();

  const hasSacubitril = moietySet.has("sacubitril");
  const hasValsartana = moietySet.has("valsartana");
  const isArni = hasSacubitril && hasValsartana;

  if (isArni) {
    classes.add("ARNI");
    aliasSet.add("sacubitril+valsartana");
  }

  for (const moiety of activeMoieties) {
    if (ACE_INHIBITOR_MOIETIES.has(moiety)) {
      classes.add("ACE_INHIBITOR");
    }
    if (ARB_MOIETIES.has(moiety) && !(isArni && moiety === "valsartana")) {
      classes.add("ARB");
    }
    if (NON_DHP_CCB_MOIETIES.has(moiety)) {
      classes.add("NON_DHP_CCB");
    }
    if (DIGITALIS_MOIETIES.has(moiety)) {
      classes.add("DIGITALIS");
    }
    if (SYSTEMIC_NSAID_MOIETIES.has(moiety)) {
      classes.add("SYSTEMIC_NSAID");
    }
    if (BETA_BLOCKER_HF_MOIETIES.has(moiety)) {
      classes.add("BETA_BLOCKER_HF");
    }
    if (LOOP_DIURETIC_MOIETIES.has(moiety)) {
      classes.add("LOOP_DIURETIC");
    }
    if (MRA_MOIETIES.has(moiety)) {
      classes.add("MRA");
    }
    if (SGLT2I_MOIETIES.has(moiety)) {
      classes.add("SGLT2I");
    }
  }

  return {
    activeIngredientId: input.activeIngredientId ?? null,
    ingredientSlug: input.ingredientSlug ?? "",
    displayName: input.displayName,
    dcbCode: input.dcbCode ?? null,
    rawComponents,
    activeMoieties,
    canonicalMoietyKey,
    isCombination:
      Boolean(input.isCombination) ||
      rawComponents.length > 1 ||
      activeMoieties.length > 1,
    validatedAliases: Array.from(aliasSet).sort(),
    pharmacologicalClasses: Array.from(classes).sort(),
  };
}

export interface InteractionRuleRecord {
  readonly id: string;
  readonly dedupKey?: string | null;
  readonly medicationAId?: string | null;
  readonly medicationBId?: string | null;
  readonly activeIngredientAId?: string | null;
  readonly activeIngredientBId?: string | null;
  readonly sourceIngredientSlug?: string | null;
  readonly sourceIngredientName?: string | null;
  readonly interactingSubstanceName: string;
  readonly interactionScope?: InteractionRuleScope;
  readonly sourceClassKey?: PharmacologicalInteractionClass | null;
  readonly targetClassKey?: PharmacologicalInteractionClass | null;
  readonly severity: string;
  readonly evidenceLevel: string;
  readonly mechanism: string | null;
  readonly clinicalEffect: string;
  readonly management: string;
  readonly populationContext: string | null;
  readonly sourceCitation: string | null;
  readonly sourceLocation: string | null;
  readonly editorialStatus: string;
}

/**
 * Classifica o escopo estrutural de uma regra de interacao cadastrada no banco
 * (par de principios ativos vs. classe terapeutica vs. grupo farmacologico),
 * sem jamais criar regras clinicas que nao existam no banco.
 */
export function inferInteractionRuleStructure(params: {
  readonly dedupKey?: string | null;
  readonly activeIngredientAId?: string | null;
  readonly activeIngredientBId?: string | null;
  readonly sourceIngredientName?: string | null;
  readonly interactingSubstanceName: string;
}): {
  readonly interactionScope: InteractionRuleScope;
  readonly sourceClassKey: PharmacologicalInteractionClass | null;
  readonly targetClassKey: PharmacologicalInteractionClass | null;
} {
  const key = (params.dedupKey ?? "").toLowerCase();
  const targetNorm = stripAccentsLower(params.interactingSubstanceName);
  const sourceComp = params.sourceIngredientName
    ? buildPharmacologicalComposition({ displayName: params.sourceIngredientName })
    : null;

  // Regra IECA <-> ARNI (washout 36h): escopo explicito de classe ACE_INHIBITOR <-> ARNI
  if (
    key.includes("sacubitril-valsartana") &&
    (key.includes("enalapril") || /\bieca\b/.test(targetNorm))
  ) {
    const isSourceArni = Boolean(sourceComp?.pharmacologicalClasses.includes("ARNI"));
    return {
      interactionScope: "pharmacological_class",
      sourceClassKey: isSourceArni ? "ARNI" : "ACE_INHIBITOR",
      targetClassKey: isSourceArni ? "ACE_INHIBITOR" : "ARNI",
    };
  }

  // Regra IECA + AINEs (classe inteira)
  if (key.includes("aines") || /\baines?\b|anti-inflamatorios nao esteroides/.test(targetNorm)) {
    return {
      interactionScope: "pharmacological_class",
      sourceClassKey: sourceComp?.pharmacologicalClasses.includes("ACE_INHIBITOR")
        ? "ACE_INHIBITOR"
        : null,
      targetClassKey: "SYSTEMIC_NSAID",
    };
  }

  // Grupo farmacologico BCC nao di-hidropiridinicos (Verapamil / Diltiazem)
  if (
    key.includes("verapamil-diltiazem") ||
    (/\bverapamil\b/.test(targetNorm) && /\bdiltiazem\b/.test(targetNorm))
  ) {
    return {
      interactionScope: "pharmacological_group",
      sourceClassKey: null,
      targetClassKey: "NON_DHP_CCB",
    };
  }

  // Grupo digitalicos quando sem ID B ou com nome digoxina
  if (key.includes("digoxina") && !params.activeIngredientBId) {
    return {
      interactionScope: "pharmacological_group",
      sourceClassKey: null,
      targetClassKey: "DIGITALIS",
    };
  }

  return {
    interactionScope: "ingredient_pair",
    sourceClassKey: null,
    targetClassKey: null,
  };
}

export interface PrescriptionMatcherItem {
  readonly localId: string;
  readonly activeIngredientId?: string | null;
  readonly ingredientSlug: string;
  readonly activeIngredientName: string;
  readonly dcbName?: string | null;
  readonly dcbCode?: string | null;
  readonly isCombination?: boolean;
}

export interface DetectedPrescriptionInteraction {
  readonly key: string;
  readonly ruleId: string;
  readonly dedupKey: string | null;
  readonly itemALocalId: string;
  readonly itemBLocalId: string;
  readonly drugA: string;
  readonly drugB: string;
  readonly severity: string;
  readonly evidenceLevel: string;
  readonly matchLevel: InteractionMatchLevel;
  readonly interactionScope: InteractionRuleScope;
  readonly matchedClasses: readonly PharmacologicalInteractionClass[];
  readonly mechanism: string | null;
  readonly effect: string;
  readonly management: string;
  readonly sourceCitation: string | null;
  readonly sourceLocation: string | null;
  readonly editorialStatus: string;
}

export interface PrescriptionInteractionEvaluation {
  readonly status: InteractionEvaluationStatus;
  readonly confirmedInteractions: readonly DetectedPrescriptionInteraction[];
  readonly unvalidatedInteractions: readonly DetectedPrescriptionInteraction[];
  readonly noRegisteredInteractionNotice: string;
}

const DEFAULT_NO_INTERACTION_NOTICE =
  "Nenhuma interação publicada cadastrada foi encontrada para esta combinação no catálogo atual. A ausência de alerta não garante ausência de interação medicamentosa — realize conferência clínica completa.";

function buildRuleTargetComposition(rule: InteractionRuleRecord): PharmacologicalComposition {
  // Remove anotacoes entre parenteses (ex.: "(duplo bloqueio SRAA — IECA + BRA)") antes de decompor
  const cleanedTarget = rule.interactingSubstanceName
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return buildPharmacologicalComposition({
    activeIngredientId: rule.activeIngredientBId ?? null,
    displayName: cleanedTarget || rule.interactingSubstanceName,
  });
}

function buildRuleSourceComposition(rule: InteractionRuleRecord): PharmacologicalComposition | null {
  if (!rule.sourceIngredientName && !rule.sourceIngredientSlug) return null;
  return buildPharmacologicalComposition({
    activeIngredientId: rule.activeIngredientAId ?? null,
    ingredientSlug: rule.sourceIngredientSlug ?? "",
    displayName: rule.sourceIngredientName ?? rule.sourceIngredientSlug ?? "",
  });
}

function isSameValidatedSubstance(
  compA: PharmacologicalComposition,
  compB: PharmacologicalComposition,
): boolean {
  if (
    compA.activeIngredientId &&
    compB.activeIngredientId &&
    compA.activeIngredientId === compB.activeIngredientId
  ) {
    return true;
  }
  if (
    compA.validatedAliases.length > 0 &&
    compB.validatedAliases.length > 0 &&
    compA.validatedAliases.some((a) => compB.validatedAliases.includes(a))
  ) {
    return true;
  }
  if (
    compA.canonicalMoietyKey.length >= 3 &&
    compB.canonicalMoietyKey.length >= 3 &&
    compA.canonicalMoietyKey === compB.canonicalMoietyKey
  ) {
    return true;
  }
  return false;
}

/**
 * Avalia se uma regra editorial de interacao se aplica ao par (item1, item2)
 * nos dois sentidos (A x B e B x A), seguindo estritamente a hierarquia:
 *   Nivel 1: activeIngredientId estruturado
 *   Nivel 2: equivalencia molecular validada (sais/hidratos/ordem/aliases)
 *   Nivel 3: regra explicita de classe/grupo editorial
 */
function matchRuleAgainstPair(
  rule: InteractionRuleRecord,
  comp1: PharmacologicalComposition,
  comp2: PharmacologicalComposition,
): {
  readonly matched: boolean;
  readonly matchLevel: InteractionMatchLevel;
  readonly interactionScope: InteractionRuleScope;
  readonly matchedClasses: readonly PharmacologicalInteractionClass[];
  readonly canonicalRuleGroupKey: string;
} | null {
  const inferred = inferInteractionRuleStructure({
    dedupKey: rule.dedupKey,
    activeIngredientAId: rule.activeIngredientAId,
    activeIngredientBId: rule.activeIngredientBId,
    sourceIngredientName: rule.sourceIngredientName,
    interactingSubstanceName: rule.interactingSubstanceName,
  });
  const scope = rule.interactionScope ?? inferred.interactionScope;
  const sourceClassKey = rule.sourceClassKey ?? inferred.sourceClassKey;
  const targetClassKey = rule.targetClassKey ?? inferred.targetClassKey;

  const idA = rule.activeIngredientAId ?? null;
  const idB = rule.activeIngredientBId ?? null;

  // NIVEL 1 — Identificadores estruturados (bidirecional: A×B ou B×A)
  if (idA && idB && comp1.activeIngredientId && comp2.activeIngredientId) {
    const forward =
      comp1.activeIngredientId === idA && comp2.activeIngredientId === idB;
    const reverse =
      comp1.activeIngredientId === idB && comp2.activeIngredientId === idA;
    if (forward || reverse) {
      const sortedIds = [idA, idB].sort().join("::");
      const groupKey =
        sourceClassKey && targetClassKey
          ? `class:${[sourceClassKey, targetClassKey].sort().join("::")}`
          : `pair:${sortedIds}`;
      return {
        matched: true,
        matchLevel: "level_1_structured_id",
        interactionScope: scope,
        matchedClasses:
          sourceClassKey && targetClassKey
            ? [sourceClassKey, targetClassKey].sort()
            : [],
        canonicalRuleGroupKey: groupKey,
      };
    }
  }

  // NIVEL 2 — Equivalencia farmacologica validada (mesmo radical ativo, sais/hidratos, ordem ou alias validado)
  if (scope === "ingredient_pair") {
    const ruleSourceComp = buildRuleSourceComposition(rule);
    const ruleTargetComp = buildRuleTargetComposition(rule);
    if (ruleSourceComp) {
      const forward =
        isSameValidatedSubstance(comp1, ruleSourceComp) &&
        isSameValidatedSubstance(comp2, ruleTargetComp);
      const reverse =
        isSameValidatedSubstance(comp2, ruleSourceComp) &&
        isSameValidatedSubstance(comp1, ruleTargetComp);
      if (forward || reverse) {
        const pairMoieties = [
          ruleSourceComp.canonicalMoietyKey,
          ruleTargetComp.canonicalMoietyKey,
        ]
          .sort()
          .join("::");
        return {
          matched: true,
          matchLevel: "level_2_validated_equivalence",
          interactionScope: scope,
          matchedClasses: [],
          canonicalRuleGroupKey: `equiv:${pairMoieties}`,
        };
      }
    }
  }

  // NIVEL 3 — Regra explicita de classe ou grupo farmacologico (somente quando a regra editorial declara escopo de classe/grupo)
  if (scope === "pharmacological_class" || scope === "pharmacological_group") {
    // Caso 3A: ambos os lados sao classes explicitas (ex.: ACE_INHIBITOR <-> ARNI, ACE_INHIBITOR <-> SYSTEMIC_NSAID)
    if (sourceClassKey && targetClassKey) {
      const forward =
        comp1.pharmacologicalClasses.includes(sourceClassKey) &&
        comp2.pharmacologicalClasses.includes(targetClassKey);
      const reverse =
        comp2.pharmacologicalClasses.includes(sourceClassKey) &&
        comp1.pharmacologicalClasses.includes(targetClassKey);
      if (forward || reverse) {
        const sortedClasses = [sourceClassKey, targetClassKey].sort();
        return {
          matched: true,
          matchLevel: "level_3_editorial_class_rule",
          interactionScope: scope,
          matchedClasses: sortedClasses,
          canonicalRuleGroupKey: `class:${sortedClasses.join("::")}`,
        };
      }
    }

    // Caso 3B: lado A e um farmaco especifico da regra editorial e lado B e uma classe/grupo explicito (ex.: Carvedilol <-> NON_DHP_CCB, Furosemida <-> DIGITALIS)
    if (!sourceClassKey && targetClassKey) {
      const ruleSourceComp = buildRuleSourceComposition(rule);
      const matchesSource = (c: PharmacologicalComposition): boolean => {
        if (idA && c.activeIngredientId && c.activeIngredientId === idA) {
          return true;
        }
        return ruleSourceComp ? isSameValidatedSubstance(c, ruleSourceComp) : false;
      };
      const forward =
        matchesSource(comp1) && comp2.pharmacologicalClasses.includes(targetClassKey);
      const reverse =
        matchesSource(comp2) && comp1.pharmacologicalClasses.includes(targetClassKey);
      if (forward || reverse) {
        return {
          matched: true,
          matchLevel: "level_3_editorial_class_rule",
          interactionScope: scope,
          matchedClasses: [targetClassKey],
          canonicalRuleGroupKey: `drug_class:${idA ?? rule.sourceIngredientSlug ?? rule.id}::${targetClassKey}`,
        };
      }
    }
  }

  return null;
}

/**
 * Avalia todas as interacoes entre os itens da prescricao usando a hierarquia
 * de 3 niveis (ID estruturado -> equivalencia validada -> regra editorial de classe).
 *
 * REGRAS DE SEGURANCA:
 * - Somente regras com `editorialStatus === "published"` entram em `confirmedInteractions`.
 * - Regras `draft` / `pending` / `rejected` NUNCA aparecem em `confirmedInteractions`.
 * - Zero alertas duplicados para o mesmo par de itens + regra logica.
 * - Distingue explicitamente os 3 estados obrigatorios.
 */
export function evaluatePrescriptionInteractions(
  items: readonly PrescriptionMatcherItem[],
  rules: readonly InteractionRuleRecord[],
): PrescriptionInteractionEvaluation {
  if (items.length < 2 || rules.length === 0) {
    return {
      status: "no_registered_interaction",
      confirmedInteractions: [],
      unvalidatedInteractions: [],
      noRegisteredInteractionNotice: DEFAULT_NO_INTERACTION_NOTICE,
    };
  }

  const compositions = items.map((item) => ({
    item,
    comp: buildPharmacologicalComposition({
      activeIngredientId: item.activeIngredientId ?? null,
      ingredientSlug: item.ingredientSlug,
      displayName: item.activeIngredientName,
      dcbName: item.dcbName ?? null,
      dcbCode: item.dcbCode ?? null,
      isCombination: item.isCombination,
    }),
  }));

  const confirmed: DetectedPrescriptionInteraction[] = [];
  const unvalidated: DetectedPrescriptionInteraction[] = [];
  const seenConfirmedKeys = new Set<string>();
  const seenUnvalidatedKeys = new Set<string>();

  for (let i = 0; i < compositions.length; i++) {
    for (let j = i + 1; j < compositions.length; j++) {
      const left = compositions[i]!;
      const right = compositions[j]!;
      const pairLocalKey = [left.item.localId, right.item.localId].sort().join("|");

      for (const rule of rules) {
        const match = matchRuleAgainstPair(rule, left.comp, right.comp);
        if (!match) continue;

        const dedupKey = `${pairLocalKey}::${match.canonicalRuleGroupKey}`;
        const entry: DetectedPrescriptionInteraction = {
          key: dedupKey,
          ruleId: rule.id,
          dedupKey: rule.dedupKey ?? null,
          itemALocalId: left.item.localId,
          itemBLocalId: right.item.localId,
          drugA: left.item.activeIngredientName,
          drugB: right.item.activeIngredientName,
          severity: rule.severity,
          evidenceLevel: rule.evidenceLevel,
          matchLevel: match.matchLevel,
          interactionScope: match.interactionScope,
          matchedClasses: match.matchedClasses,
          mechanism: rule.mechanism,
          effect: rule.clinicalEffect,
          management: rule.management,
          sourceCitation: rule.sourceCitation,
          sourceLocation: rule.sourceLocation,
          editorialStatus: rule.editorialStatus,
        };

        if (rule.editorialStatus === "published") {
          if (!seenConfirmedKeys.has(dedupKey)) {
            seenConfirmedKeys.add(dedupKey);
            confirmed.push(entry);
          }
        } else {
          if (!seenUnvalidatedKeys.has(dedupKey) && !seenConfirmedKeys.has(dedupKey)) {
            seenUnvalidatedKeys.add(dedupKey);
            unvalidated.push(entry);
          }
        }
      }
    }
  }

  const status: InteractionEvaluationStatus =
    confirmed.length > 0
      ? "confirmed_interactions_found"
      : unvalidated.length > 0
        ? "unvalidated_candidates_only"
        : "no_registered_interaction";

  return {
    status,
    confirmedInteractions: confirmed,
    unvalidatedInteractions: unvalidated,
    noRegisteredInteractionNotice: DEFAULT_NO_INTERACTION_NOTICE,
  };
}
