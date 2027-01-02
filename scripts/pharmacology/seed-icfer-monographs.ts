import fs from "node:fs";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import { withActorTransaction } from "@/db/runtime";
import {
  diseases,
  medicationDosages,
  medicationInteractions,
  medications,
  medicationSusStatus,
} from "@/db/schema/clinical";
import { auditLogs, sources } from "@/db/schema/governance";
import {
  activeIngredients,
  diseaseActiveIngredientLinks,
} from "@/db/schema/pharmacology";
import {
  assertConnectedDatabaseIdentity,
  assertSafePharmacologyIngestionEnv,
} from "@/services/pharmacology/ingestion-integrity";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

interface MonographReferenceInput {
  readonly sourceId: string | null;
  readonly citation: string;
  readonly location: string;
  readonly url: string;
  readonly scope: "brazilian" | "international" | "regulatory";
}

interface DosageSchemeInput {
  readonly dedupKey: string;
  readonly schemeTitle: string;
  readonly population: "adult" | "pediatric" | "neonatal" | "elderly" | "pregnant" | "special";
  readonly indicationContext: string;
  readonly therapeuticGoal:
    | "treatment"
    | "prophylaxis"
    | "loading"
    | "maintenance"
    | "rescue"
    | "tapering"
    | "continuous"
    | "fixed_duration";
  readonly severityContext: string;
  readonly careSetting: string;
  readonly route: string;
  readonly startingDose: string | null;
  readonly maintenanceDose: string | null;
  readonly targetDose: string | null;
  readonly loadingDose: string | null;
  readonly maxDose: string | null;
  readonly doseUnit: string;
  readonly frequency: string;
  readonly doseInterval: string | null;
  readonly duration: string;
  readonly titrationSchedule: string | null;
  readonly specialPopulationNotes: string | null;
  readonly renalAdjustmentNote: string | null;
  readonly hepaticAdjustmentNote: string | null;
  readonly brazilianAlignmentNote: string | null;
  readonly sourceKey: "esc2021" | "esc2023" | "sbc2021" | "pcdtIcfer" | "rename2024" | null;
  readonly sourceLocation: string;
  readonly notes: string;
  readonly sortOrder: number;
}

interface SusAccessInput {
  readonly dedupKey: string;
  readonly accessComponent:
    | "cbaf_atencao_basica"
    | "cesaf_estrategico"
    | "ceaf_especializado"
    | "hospitalar_sus"
    | "not_incorporated_sus"
    | "commercial_only";
  readonly requiresPcdt: boolean;
  readonly pcdtReferenceName: string | null;
  readonly pcdtVersion: string | null;
  readonly pcdtUrl: string | null;
  readonly renameEdition: string;
  readonly coveredIndication: string;
  readonly accessCriteria: string;
  readonly dispensingResponsibility: string;
  readonly requiredDocuments: readonly string[];
  readonly restrictionsNote: string | null;
  readonly effectivePeriod: string;
  readonly sourceCitation: string;
  readonly sourceKey: "pcdtIcfer" | "rename2024";
  readonly localVariationWarning: string;
}

interface MonographSeedSpec {
  readonly ingredientSlug: string;
  readonly genericName: string;
  readonly pharmacologicalClass: string;
  readonly primarySpecialtySlugs: readonly string[];
  readonly mechanismOfAction: string;
  readonly indications: string;
  readonly renalAdjustment: string;
  readonly hepaticAdjustment: string;
  readonly contraindications: string;
  readonly adverseReactions: string;
  readonly pregnancyLactation: string;
  readonly pediatricUse: string | null;
  readonly geriatricUse: string;
  readonly specialPrecautions: string;
  readonly specialSituations: string;
  readonly monitoring: string;
  readonly brazilianDivergenceSummary: string;
  readonly roleInIcfer: string;
  readonly icferSourceLocation: string;
  readonly references: readonly Omit<MonographReferenceInput, "sourceId">[];
  readonly schemes: readonly DosageSchemeInput[];
  readonly susRecords: readonly SusAccessInput[];
}

const LOCAL_SUS_WARNING =
  "A presença na RENAME 2024 ou em PCDT federal não garante disponibilidade imediata no estoque da farmácia municipal ou estadual (REMUME/RESME). Verificar elenco local.";

const MONOGRAPHS: readonly MonographSeedSpec[] = [
  {
    ingredientSlug: "carvedilol",
    genericName: "Carvedilol",
    pharmacologicalClass: "Betabloqueador não seletivo (β1/β2) com bloqueio α1-adrenérgico",
    primarySpecialtySlugs: ["cardiologia", "clinica-medica", "geriatria"],
    mechanismOfAction:
      "Antagonismo competitivo dos receptores β1 e β2-adrenérgicos associado a bloqueio α1-adrenérgico pós-sináptico, reduzindo frequência cardíaca, contratilidade em excesso, pós-carga e remodelamento ventricular mediado por catecolaminas.",
    indications:
      "Insuficiência cardíaca crônica com fração de ejeção reduzida (ICFEr, pilar modificador de mortalidade); hipertensão arterial sistêmica; angina estável; pós-infarto agudo do miocárdio com disfunção ventricular esquerda.",
    renalAdjustment:
      "Não requer ajuste rotineiro de dose na DRC leve a moderada; monitorar pressão arterial e perfusão em DRC avançada ou hipovolemia.",
    hepaticAdjustment:
      "Metabolismo hepático extenso (CYP2D6/CYP2C9). Contraindicado em insuficiência hepática clinicamente manifesta (Child-Pugh C); usar com extrema cautela em disfunção moderada.",
    contraindications:
      "Asma brônquica ou broncoespasmo ativo; bloqueio atrioventricular de 2º ou 3º grau sem marca-passo; síndrome do nó sinusal; bradicardia grave (< 50 bpm); choque cardiogênico; IC descompensada aguda com necessidade de inotrópicos; insuficiência hepática clinicamente manifesta.",
    adverseReactions:
      "Tontura, hipotensão postural (efeito α1, sobretudo após primeira dose/titulação), bradicardia, fadiga, ganho ponderal/piora transitória de congestão na introdução, broncoespasmo em suscetíveis, mascaramento de sintomas adrenérgicos de hipoglicemia.",
    pregnancyLactation:
      "Gestação: risco de restrição de crescimento fetal, bradicardia e hipoglicemia neonatal; avaliar relação risco-benefício (outros agentes são preferidos em HAS gestacional). Lactação: dados limitados; evitar ou monitorar lactente quanto a bradicardia/hipoglicemia.",
    pediatricUse:
      "Uso pediátrico em insuficiência cardíaca restrito a cardiologia pediátrica especializada; não incluído em esquema automático na CLINBASE sem peso e protocolo pediátrico específico.",
    geriatricUse:
      "Iniciar na menor dose (3,125 mg 12/12h), titular lentamente e monitorar hipotensão ortostática, risco de quedas e bradicardia.",
    specialPrecautions:
      "Administrar junto às refeições para reduzir a velocidade de absorção e o risco de hipotensão ortostática. Nunca interromper abruptamente (risco de angina rebote, taquiarritmia e descompensação de IC). Na DPOC sem asma, betabloqueadores β1-seletivos (como bisoprolol) são geralmente preferidos ao carvedilol quando há reatividade brônquica.",
    specialSituations:
      "Na ICFEr descompensada sem choque cardiogênico, preferir manutenção ou redução temporária da dose à suspensão completa sempre que hemodinamicamente tolerado.",
    monitoring:
      "Frequência cardíaca, pressão arterial (incluindo ortostase), peso corporal, sinais de congestão pulmonar/sistêmica e glicemia em pacientes diabéticos a cada etapa de titulação (a cada 2 semanas).",
    brazilianDivergenceSummary:
      "Alinhado integralmente entre ESC 2021, SBC 2021, PCDT ICFEr 2024 e RENAME 2024 (disponível no Componente Básico — CBAF nas concentrações de 3,125 mg, 6,25 mg, 12,5 mg e 25 mg).",
    roleInIcfer: "Betabloqueador baseado em evidências — pilar modificador de mortalidade na ICFEr (1ª linha)",
    icferSourceLocation: "ESC 2021 Table 8; Atualização SBC 2021; PCDT ICFEr Portaria Conjunta nº 10/2024",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Section 5.3.2 & Table 8 (Evidence-based doses of disease-modifying drugs in HFrEF)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Marcondes-Braga FG et al. Atualização de Tópicos Emergentes da Diretriz Brasileira de Insuficiência Cardíaca – 2021. Arq Bras Cardiol. 2021;116(6):1174-1212.",
        location: "Seção de Terapia Farmacológica na ICFEr",
        url: "https://doi.org/10.36660/abc.20210367",
        scope: "brazilian",
      },
      {
        citation: "Ministério da Saúde / CONITEC. Protocolo Clínico e Diretrizes Terapêuticas da Insuficiência Cardíaca com Fração de Ejeção Reduzida (Portaria Conjunta SAES/SECTICS nº 10/2024).",
        location: "Seção de Tratamento Farmacológico — Betabloqueadores",
        url: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:carvedilol:icfer:adult",
        schemeTitle: "ICFEr — Iniciação, titulação e dose-alvo (ESC 2021 / SBC / PCDT)",
        population: "adult",
        indicationContext: "Insuficiência cardíaca crônica com fração de ejeção reduzida (FEVE ≤ 40%), paciente euvolêmico/estável",
        therapeuticGoal: "continuous",
        severityContext: "NYHA II–IV estável",
        careSetting: "Ambulatorial ou pré-alta hospitalar após estabilização",
        route: "Oral",
        startingDose: "3,125 mg",
        maintenanceDose: "6,25 a 25 mg",
        targetDose: "25 mg (50 mg se peso > 85 kg)",
        loadingDose: null,
        maxDose: "50 mg 12/12h (peso > 85 kg) / 25 mg 12/12h (≤ 85 kg)",
        doseUnit: "mg",
        frequency: "12/12h (2x/dia)",
        doseInterval: "com alimentos",
        duration: "Uso contínuo",
        titrationSchedule: "Dobrar a dose em intervalos mínimos de 2 semanas (3,125 → 6,25 → 12,5 → 25 mg 12/12h) conforme tolerância hemodinâmica.",
        specialPopulationNotes: "Idosos: monitorar ortostase e FC em cada incremento.",
        renalAdjustmentNote: "Sem ajuste de rotina na DRC.",
        hepaticAdjustmentNote: "Contraindicado na insuficiência hepática manifesta.",
        brazilianAlignmentNote: "Alinhado ao PCDT ICFEr 2024 e disponível no CBAF/RENAME 2024.",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 (Carvedilol: 3.125 mg b.i.d. → target 25 mg b.i.d.)",
        notes: "Iniciar somente após compensação clínica/euvolemia. Administrar junto às refeições.",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:carvedilol:has:adult",
        schemeTitle: "Hipertensão Arterial Sistêmica (adultos)",
        population: "adult",
        indicationContext: "Hipertensão arterial sistêmica (especialmente quando associada a doença coronariana ou IC)",
        therapeuticGoal: "continuous",
        severityContext: "Ambulatorial não complicada ou com comorbidade CV",
        careSetting: "Ambulatorial / APS",
        route: "Oral",
        startingDose: "12,5 mg (1x/dia) ou 6,25 mg (12/12h)",
        maintenanceDose: "25 mg/dia (em 1 ou 2 tomadas)",
        targetDose: "25–50 mg/dia",
        loadingDose: null,
        maxDose: "50 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia ou 12/12h",
        doseInterval: "com alimentos",
        duration: "Uso contínuo",
        titrationSchedule: "Avaliar resposta após 2 semanas; escalonar até 25–50 mg/dia conforme controle pressórico.",
        specialPopulationNotes: "Em idosos, 12,5 mg 1x/dia frequentemente controla adequadamente.",
        renalAdjustmentNote: "Sem ajuste rotineiro.",
        hepaticAdjustmentNote: "Contraindicado em insuficiência hepática grave.",
        brazilianAlignmentNote: "Diretriz Brasileira de Hipertensão Arterial (SBC) reserva betabloqueadores preferencialmente para indicações específicas (IC, coronariopatia, FA).",
        sourceKey: null,
        sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA] SBC / Bula regulatória ANVISA (Carvedilol — HAS)",
        notes: "Preferir associação racional conforme diretriz brasileira de HAS.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:carvedilol:cbaf:rename2024",
        accessComponent: "cbaf_atencao_basica",
        requiresPcdt: false,
        pcdtReferenceName: "PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "Insuficiência cardíaca com fração de ejeção reduzida e condições cardiovasculares cobertas na Atenção Primária",
        accessCriteria: "Prescrição médica válida em receita simples na rede pública/UBS (não exige abertura de processo LME/CEAF).",
        dispensingResponsibility: "Municípios / Unidades Básicas de Saúde (Farmácia Básica — CBAF).",
        requiredDocuments: ["Receita médica em 2 vias (conforme norma municipal)", "Cartão Nacional de Saúde (CNS) e documento de identificação"],
        restrictionsNote: "Apresentações constantes na RENAME 2024: comprimidos de 3,125 mg, 6,25 mg, 12,5 mg e 25 mg.",
        effectivePeriod: "Vigente (RENAME 2024 2ª ed. / PCDT 2024)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição), Anexo I — CBAF (p. 43); PCDT ICFEr 2024.",
        sourceKey: "rename2024",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
  {
    ingredientSlug: "maleato-de-enalapril",
    genericName: "Maleato de Enalapril",
    pharmacologicalClass: "Inibidor da Enzima Conversora de Angiotensina (IECA)",
    primarySpecialtySlugs: ["cardiologia", "clinica-medica", "nefrologia", "geriatria"],
    mechanismOfAction:
      "Pró-fármaco convertido no fígado em enalaprilato, que inibe competitivamente a ECA, reduzindo a formação de angiotensina II e a secreção de aldosterona, promovendo vasodilatação arteriolar/venosa e proteção contra remodelamento ventricular e progressão de nefropatia.",
    indications:
      "Insuficiência cardíaca com fração de ejeção reduzida (ICFEr, 1ª linha quando ARNI indisponível/não indicado); disfunção ventricular esquerda assintomática; hipertensão arterial sistêmica; doença renal crônica proteinúrica.",
    renalAdjustment:
      "TFGe < 30 mL/min/1,73m²: iniciar com 2,5 mg/dia e titular cuidadosamente monitorando creatinina e potássio em 7–14 dias. Queda aguda de TFGe > 30% ou hipercalemia > 5,5 mEq/L exige reavaliação imediata.",
    hepaticAdjustment:
      "Como pró-fármaco dependente de hidrólise hepática para enalaprilato, pode ter ativação reduzida na cirrose grave; monitorar eficácia e pressão arterial.",
    contraindications:
      "História de angioedema relacionado a IECA ou angioedema hereditário/idiopático; gestação (teratogenicidade fetal em 2º/3º trimestres); uso concomitante com sacubitril/valsartana (exige intervalo mínimo de 36 horas — washout); estenose bilateral de artérias renais; hipercalemia grave (> 5,5 mEq/L).",
    adverseReactions:
      "Tosse seca persistente (acúmulo de bradicinina), hipotensão (especialmente se depleção volêmica por diuréticos), hipercalemia, elevação de creatinina/ureia, angioedema (raro, porém potencialmente fatal).",
    pregnancyLactation:
      "Gestação: CONTRAINDICADO (risco de toxicidade fetal, oligoidrâmnio, hipoplasia pulmonar e disfunção renal neonatal). Lactação: quantidades muito baixas no leite materno; considerado geralmente compatível em lactentes a termo com monitorização, evitar em prematuros/recém-nascidos nas primeiras semanas.",
    pediatricUse:
      "Uso pediátrico em HAS/IC exige cálculo em mg/kg sob supervisão especializada; não há sugestão automática pediátrica nesta versão.",
    geriatricUse:
      "Iniciar com dose baixa (2,5 mg) devido a maior prevalência de DRC e sensibilidade hemodinâmica.",
    specialPrecautions:
      "Respeitar rigorosamente intervalo de washout de 36 horas ao transicionar de/para sacubitril/valsartana. Evitar uso concomitante com AINEs (risco de lesão renal aguda — 'triple whammy') e evitar duplo bloqueio SRAA (IECA + BRA).",
    specialSituations:
      "Aumento modesto de creatinina (até 30% acima da basal) após introdução é esperado por redução da pressão intraglomerular e geralmente não requer suspensão se estabilizar e K+ permanecer < 5,5 mEq/L.",
    monitoring:
      "Creatinina sérica, TFGe, potássio sérico e pressão arterial antes do início, 1–2 semanas após início ou aumento de dose, e periodicamente durante manutenção.",
    brazilianDivergenceSummary:
      "Alinhado entre ESC 2021, SBC 2021 e PCDT ICFEr 2024. No SUS, enalapril (CBAF/RENAME 2024) é amplamente disponível como pilar inicial na APS, enquanto sacubitril/valsartana requer critérios específicos do CEAF/PCDT.",
    roleInIcfer: "IECA — pilar modificador de mortalidade na ICFEr (1ª linha na APS/SUS)",
    icferSourceLocation: "ESC 2021 Table 8; Atualização SBC 2021; PCDT ICFEr 2024",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Section 5.3.1 & Table 8 (Enalapril: 2.5 mg b.i.d. → target 10–20 mg b.i.d.)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde / CONITEC. PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida (Portaria Conjunta SAES/SECTICS nº 10/2024).",
        location: "Seção de Tratamento Farmacológico — IECA",
        url: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:enalapril:icfer:adult",
        schemeTitle: "ICFEr — Iniciação, titulação e dose-alvo (ESC 2021 / PCDT ICFEr)",
        population: "adult",
        indicationContext: "Insuficiência cardíaca crônica com fração de ejeção reduzida (FEVE ≤ 40%)",
        therapeuticGoal: "continuous",
        severityContext: "NYHA I–IV",
        careSetting: "Ambulatorial / APS / Hospitalar pós-estabilização",
        route: "Oral",
        startingDose: "2,5 mg",
        maintenanceDose: "5 a 20 mg",
        targetDose: "10–20 mg 12/12h",
        loadingDose: null,
        maxDose: "20 mg 12/12h (40 mg/dia)",
        doseUnit: "mg",
        frequency: "12/12h (2x/dia)",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Dobrar a dose a cada ≥ 2 semanas conforme PA, creatinina e potássio até atingir 10–20 mg 12/12h.",
        specialPopulationNotes: "Atenção em idosos e pacientes hipovolêmicos sob altas doses de diuréticos.",
        renalAdjustmentNote: "Checar creatinina/K+ em 1–2 semanas; cautela se TFGe < 30 mL/min.",
        hepaticAdjustmentNote: "Sem ajuste padrão; monitorar resposta em hepatopatia grave.",
        brazilianAlignmentNote: "Base de 1ª linha no SUS (CBAF/RENAME 2024: comprimidos 5 mg, 10 mg e 20 mg).",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 (Enalapril 2.5 mg b.i.d. → 10–20 mg b.i.d.)",
        notes: "Nunca associar a sacubitril/valsartana (washout obrigatório de 36h).",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:enalapril:has:adult",
        schemeTitle: "Hipertensão Arterial Sistêmica (adultos)",
        population: "adult",
        indicationContext: "Hipertensão arterial sistêmica primária",
        therapeuticGoal: "continuous",
        severityContext: "Estágios 1–3",
        careSetting: "Ambulatorial / APS",
        route: "Oral",
        startingDose: "5 mg",
        maintenanceDose: "10–20 mg/dia (em 1 ou 2 tomadas)",
        targetDose: "10–40 mg/dia",
        loadingDose: null,
        maxDose: "40 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia ou 12/12h",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Ajustar após 2–4 semanas conforme metas pressóricas.",
        specialPopulationNotes: "Contraindicado em gestantes.",
        renalAdjustmentNote: "Iniciar com 2,5 mg/dia se TFGe < 30 mL/min.",
        hepaticAdjustmentNote: "Sem ajuste fixo.",
        brazilianAlignmentNote: "Disponível gratuitamente na UBS (CBAF) e Farmácia Popular.",
        sourceKey: null,
        sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA] Diretriz Brasileira de HAS (SBC) / Bula ANVISA",
        notes: "Monitorar tosse seca; em caso de intolerância por tosse, considerar substituição por BRA (ex.: losartana).",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:enalapril:cbaf:rename2024",
        accessComponent: "cbaf_atencao_basica",
        requiresPcdt: false,
        pcdtReferenceName: "PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "ICFEr, Hipertensão Arterial Sistêmica e nefroproteção na Atenção Primária",
        accessCriteria: "Receita médica simples na UBS / Farmácia Básica (também contemplado no Programa Farmácia Popular do Brasil para HAS).",
        dispensingResponsibility: "Municípios (UBS — CBAF) e rede credenciada Farmácia Popular.",
        requiredDocuments: ["Receita médica válida", "Documento de identificação e CNS/CPF"],
        restrictionsNote: "Apresentações na RENAME 2024: comprimidos de 5 mg, 10 mg e 20 mg.",
        effectivePeriod: "Vigente (RENAME 2024 2ª ed.)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição), Anexo I — CBAF; PCDT ICFEr 2024.",
        sourceKey: "rename2024",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
  {
    ingredientSlug: "sacubitril-valsartana-sodica-hidratada",
    genericName: "Sacubitril Valsartana Sódica Hidratada",
    pharmacologicalClass: "Inibidor da Neprilisina e do Receptor de Angiotensina (INRA / ARNI)",
    primarySpecialtySlugs: ["cardiologia", "clinica-medica"],
    mechanismOfAction:
      "Associação em complexo supramolecular de sacubitril (pró-fármaco inibidor da neprilisina, aumentando peptídeos natriuréticos endógenos) com valsartana (bloqueador do receptor AT1 da angiotensina II), promovendo natriurese, vasodilatação e redução de fibrose e mortalidade cardiovascular na ICFEr.",
    indications:
      "Insuficiência cardíaca crônica sintomática com fração de ejeção reduzida (FEVE ≤ 40%, NYHA II–IV), em substituição a IECA/BRA ou como terapia de primeira linha (conforme diretriz e elegibilidade local).",
    renalAdjustment:
      "TFGe < 30 mL/min/1,73m²: iniciar com 24/26 mg 12/12h e titular com cautela monitorando creatinina e potássio. Dados limitados em diálise.",
    hepaticAdjustment:
      "Child-Pugh B: iniciar com 24/26 mg 12/12h. Child-Pugh C (insuficiência hepática grave): contraindicado.",
    contraindications:
      "Uso concomitante com IECA ou dentro de 36 horas após a última dose de IECA (risco grave de angioedema); história prévia de angioedema associado a IECA ou BRA; gestação; insuficiência hepática grave (Child-Pugh C); uso concomitante com alisquireno em pacientes com diabetes ou TFGe < 60 mL/min.",
    adverseReactions:
      "Hipotensão sintomática (mais frequente que com enalapril), hipercalemia, disfunção renal transitória, tontura, angioedema (raro, porém grave).",
    pregnancyLactation:
      "Gestação: CONTRAINDICADO (bloqueio SRAA causa toxicidade fetal grave). Lactação: não recomendado (risco potencial ao lactente).",
    pediatricUse:
      "Exige indicação e posologia específicas em cardiologia pediátrica; fora de sugestão automática.",
    geriatricUse:
      "Frequente necessidade de iniciar com 24/26 mg 12/12h se PAS limítrofe (< 100–110 mmHg) ou DRC.",
    specialPrecautions:
      "Atenção absoluta ao período de washout de 36 horas após suspensão de IECA antes da primeira dose. Na troca a partir de BRA (ex.: losartana), não é necessário washout de 36h. Aumenta níveis séricos de BNP (usar NT-proBNP para acompanhamento laboratorial de IC).",
    specialSituations:
      "Pacientes internados por IC aguda descompensada podem iniciar sacubitril/valsartana antes da alta após estabilização hemodinâmica (PAS ≥ 100 mmHg, sem inotrópicos IV ou aumento de diurético IV nas últimas 6–24h).",
    monitoring:
      "Pressão arterial, função renal (creatinina/TFGe), potássio sérico antes e 1–2 semanas após início e cada incremento de dose; utilizar NT-proBNP (não BNP) se biomarcador for solicitado.",
    brazilianDivergenceSummary:
      "Divergência de acesso no Brasil: ESC 2021 e SBC 2021 recomendam ARNI amplamente (inclusive de novo em pacientes selecionados), enquanto o PCDT ICFEr 2024 do SUS/CONITEC restringe o fornecimento pelo CEAF a critérios específicos (ex.: ICFEr NYHA II, FEVE ≤ 35%, idade/refratariedade ou falha terapêutica documentada — conferir critérios vigentes da portaria estadual/federal).",
    roleInIcfer: "INRA / ARNI — pilar modificador de mortalidade na ICFEr (superior ao IECA no PARADIGM-HF)",
    icferSourceLocation: "ESC 2021 Section 5.3.1 & Table 8; Atualização SBC 2021; PCDT ICFEr 2024 (CEAF)",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Table 8 (Sacubitril/valsartan 49/51 mg b.i.d., optional 24/26 mg b.i.d. → target 97/103 mg b.i.d.)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde / CONITEC. PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida (Portaria Conjunta SAES/SECTICS nº 10/2024).",
        location: "Critérios de elegibilidade CEAF — Sacubitril/valsartana",
        url: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:sacubitril-valsartana:icfer-padrao:adult",
        schemeTitle: "ICFEr — Esquema padrão (conversão de IECA/BRA em dose plena)",
        population: "adult",
        indicationContext: "ICFEr sintomática (FEVE ≤ 40%) em pacientes já tolerando dose moderada/alta de IECA ou BRA, com PAS estável",
        therapeuticGoal: "continuous",
        severityContext: "NYHA II–IV",
        careSetting: "Ambulatorial / Cardiologia",
        route: "Oral",
        startingDose: "49/51 mg (comprimido 100 mg)",
        maintenanceDose: "49/51 mg a 97/103 mg",
        targetDose: "97/103 mg (comprimido 200 mg) 12/12h",
        loadingDose: null,
        maxDose: "97/103 mg 12/12h (400 mg/dia totais)",
        doseUnit: "mg",
        frequency: "12/12h (2x/dia)",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Após 2–4 semanas na dose inicial de 49/51 mg 12/12h, escalonar para a dose-alvo de 97/103 mg 12/12h se tolerado.",
        specialPopulationNotes: "Obrigatório washout de 36 horas após última dose de IECA.",
        renalAdjustmentNote: "Se TFGe < 30 mL/min, utilizar o esquema inicial reduzido (24/26 mg 12/12h).",
        hepaticAdjustmentNote: "Child-Pugh B: iniciar com 24/26 mg 12/12h; Child-Pugh C: contraindicado.",
        brazilianAlignmentNote: "No SUS, dispensação via CEAF exige LME e atendimento aos critérios do PCDT ICFEr 2024.",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 (49/51 mg b.i.d. → 97/103 mg b.i.d.)",
        notes: "Comprimidos comerciais no Brasil rotulados como 50 mg (24/26), 100 mg (49/51) e 200 mg (97/103).",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:sacubitril-valsartana:icfer-reduzida:adult",
        schemeTitle: "ICFEr — Início com dose reduzida (virgem de IECA/BRA, PAS baixa ou DRC)",
        population: "special",
        indicationContext: "ICFEr em pacientes sem uso prévio de IECA/BRA, em dose baixa prévia, PAS 100–110 mmHg, DRC (TFGe < 30) ou Child-Pugh B",
        therapeuticGoal: "continuous",
        severityContext: "Alto risco de hipotensão / vulnerabilidade renal ou hepática",
        careSetting: "Ambulatorial / Pré-alta hospitalar estabilizada",
        route: "Oral",
        startingDose: "24/26 mg (comprimido 50 mg)",
        maintenanceDose: "49/51 mg a 97/103 mg",
        targetDose: "97/103 mg 12/12h (ou maior dose tolerada)",
        loadingDose: null,
        maxDose: "97/103 mg 12/12h",
        doseUnit: "mg",
        frequency: "12/12h (2x/dia)",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Dobrar a cada 2–4 semanas (24/26 → 49/51 → 97/103 mg 12/12h) conforme PA, creatinina e potássio.",
        specialPopulationNotes: "Preferido em idosos frágeis e após descompensação recente.",
        renalAdjustmentNote: "Indicado especificamente quando TFGe < 30 mL/min/1,73m².",
        hepaticAdjustmentNote: "Indicado em Child-Pugh B; contraindicado em Child-Pugh C.",
        brazilianAlignmentNote: "Compatível com ESC 2021 e SBC 2021; checar critérios CEAF no SUS.",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 footnote (24/26 mg b.i.d. optional starting dose)",
        notes: "Avaliar redução de diurético de alça se paciente estiver euvolêmico para prevenir hipotensão.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:sacubitril-valsartana:ceaf:pcdt2024",
        accessComponent: "ceaf_especializado",
        requiresPcdt: true,
        pcdtReferenceName: "PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição) — CEAF",
        coveredIndication: "ICFEr sintomática refratária ou conforme critérios de elegibilidade do PCDT ICFEr 2024",
        accessCriteria: "Exige comprovação documental de ICFEr (ecocardiograma com FEVE reduzida), classe funcional e demais critérios de inclusão do PCDT ICFEr 2024 via processo administrativo estadual.",
        dispensingResponsibility: "Secretarias Estaduais de Saúde — Farmácias do Componente Especializado (CEAF / Alto Custo).",
        requiredDocuments: [
          "LME (Laudo de Solicitação, Avaliação e Autorização de Medicamento do CEAF)",
          "Receita médica atualizada",
          "Termo de Esclarecimento e Responsabilidade (TER) assinado",
          "Laudo de ecocardiograma demonstrando FEVE conforme critério do PCDT",
          "Exames laboratoriais recentes (creatinina, potássio sérico)",
        ],
        restrictionsNote: "Apresentações na RENAME 2024 CEAF: 24/26 mg (50 mg), 49/51 mg (100 mg) e 97/103 mg (200 mg).",
        effectivePeriod: "Vigente (PCDT ICFEr 2024 / RENAME 2024 2ª ed.)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição) — CEAF; PCDT ICFEr Portaria Conjunta nº 10/2024.",
        sourceKey: "pcdtIcfer",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
  {
    ingredientSlug: "losartana-potassica",
    genericName: "Losartana Potássica",
    pharmacologicalClass: "Bloqueador do Receptor AT1 da Angiotensina II (BRA)",
    primarySpecialtySlugs: ["cardiologia", "clinica-medica", "nefrologia"],
    mechanismOfAction:
      "Antagonismo seletivo e competitivo dos receptores AT1 da angiotensina II, reduzindo vasoconstrição, secreção de aldosterona e remodelamento cardiovascular sem inibir a degradação de bradicinina (menor incidência de tosse seca que IECA).",
    indications:
      "Alternativa na ICFEr em pacientes intolerantes a IECA (ex.: tosse seca) quando ARNI não estiver disponível/indicado; hipertensão arterial sistêmica; proteção renal na nefropatia diabética proteinúrica.",
    renalAdjustment:
      "Sem ajuste inicial fixo, porém monitorar creatinina e potássio 1–2 semanas após início/titulação (especialmente se TFGe < 30 mL/min).",
    hepaticAdjustment:
      "Considerar dose inicial mais baixa (25 mg/dia) em pacientes com cirrose/disfunção hepática significativa devido a maior biodisponibilidade plasmática.",
    contraindications:
      "Gestação; uso concomitante com alisquireno em diabetes ou DRC; hipersensibilidade conhecida; evitar associação com IECA (duplo bloqueio SRAA aumenta hipercalemia e IRA sem benefício clínico).",
    adverseReactions:
      "Tontura, hipotensão, hipercalemia, elevação de creatinina, fadiga; angioedema é muito raro (menor que IECA, mas ainda possível).",
    pregnancyLactation:
      "Gestação: CONTRAINDICADO (toxicidade fetal grave por bloqueio SRAA). Lactação: dados limitados; preferir alternativas com mais evidência em lactantes.",
    pediatricUse:
      "Indicação pediátrica em HAS (≥ 6 anos) exige ajuste por peso (mg/kg); sem preenchimento automático nesta versão.",
    geriatricUse:
      "Geralmente bem tolerada; monitorar PA ortostática, função renal e potássio.",
    specialPrecautions:
      "Na ICFEr, evidência de redução de mortalidade com BRA é inferior à de ARNI e IECA — reservar como alternativa quando IECA não é tolerado e ARNI não é viável; buscar atingir dose-alvo plena (150 mg/dia conforme estudo HEAAL/ESC 2021).",
    specialSituations:
      "Não associar a IECA nem a sacubitril/valsartana (já contém valsartana).",
    monitoring:
      "Pressão arterial, creatinina/TFGe e potássio sérico 1–2 semanas após início/ajuste de dose.",
    brazilianDivergenceSummary:
      "Alinhado entre ESC 2021 (dose-alvo 150 mg/dia na ICFEr), SBC 2021 e RENAME 2024 (comprimido 50 mg no CBAF e Farmácia Popular).",
    roleInIcfer: "BRA — alternativa na ICFEr em casos de intolerância a IECA (quando ARNI indisponível)",
    icferSourceLocation: "ESC 2021 Table 8 (Losartan 50 mg o.d. → target 150 mg o.d.); PCDT ICFEr 2024",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Section 5.3 & Table 8 (Losartan: 50 mg o.d. → target 150 mg o.d.)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde. RENAME 2024 (2ª edição) e PCDT ICFEr 2024.",
        location: "Anexo I — CBAF (Losartana potássica 50 mg)",
        url: "https://bvsms.saude.gov.br/bvs/publicacoes/relacao_nacional_medicamentos_2024_2ed.pdf",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:losartana:icfer:adult",
        schemeTitle: "ICFEr — Alternativa em intolerância a IECA (ESC 2021)",
        population: "adult",
        indicationContext: "ICFEr em pacientes intolerantes a IECA (ex.: tosse) quando sacubitril/valsartana não é indicado/disponível",
        therapeuticGoal: "continuous",
        severityContext: "NYHA II–IV",
        careSetting: "Ambulatorial / APS",
        route: "Oral",
        startingDose: "50 mg (ou 25 mg se PAS limítrofe/idoso)",
        maintenanceDose: "50 a 150 mg",
        targetDose: "150 mg 1x/dia",
        loadingDose: null,
        maxDose: "150 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Aumentar gradualmente (50 → 100 → 150 mg/dia) a cada 2 semanas conforme tolerância pressórica, creatinina e potássio.",
        specialPopulationNotes: "Na ICFEr, dose-alvo de 150 mg/dia foi superior a 50 mg/dia no estudo HEAAL.",
        renalAdjustmentNote: "Monitorar creatinina e potássio em 1–2 semanas.",
        hepaticAdjustmentNote: "Iniciar com 25 mg/dia em hepatopatia moderada/grave.",
        brazilianAlignmentNote: "Disponível gratuitamente na UBS (CBAF 50 mg) e Farmácia Popular.",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 (Losartan 50 mg o.d. → target 150 mg o.d.)",
        notes: "Não combinar com IECA nem com sacubitril/valsartana.",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:losartana:has:adult",
        schemeTitle: "Hipertensão Arterial Sistêmica (adultos)",
        population: "adult",
        indicationContext: "Hipertensão arterial sistêmica e nefroproteção em DM2",
        therapeuticGoal: "continuous",
        severityContext: "Ambulatorial",
        careSetting: "Ambulatorial / APS",
        route: "Oral",
        startingDose: "50 mg",
        maintenanceDose: "50 a 100 mg/dia (1x/dia ou 12/12h)",
        targetDose: "50–100 mg/dia",
        loadingDose: null,
        maxDose: "100 mg/dia (HAS)",
        doseUnit: "mg",
        frequency: "1x/dia ou 12/12h",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Reavaliar controle pressórico em 2–4 semanas.",
        specialPopulationNotes: "Contraindicado na gestação.",
        renalAdjustmentNote: "Checar creatinina e K+.",
        hepaticAdjustmentNote: "Iniciar com 25 mg/dia em cirrose.",
        brazilianAlignmentNote: "CBAF/RENAME 2024 e Farmácia Popular.",
        sourceKey: null,
        sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA] Diretriz Brasileira de HAS (SBC) / Bula ANVISA",
        notes: "Fracionamento 12/12h pode melhorar cobertura de 24h em alguns hipertensos.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:losartana:cbaf:rename2024",
        accessComponent: "cbaf_atencao_basica",
        requiresPcdt: false,
        pcdtReferenceName: "PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "Hipertensão arterial sistêmica e ICFEr (alternativa a IECA)",
        accessCriteria: "Receita médica simples na UBS / Farmácia Básica e Programa Farmácia Popular do Brasil.",
        dispensingResponsibility: "Municípios (UBS — CBAF) e rede credenciada Farmácia Popular.",
        requiredDocuments: ["Receita médica válida", "Documento de identificação e CNS/CPF"],
        restrictionsNote: "Apresentação na RENAME 2024: comprimido 50 mg.",
        effectivePeriod: "Vigente (RENAME 2024 2ª ed.)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição), Anexo I — CBAF.",
        sourceKey: "rename2024",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
  {
    ingredientSlug: "espironolactona",
    genericName: "Espironolactona",
    pharmacologicalClass: "Antagonista do Receptor Mineralocorticoide (ARM) / Diurético poupador de potássio",
    primarySpecialtySlugs: ["cardiologia", "clinica-medica", "endocrinologia", "gastroenterologia"],
    mechanismOfAction:
      "Antagonismo competitivo do receptor mineralocorticoide (aldosterona) no túbulo coletor renal e no miocárdio, promovendo natriurese discreta com retenção de potássio e atenuação de fibrose miocárdica e arritmias.",
    indications:
      "Insuficiência cardíaca crônica com fração de ejeção reduzida (NYHA II–IV, pilar modificador de mortalidade); hipertensão arterial resistente; ascite cirrótica; hiperaldosteronismo primário.",
    renalAdjustment:
      "Evitar início se TFGe < 30 mL/min/1,73m² ou creatinina > 2,5 mg/dL (homens) / > 2,0 mg/dL (mulheres) ou K+ > 5,0 mEq/L. Se K+ subir para 5,5–5,9 mEq/L, reduzir dose pela metade; se ≥ 6,0 mEq/L, suspender imediatamente.",
    hepaticAdjustment:
      "Utilizada na ascite cirrótica (início geralmente 100 mg/dia associada a furosemida), monitorando rigorosamente eletrólitos, creatinina e encefalopatia.",
    contraindications:
      "Hipercalemia (K+ > 5,0–5,5 mEq/L no início); anúria ou lesão renal aguda; doença de Addison; uso concomitante com suplementação rotineira de potássio sem monitoramento estreito; gestação (efeito antiandrogênico).",
    adverseReactions:
      "Hipercalemia (principal risco grave, especialmente em combinação com IECA/BRA/ARNI e DRC), piora da função renal, ginecomastia/mastodinia em homens (efeito antiandrogênico — eplerenona é alternativa quando disponível), irregularidade menstrual.",
    pregnancyLactation:
      "Gestação: evitar (potencial efeito antiandrogênico/feminização de feto masculino em modelos animais). Lactação: canrenona (metabólito ativo) passa em quantidades mínimas; geralmente considerada compatível.",
    pediatricUse:
      "Uso pediátrico exige cálculo em mg/kg sob orientação especializada.",
    geriatricUse:
      "Maior risco de hipercalemia por redução fisiológica da TFGe; monitorar K+ e creatinina precocemente (em 1 semana).",
    specialPrecautions:
      "Suspender suplementação profilática de potássio ao iniciar espironolactona e evitar AINEs ou substitutos de sal ricos em KCl. Monitorar rigorosamente K+ e creatinina em 1 semana, 4 semanas e periodicamente.",
    specialSituations:
      "Em homens que desenvolvem ginecomastia dolorosa com espironolactona na ICFEr, diretrizes citam eplerenona (não incorporada amplamente no CBAF/SUS).",
    monitoring:
      "Potássio sérico e creatinina/TFGe antes do início, em 1 semana, 4 semanas, após qualquer ajuste de dose e a cada 3–6 meses na manutenção estável.",
    brazilianDivergenceSummary:
      "Alinhado entre ESC 2021, SBC 2021, PCDT ICFEr 2024 e RENAME 2024 (comprimidos de 25 mg e 100 mg disponíveis no CBAF). Divergência parcial quanto à alternativa eplerenona (não constante no CBAF).",
    roleInIcfer: "ARM — pilar modificador de mortalidade na ICFEr (1ª linha em NYHA II–IV)",
    icferSourceLocation: "ESC 2021 Table 8 (Spironolactone 25 mg o.d. → target 50 mg o.d.); PCDT ICFEr 2024",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Section 5.3.3 & Table 8 (Spironolactone 25 mg o.d. → 50 mg o.d.)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde / CONITEC. PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida (Portaria Conjunta SAES/SECTICS nº 10/2024).",
        location: "Seção de Tratamento Farmacológico — Antagonistas da Aldosterona",
        url: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:espironolactona:icfer:adult",
        schemeTitle: "ICFEr — Pilar ARM (ESC 2021 / SBC / PCDT ICFEr)",
        population: "adult",
        indicationContext: "ICFEr sintomática (FEVE ≤ 40%, NYHA II–IV) com K+ ≤ 5,0 mEq/L e TFGe ≥ 30 mL/min/1,73m²",
        therapeuticGoal: "continuous",
        severityContext: "NYHA II–IV",
        careSetting: "Ambulatorial / Hospitalar",
        route: "Oral",
        startingDose: "12,5–25 mg",
        maintenanceDose: "25 a 50 mg",
        targetDose: "25–50 mg 1x/dia",
        loadingDose: null,
        maxDose: "50 mg/dia (ICFEr)",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: "preferencialmente pela manhã com refeição",
        duration: "Uso contínuo",
        titrationSchedule: "Iniciar com 25 mg 1x/dia (ou 12,5 mg se TFGe 30–49 mL/min ou K+ limítrofe); reavaliar K+ e creatinina em 1 e 4 semanas antes de considerar 50 mg/dia.",
        specialPopulationNotes: "Alto risco de hipercalemia em idosos e DRC.",
        renalAdjustmentNote: "Contraindicado iniciar se TFGe < 30 mL/min ou K+ > 5,0 mEq/L.",
        hepaticAdjustmentNote: "Na cirrose com ascite, esquema próprio (início 100 mg/dia) distinto da ICFEr.",
        brazilianAlignmentNote: "Disponível na UBS via CBAF/RENAME 2024 (25 mg e 100 mg).",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 (Spironolactone 25 mg o.d. → target 50 mg o.d.)",
        notes: "Monitoramento laboratorial de K+ e creatinina é obrigatório.",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:espironolactona:has-resistente:adult",
        schemeTitle: "Hipertensão Arterial Resistente (4º fármaco)",
        population: "adult",
        indicationContext: "Hipertensão arterial resistente não controlada com 3 classes (incluindo diurético tiazídico)",
        therapeuticGoal: "continuous",
        severityContext: "HAS resistente",
        careSetting: "Ambulatorial",
        route: "Oral",
        startingDose: "25 mg",
        maintenanceDose: "25 a 50 mg",
        targetDose: "25–50 mg 1x/dia",
        loadingDose: null,
        maxDose: "50 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Avaliar PA e K+ após 4 semanas antes de escalonar de 25 para 50 mg/dia.",
        specialPopulationNotes: "Requer K+ basal < 4,5–5,0 mEq/L e TFGe ≥ 30 mL/min.",
        renalAdjustmentNote: "Evitar se TFGe < 30 mL/min.",
        hepaticAdjustmentNote: "Sem ajuste específico na HAS.",
        brazilianAlignmentNote: "Recomendado como 4º fármaco preferencial na Diretriz Brasileira de HAS (estudo PATHWAY-2).",
        sourceKey: null,
        sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA] Diretriz Brasileira de HAS (SBC) / Bula ANVISA",
        notes: "Monitorar ginecomastia e potássio.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:espironolactona:cbaf:rename2024",
        accessComponent: "cbaf_atencao_basica",
        requiresPcdt: false,
        pcdtReferenceName: "PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "ICFEr, HAS resistente, ascite cirrótica e hiperaldosteronismo",
        accessCriteria: "Receita médica simples na UBS / Farmácia Básica (CBAF).",
        dispensingResponsibility: "Municípios / Unidades Básicas de Saúde (CBAF).",
        requiredDocuments: ["Receita médica válida", "Documento de identificação e CNS"],
        restrictionsNote: "Apresentações na RENAME 2024: comprimidos de 25 mg e 100 mg.",
        effectivePeriod: "Vigente (RENAME 2024 2ª ed.)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição), Anexo I — CBAF; PCDT ICFEr 2024.",
        sourceKey: "rename2024",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
  {
    ingredientSlug: "dapagliflozina",
    genericName: "Dapagliflozina",
    pharmacologicalClass: "Inibidor do Cotransportador Sódio-Glicose tipo 2 (iSGLT2)",
    primarySpecialtySlugs: ["cardiologia", "endocrinologia", "nefrologia", "clinica-medica"],
    mechanismOfAction:
      "Inibição seletiva e reversível do SGLT2 no túbulo proximal renal, promovendo glicosúria e natriurese osmótica, melhora da hemodinâmica glomerular, redução de pré-carga/pós-carga e proteção cardiorrenal independente da presença de diabetes.",
    indications:
      "Insuficiência cardíaca crônica sintomática em todo o espectro da fração de ejeção (ICFEr, ICFElr e ICFEp — com ou sem diabetes); doença renal crônica (progressão de nefropatia); diabetes mellitus tipo 2.",
    renalAdjustment:
      "IC e DRC: pode ser iniciada com TFGe ≥ 25 mL/min/1,73m² (ou ≥ 20 conforme diretrizes/ensaios; manter mesmo se TFGe cair abaixo de 25 até diálise). Para controle glicêmico isolado em DM2, a eficácia hipoglicemiante diminui abaixo de TFGe 45 mL/min.",
    hepaticAdjustment:
      "Sem ajuste em insuficiência hepática leve a moderada; avaliar risco-benefício na grave (Child-Pugh C).",
    contraindications:
      "Diabetes mellitus tipo 1 (risco elevado de cetoacidose diabética euglicêmica); história de cetoacidose recorrente; hipersensibilidade grave; gestação e lactação; diálise.",
    adverseReactions:
      "Infecções genitais micóticas (candidíase vulvovaginal/balanite), infecção do trato urinário, depleção volêmica/hipotensão (especialmente em associação a diurético de alça e idosos), cetoacidose diabética euglicêmica (rara, porém grave), fasceíte necrosante do períneo (gangrena de Fournier — muito rara).",
    pregnancyLactation:
      "Gestação: não recomendado (especialmente 2º/3º trimestres — risco de alteração do desenvolvimento renal fetal em estudos animais). Lactação: não recomendado.",
    pediatricUse:
      "Uso pediátrico em DM2 (≥ 10 anos) apenas sob endocrinologia pediátrica; fora de preenchimento automático.",
    geriatricUse:
      "Atenção especial à hidratação e hipotensão ortostática em ≥ 75 anos ou usuários de furosemida.",
    specialPrecautions:
      "Orientar 'regras de dias de doença' (sick-day rules): suspender temporariamente em caso de jejum prolongado, vômitos/diarreia intensa, desidratação, sepse ou 3 dias antes de cirurgias de grande porte (prevenção de cetoacidose euglicêmica). Queda discreta inicial da TFGe (dip hemodinâmico de 3–5 mL/min) é esperada e reversível.",
    specialSituations:
      "Não necessita titulação de dose: a dose inicial de 10 mg 1x/dia já é a dose-alvo comprovada em desfechos duros (DAPA-HF, DELIVER, DAPA-CKD).",
    monitoring:
      "Estado volêmico/PA, função renal basal (sem necessidade de interrupção por dip inicial discreto), sintomas de infecção genital e sinais de cetoacidose em diabéticos (mesmo com glicemia normal).",
    brazilianDivergenceSummary:
      "Alinhada clinicamente entre ESC 2023, SBC 2021 e PCDT ICFEr 2024; porém no SUS a dispensação via CEAF/PCDT exige critérios específicos (LME + exames + critérios de PCDT de ICFEr, DM2 ou DRC), não sendo de retirada livre na UBS como enalapril ou carvedilol.",
    roleInIcfer: "iSGLT2 — pilar modificador de mortalidade e internações na ICFEr (dose fixa 10 mg/dia, com ou sem DM2)",
    icferSourceLocation: "ESC 2021 Table 8; ESC 2023 Focused Update; PCDT ICFEr 2024 (CEAF)",
    references: [
      {
        citation: "McDonagh TA et al. 2023 Focused Update of the 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2023;44(37):3627-3639.",
        location: "Section 2 & Recommendations for SGLT2 inhibitors across LVEF spectrum",
        url: "https://doi.org/10.1093/eurheartj/ehad195",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde / CONITEC. PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida (Portaria Conjunta SAES/SECTICS nº 10/2024) e RENAME 2024.",
        location: "Componente Especializado (CEAF) — Dapagliflozina 10 mg",
        url: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:dapagliflozina:icfer:adult",
        schemeTitle: "Insuficiência Cardíaca (ICFEr / ICFElr / ICFEp) — Dose fixa",
        population: "adult",
        indicationContext: "Insuficiência cardíaca crônica sintomática (independentemente de diabetes mellitus)",
        therapeuticGoal: "continuous",
        severityContext: "NYHA II–IV",
        careSetting: "Ambulatorial / Pré-alta hospitalar",
        route: "Oral",
        startingDose: "10 mg",
        maintenanceDose: "10 mg",
        targetDose: "10 mg 1x/dia (sem necessidade de titulação)",
        loadingDose: null,
        maxDose: "10 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: "qualquer horário, com ou sem alimentos",
        duration: "Uso contínuo",
        titrationSchedule: "Não requer titulação: iniciar diretamente na dose-alvo de 10 mg 1x/dia.",
        specialPopulationNotes: "Avaliar redução cautelosa de diurético de alça em pacientes já euvolêmicos.",
        renalAdjustmentNote: "Iniciar se TFGe ≥ 25 mL/min (bula/DAPA-CKD); não iniciar em diálise.",
        hepaticAdjustmentNote: "Sem ajuste em Child-Pugh A/B; cautela em Child-Pugh C.",
        brazilianAlignmentNote: "Incorporada ao SUS via CEAF (PCDT ICFEr 2024, PCDT DM2 2026 e PCDT DRC — exige LME).",
        sourceKey: "esc2023",
        sourceLocation: "ESC 2021 Table 8 & ESC 2023 Focused Update (10 mg o.d. fixed target dose)",
        notes: "Orientar higiene genital e suspensão temporária em jejum/cirurgia/desidratação.",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:dapagliflozina:dm2-drc:adult",
        schemeTitle: "Diabetes Mellitus Tipo 2 e Doença Renal Crônica (adultos)",
        population: "adult",
        indicationContext: "DM2 com alto risco cardiovascular/renal ou DRC albuminúrica",
        therapeuticGoal: "continuous",
        severityContext: "Ambulatorial",
        careSetting: "Ambulatorial / Endocrinologia / Nefrologia",
        route: "Oral",
        startingDose: "10 mg",
        maintenanceDose: "10 mg",
        targetDose: "10 mg 1x/dia",
        loadingDose: null,
        maxDose: "10 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Dose única fixa de 10 mg 1x/dia.",
        specialPopulationNotes: "Contraindicada em DM1; se associada a insulina ou sulfonilureia, monitorar hipoglicemia.",
        renalAdjustmentNote: "Efeito nefroprotetor mantido até TFGe 25 mL/min; efeito glicêmico reduzido se TFGe < 45 mL/min.",
        hepaticAdjustmentNote: "Cautela em Child-Pugh C.",
        brazilianAlignmentNote: "Contemplada no CEAF/SUS sob critérios dos PCDTs DM2 e DRC.",
        sourceKey: null,
        sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA] PCDT DM2 2026 / PCDT DRC / ADA Standards of Care",
        notes: "Verificar critérios etários/laboratoriais exigidos no LME estadual.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:dapagliflozina:ceaf:pcdt2024",
        accessComponent: "ceaf_especializado",
        requiresPcdt: true,
        pcdtReferenceName: "PCDT de ICFEr (2024), PCDT de DM2 (2026) e PCDT de DRC",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024 (ICFEr) / Portaria SCTIE nº 13/2026 (DM2)",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição) — CEAF",
        coveredIndication: "ICFEr, DM2 (sob critérios do PCDT) e DRC (sob critérios do PCDT)",
        accessCriteria: "Dispensação condicionada ao preenchimento dos critérios de inclusão do respectivo PCDT (ex.: ecocardiograma com FEVE ≤ 40% para ICFEr, ou exames comprobatórios para DM2/DRC).",
        dispensingResponsibility: "Secretarias Estaduais de Saúde — Farmácias do CEAF (e Farmácia Popular conforme critérios vigentes de DM2/doença CV).",
        requiredDocuments: [
          "LME preenchido e assinado",
          "Receita médica atualizada",
          "Termo de Esclarecimento e Responsabilidade (TER)",
          "Exames comprobatórios exigidos pelo PCDT (ecocardiograma para ICFEr; creatinina/TFGe; HbA1c/RAC quando aplicável)",
        ],
        restrictionsNote: "Apresentação na RENAME 2024: comprimido revestido de 10 mg.",
        effectivePeriod: "Vigente (RENAME 2024 2ª ed. / PCDTs 2024–2026)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição) — CEAF; PCDT ICFEr 2024.",
        sourceKey: "pcdtIcfer",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
  {
    ingredientSlug: "empagliflozina",
    genericName: "Empagliflozina",
    pharmacologicalClass: "Inibidor do Cotransportador Sódio-Glicose tipo 2 (iSGLT2)",
    primarySpecialtySlugs: ["cardiologia", "endocrinologia", "nefrologia", "clinica-medica"],
    mechanismOfAction:
      "Inibição seletiva do cotransportador SGLT2 renal no túbulo contorcido proximal, reduzindo reabsorção de glicose e sódio, promovendo proteção cardiovascular e renal comprovada (EMPEROR-Reduced, EMPEROR-Preserved, EMPA-KIDNEY) independentemente de diabetes.",
    indications:
      "Insuficiência cardíaca crônica sintomática em todo o espectro da fração de ejeção (ICFEr, ICFElr e ICFEp); doença renal crônica; diabetes mellitus tipo 2.",
    renalAdjustment:
      "Na IC e DRC, pode ser iniciada com TFGe ≥ 20 mL/min/1,73m² (EMPEROR / EMPA-KIDNEY). Não iniciar em pacientes em diálise.",
    hepaticAdjustment:
      "Sem ajuste em disfunção leve a moderada; não recomendada em insuficiência hepática grave.",
    contraindications:
      "Diabetes mellitus tipo 1; cetoacidose diabética; diálise; gestação e lactação; hipersensibilidade grave.",
    adverseReactions:
      "Infecções micóticas genitais, ITU, depleção volêmica/hipotensão ortostática, cetoacidose diabética euglicêmica (rara), gangrena de Fournier (muito rara).",
    pregnancyLactation:
      "Gestação e lactação: não recomendada.",
    pediatricUse:
      "Uso pediátrico em DM2 (≥ 10 anos) restrito a endocrinologia pediátrica; fora de sugestão automática.",
    geriatricUse:
      "Monitorar hidratação e pressão arterial em idosos ≥ 75 anos, especialmente se associada a diuréticos de alça.",
    specialPrecautions:
      "Suspender temporariamente em situações de risco para cetoacidose (jejum prolongado, cirurgias eletivas ≥ 3 dias antes, desidratação aguda, infecção grave).",
    specialSituations:
      "Dose fixa de 10 mg 1x/dia para IC e DRC (não há benefício adicional de 25 mg na IC; 25 mg é opção apenas para controle glicêmico adicional no DM2 com função renal preservada).",
    monitoring:
      "PA, volemia, creatinina/TFGe basal e clínica de infecções urogenitais ou cetoacidose.",
    brazilianDivergenceSummary:
      "Divergência importante de incorporação no SUS: embora recomendada em paridade com dapagliflozina pela ESC 2023 e SBC, a **RENAME 2024 contempla dapagliflozina** no CEAF/PCDT (empagliflozina não consta como item universal na RENAME 2024, sendo predominantemente de acesso comercial/privado no Brasil).",
    roleInIcfer: "iSGLT2 — pilar modificador de mortalidade e internações na ICFEr (dose fixa 10 mg/dia; acesso predominantemente privado no Brasil)",
    icferSourceLocation: "ESC 2021 Table 8; ESC 2023 Focused Update (EMPEROR-Reduced / EMPEROR-Preserved)",
    references: [
      {
        citation: "McDonagh TA et al. 2023 Focused Update of the 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2023;44(37):3627-3639.",
        location: "Section 2 — SGLT2 inhibitors (Empagliflozin 10 mg o.d.)",
        url: "https://doi.org/10.1093/eurheartj/ehad195",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde. RENAME 2024 (2ª edição) e PCDT ICFEr 2024.",
        location: "Verificação de elenco RENAME 2024 (iSGLT2 incorporado: dapagliflozina)",
        url: "https://bvsms.saude.gov.br/bvs/publicacoes/relacao_nacional_medicamentos_2024_2ed.pdf",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:empagliflozina:icfer:adult",
        schemeTitle: "Insuficiência Cardíaca (ICFEr / ICFElr / ICFEp) — Dose fixa",
        population: "adult",
        indicationContext: "Insuficiência cardíaca crônica sintomática (com ou sem DM2)",
        therapeuticGoal: "continuous",
        severityContext: "NYHA II–IV",
        careSetting: "Ambulatorial / Hospitalar pós-estabilização",
        route: "Oral",
        startingDose: "10 mg",
        maintenanceDose: "10 mg",
        targetDose: "10 mg 1x/dia",
        loadingDose: null,
        maxDose: "10 mg/dia (IC)",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: "com ou sem alimentos",
        duration: "Uso contínuo",
        titrationSchedule: "Não requer titulação na insuficiência cardíaca.",
        specialPopulationNotes: "Atentar para hipovolemia se combinada a furosemida.",
        renalAdjustmentNote: "Pode ser iniciada até TFGe ≥ 20 mL/min/1,73m² na IC/DRC.",
        hepaticAdjustmentNote: "Evitar em insuficiência hepática grave.",
        brazilianAlignmentNote: "Recomendada por ESC/SBC, mas não consta na RENAME 2024 (no SUS, o iSGLT2 disponibilizado via CEAF é dapagliflozina).",
        sourceKey: "esc2023",
        sourceLocation: "ESC 2021 Table 8 & ESC 2023 Focused Update (Empagliflozin 10 mg o.d.)",
        notes: "No SUS, considerar dapagliflozina 10 mg quando houver elegibilidade ao CEAF.",
        sortOrder: 10,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:empagliflozina:not-incorporated:rename2024",
        accessComponent: "not_incorporated_sus",
        requiresPcdt: false,
        pcdtReferenceName: null,
        pcdtVersion: null,
        pcdtUrl: null,
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "Não incorporada à RENAME 2024 nacional (alternativa da mesma classe no SUS: dapagliflozina via CEAF)",
        accessCriteria: "Não disponível no elenco federal da RENAME 2024; aquisição predominante na rede privada (verificar eventuais elencos estaduais específicos).",
        dispensingResponsibility: "Rede comercial/privada (fora do elenco federal RENAME 2024).",
        requiredDocuments: ["Receita médica simples (rede privada)"],
        restrictionsNote: "No SUS, o representante incorporado da classe iSGLT2 é a dapagliflozina 10 mg via CEAF.",
        effectivePeriod: "Verificado frente à RENAME 2024 (2ª edição)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição) — ausência no elenco federal.",
        sourceKey: "rename2024",
        localVariationWarning: "Não consta na RENAME 2024 federal; verificar se há incorporação estadual/municipal excepcional.",
      },
    ],
  },
  {
    ingredientSlug: "furosemida",
    genericName: "Furosemida",
    pharmacologicalClass: "Diurético de alça (inibidor do cotransportador Na+-K+-2Cl-)",
    primarySpecialtySlugs: ["cardiologia", "clinica-medica", "emergencia", "terapia-intensiva", "nefrologia"],
    mechanismOfAction:
      "Inibição do cotransportador Na+-K+-2Cl- (NKCC2) no ramo ascendente espesso da alça de Henle, gerando natriurese e diurese potentes para alívio rápido da congestão pulmonar e sistêmica.",
    indications:
      "Alívio de sinais e sintomas de congestão/sobrecarga volêmica na ICFEr e ICFEp (crônica e aguda descompensada); edema agudo de pulmão; edema por doença renal crônica, síndrome nefrótica ou cirrose hepática.",
    renalAdjustment:
      "Na DRC moderada a grave, a secreção tubular da furosemida diminui, frequentemente exigindo doses maiores para atingir o limiar diurético — titular conforme débito urinário e resposta clínica, sem automatismo.",
    hepaticAdjustment:
      "Na cirrose com ascite, usar em associação com espironolactona (razão clássica 40 mg furosemida : 100 mg espironolactona) para evitar hipocalemia e precipitação de encefalopatia hepática.",
    contraindications:
      "Anúria não responsiva; hipovolemia/desidratação grave; hipocalemia ou hiponatremia graves não corrigidas; coma/pré-coma hepático associado a distúrbio eletrolítico grave; alergia grave a furosemida.",
    adverseReactions:
      "Hipocalemia, hipomagnesemia, hiponatremia, alcalose metabólica, hipovolemia/azotemia pré-renal, hipotensão, hiperuricemia/gota, ototoxicidade (em altas doses IV rápidas ou associação a aminoglicosídeos).",
    pregnancyLactation:
      "Gestação: reservar para indicações claras (edema agudo/IC), evitando uso rotineiro em HAS gestacional pelo risco de hipoperfusão placentária. Lactação: pode suprimir a lactação em doses elevadas.",
    pediatricUse:
      "Uso pediátrico baseado em mg/kg sob supervisão pediátrica; não incluído em preenchimento automático.",
    geriatricUse:
      "Alto risco de desidratação, hipotensão ortostática, quedas e hipocalemia; usar a menor dose eficaz para manter euvolemia.",
    specialPrecautions:
      "Na IC crônica, furosemida **não reduz mortalidade isoladamente** — é terapia sintomática de congestão que deve acompanhar os 4 pilares modificadores de doença, na menor dose capaz de manter o paciente euvolêmico. Infusão IV em bolus rápido de altas doses aumenta risco de ototoxicidade.",
    specialSituations:
      "Na IC aguda descompensada em paciente que já usa furosemida VO, diretrizes (ESC 2021) orientam dose IV inicial de 1 a 2× a dose oral diária habitual, com reavaliação precoce da natriurese/débito urinário.",
    monitoring:
      "Peso corporal diário, balanço hídrico/débito urinário, pressão arterial, potássio, sódio, magnésio e creatinina/ureia séricos.",
    brazilianDivergenceSummary:
      "Totalmente alinhado entre ESC 2021, SBC 2021, PCDT ICFEr 2024 e RENAME 2024 (comprimido 40 mg no CBAF e solução injetável 10 mg/mL no Componente Hospitalar).",
    roleInIcfer: "Diurético de alça — controle de congestão na ICFEr (terapia sintomática na menor dose eficaz)",
    icferSourceLocation: "ESC 2021 Section 5.3.5 & Table 9 (Loop diuretics); PCDT ICFEr 2024",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Section 5.3.5 & Table 9 (Furosemide: initial 20–40 mg, usual 40–240 mg/day) & Section 11.3.2 (Acute HF IV diuretics)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde. RENAME 2024 (2ª edição) e PCDT ICFEr 2024.",
        location: "Anexo I — CBAF (Furosemida 40 mg comp.) e Componente Hospitalar (10 mg/mL inj.)",
        url: "https://bvsms.saude.gov.br/bvs/publicacoes/relacao_nacional_medicamentos_2024_2ed.pdf",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:furosemida:icfer-ambulatorial:adult",
        schemeTitle: "IC crônica — Manutenção ambulatorial para controle de congestão (VO)",
        population: "adult",
        indicationContext: "Sobrecarga volêmica/congestão ambulatorial na insuficiência cardíaca",
        therapeuticGoal: "maintenance",
        severityContext: "Congestão leve a moderada ambulatorial",
        careSetting: "Ambulatorial / APS",
        route: "Oral",
        startingDose: "20–40 mg",
        maintenanceDose: "40 a 240 mg/dia (em 1 ou 2 tomadas)",
        targetDose: "Menor dose que mantenha euvolemia",
        loadingDose: null,
        maxDose: "Individualizada conforme resposta clínica e função renal",
        doseUnit: "mg",
        frequency: "1x/dia ou 12/12h",
        doseInterval: "manhã (e início da tarde se 2x/dia, evitando noctúria)",
        duration: "Conforme estado volêmico (reavaliar continuamente)",
        titrationSchedule: "Ajustar conforme peso diário, edema, ortopneia e eletrólitos; reduzir se sinais de depleção volêmica.",
        specialPopulationNotes: "Atenção redobrada em idosos e uso concomitante com digoxina (risco de hipocalemia).",
        renalAdjustmentNote: "DRC frequentemente requer doses maiores para atingir efeito diurético.",
        hepaticAdjustmentNote: "Na ascite cirrótica, combinar com espironolactona e evitar diurese excessiva.",
        brazilianAlignmentNote: "Disponível na UBS via CBAF/RENAME 2024 (comprimido 40 mg).",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 9 (Furosemide 20–40 mg initial; usual 40–240 mg/day)",
        notes: "Não substitui os 4 pilares modificadores de mortalidade na ICFEr.",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:furosemida:ic-aguda-iv:adult",
        schemeTitle: "IC aguda descompensada com congestão — Uso hospitalar (IV)",
        population: "adult",
        indicationContext: "Descompensação aguda de insuficiência cardíaca com sobrecarga volêmica/edema pulmonar",
        therapeuticGoal: "rescue",
        severityContext: "Moderada a grave / Urgência-Hospitalar",
        careSetting: "Pronto-Socorro / Enfermaria / UTI",
        route: "Intravenosa (IV)",
        startingDose: "20–40 mg IV (virgem de diurético) ou 1–2× a dose oral diária habitual em bolus IV",
        maintenanceDose: "Conforme resposta diurética (sódio urinário em 2h / débito urinário em 6h)",
        targetDose: "Descongestão clínica completa",
        loadingDose: "20–40 mg IV (ou 1–2× dose VO diária)",
        maxDose: "Conforme protocolo hospitalar e resposta renal",
        doseUnit: "mg",
        frequency: "Bolus IV intermitente (ex.: 12/12h ou 8/8h) ou infusão contínua",
        doseInterval: "reavaliar débito urinário após 2–6h",
        duration: "Durante fase aguda de congestão até transição segura para VO",
        titrationSchedule: "Se débito urinário < 100–150 mL/h após 6h ou Na+ urinário < 50–70 mEq/L em 2h, dobrar dose IV conforme algoritmo ESC 2021.",
        specialPopulationNotes: "Administrar lentamente para evitar ototoxicidade em doses altas.",
        renalAdjustmentNote: "Monitorar creatinina e potássio diariamente em ambiente hospitalar.",
        hepaticAdjustmentNote: "Cautela em hepatopatas descompensados.",
        brazilianAlignmentNote: "Solução injetável 10 mg/mL (ampola 2 mL) amplamente padronizada no SUS hospitalar/UPA.",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Section 11.3.2 & Figure 10 (Diuretic therapy in acute HF)",
        notes: "Atenção: apresentação injetável é de uso hospitalar/emergência — não prescrever para autoadministração domiciliar.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:furosemida:cbaf:rename2024",
        accessComponent: "cbaf_atencao_basica",
        requiresPcdt: false,
        pcdtReferenceName: "PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "Congestão na insuficiência cardíaca e estados edematosos",
        accessCriteria: "Receita médica simples na UBS (comprimido 40 mg via CBAF); ampola 10 mg/mL disponível em UPAs e hospitais do SUS.",
        dispensingResponsibility: "Municípios (UBS — CBAF) e rede hospitalar/urgência do SUS.",
        requiredDocuments: ["Receita médica válida", "Documento de identificação e CNS"],
        restrictionsNote: "RENAME 2024: comprimido 40 mg (CBAF) e solução injetável 10 mg/mL (uso hospitalar).",
        effectivePeriod: "Vigente (RENAME 2024 2ª ed.)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição), Anexo I — CBAF / Hospitalar.",
        sourceKey: "rename2024",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
  {
    ingredientSlug: "hemifumarato-de-bisoprolol",
    genericName: "Hemifumarato de Bisoprolol",
    pharmacologicalClass: "Betabloqueador cardiosseletivo (β1-seletivo)",
    primarySpecialtySlugs: ["cardiologia", "clinica-medica", "pneumologia", "geriatria"],
    mechanismOfAction:
      "Antagonismo altamente seletivo dos receptores β1-adrenérgicos cardíacos (sem atividade simpaticomimética intrínseca), reduzindo frequência cardíaca, demanda miocárdica de oxigênio e mortalidade por morte súbita e progressão na ICFEr, com menor risco de broncoespasmo que agentes não seletivos.",
    indications:
      "Insuficiência cardíaca crônica estável com fração de ejeção reduzida (ICFEr, pilar de 1ª linha — estudo CIBIS-II); controle de frequência ventricular na fibrilação atrial; angina estável; hipertensão arterial sistêmica.",
    renalAdjustment:
      "Excreção equilibrada (50% renal / 50% hepática). Em DRC grave (ClCr < 20 mL/min), dose máxima usual recomendada não deve exceder 10 mg/dia; titular lentamente.",
    hepaticAdjustment:
      "Em insuficiência hepática grave, dose máxima usual não deve exceder 10 mg/dia; monitorar FC e PA.",
    contraindications:
      "IC aguda descompensada com choque ou necessidade de inotrópicos IV; bloqueio AV de 2º/3º grau sem marca-passo; bradicardia sintomática (< 50 bpm); doença do nó sinusal; asma grave descontrolada.",
    adverseReactions:
      "Bradicardia, hipotensão, fadiga, tontura, extremidades frias, piora transitória da IC na iniciação; menor incidência de broncoespasmo que betabloqueadores não seletivos (preferido na coexistência de DPOC).",
    pregnancyLactation:
      "Gestação: risco de bradicardia fetal, restrição de crescimento e hipoglicemia neonatal; avaliar risco-benefício. Lactação: dados limitados; monitorar lactente.",
    pediatricUse:
      "Uso pediátrico não estabelecido em rotina geral; fora de sugestão automática.",
    geriatricUse:
      "Iniciar com 1,25 mg 1x/dia e escalonar lentamente; excelente opção em idosos com DPOC concomitante.",
    specialPrecautions:
      "Nunca suspender abruptamente. Na DPOC coexistente com ICFEr, bisoprolol (β1-seletivo) é frequentemente preferido ao carvedilol pela maior seletividade β1.",
    specialSituations:
      "Posologia em tomada única diária (1x/dia) pode favorecer adesão terapêutica em pacientes polimedicados.",
    monitoring:
      "Frequência cardíaca, pressão arterial e sinais de congestão a cada incremento (intervalo mínimo de 2 semanas).",
    brazilianDivergenceSummary:
      "Divergência prática de acesso no SUS: embora bisoprolol seja betabloqueador pilar de 1ª linha na ESC 2021, SBC 2021 e citado no PCDT ICFEr, a **RENAME 2024 disponibiliza carvedilol e succinato de metoprolol no CBAF** (bisoprolol não consta na RENAME 2024 federal — acesso predominante via rede privada ou programas municipais/estaduais específicos).",
    roleInIcfer: "Betabloqueador β1-seletivo — pilar modificador de mortalidade na ICFEr (preferido se DPOC concomitante)",
    icferSourceLocation: "ESC 2021 Table 8 (Bisoprolol 1.25 mg o.d. → target 10 mg o.d.); Atualização SBC 2021",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Section 5.3.2 & Table 8 (Bisoprolol 1.25 mg o.d. → target 10 mg o.d.)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Marcondes-Braga FG et al. Atualização de Tópicos Emergentes da Diretriz Brasileira de Insuficiência Cardíaca – 2021. Arq Bras Cardiol. 2021;116(6):1174-1212.",
        location: "Terapia com Betabloqueadores na ICFEr",
        url: "https://doi.org/10.36660/abc.20210367",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:bisoprolol:icfer:adult",
        schemeTitle: "ICFEr — Iniciação, titulação e dose-alvo (ESC 2021 / CIBIS-II)",
        population: "adult",
        indicationContext: "Insuficiência cardíaca crônica estável com FEVE ≤ 40%",
        therapeuticGoal: "continuous",
        severityContext: "NYHA II–IV estável",
        careSetting: "Ambulatorial",
        route: "Oral",
        startingDose: "1,25 mg",
        maintenanceDose: "2,5 a 10 mg",
        targetDose: "10 mg 1x/dia",
        loadingDose: null,
        maxDose: "10 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: "preferencialmente pela manhã",
        duration: "Uso contínuo",
        titrationSchedule: "Escalonar a cada ≥ 2 semanas (1,25 → 2,5 → 3,75 → 5 → 7,5 → 10 mg 1x/dia) conforme FC, PA e sintomas.",
        specialPopulationNotes: "Preferido ao carvedilol quando há DPOC concomitante.",
        renalAdjustmentNote: "Em ClCr < 20 mL/min, não exceder 10 mg/dia.",
        hepaticAdjustmentNote: "Em hepatopatia grave, não exceder 10 mg/dia.",
        brazilianAlignmentNote: "Não consta na RENAME 2024 federal (alternativas β-bloqueadoras no CBAF/SUS: carvedilol e succinato de metoprolol).",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 (Bisoprolol 1.25 mg o.d. → target 10 mg o.d.)",
        notes: "Tomada única diária facilita adesão.",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:bisoprolol:fa-controle-fc:adult",
        schemeTitle: "Fibrilação Atrial — Controle de frequência ventricular (adultos)",
        population: "adult",
        indicationContext: "Controle de frequência cardíaca em fibrilação atrial crônica",
        therapeuticGoal: "continuous",
        severityContext: "Ambulatorial estável",
        careSetting: "Ambulatorial / Cardiologia",
        route: "Oral",
        startingDose: "2,5–5 mg",
        maintenanceDose: "5 a 10 mg",
        targetDose: "FC em repouso < 110 bpm (estratégia leniente) ou < 80 bpm (estrita)",
        loadingDose: null,
        maxDose: "10 mg/dia",
        doseUnit: "mg",
        frequency: "1x/dia",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Ajustar conforme resposta da FC de repouso e tolerância.",
        specialPopulationNotes: "Evitar associação com verapamil/diltiazem IV ou VO pelo risco de bloqueio AV grave.",
        renalAdjustmentNote: "Limite 10 mg/dia em DRC grave.",
        hepaticAdjustmentNote: "Limite 10 mg/dia em hepatopatia grave.",
        brazilianAlignmentNote: "Alinhado às diretrizes de FA da SBC/ESC.",
        sourceKey: null,
        sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA] ESC 2024 AF Guidelines / Diretriz Brasileira de FA (SBC)",
        notes: "Confirmar ausência de pré-excitação (WPW) antes de bloqueadores nodais.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:bisoprolol:not-incorporated:rename2024",
        accessComponent: "not_incorporated_sus",
        requiresPcdt: false,
        pcdtReferenceName: null,
        pcdtVersion: null,
        pcdtUrl: null,
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "Não constante na RENAME 2024 federal (betabloqueadores no CBAF para ICFEr: carvedilol e succinato de metoprolol)",
        accessCriteria: "Acesso predominante via rede privada ou eventuais elencos municipais (REMUME).",
        dispensingResponsibility: "Rede privada / verificar REMUME local.",
        requiredDocuments: ["Receita médica simples"],
        restrictionsNote: "No CBAF/SUS federal, carvedilol e succinato de metoprolol são os betabloqueadores disponíveis para ICFEr.",
        effectivePeriod: "Verificado frente à RENAME 2024 (2ª edição)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição) — ausência no elenco federal.",
        sourceKey: "rename2024",
        localVariationWarning: "Não consta na RENAME 2024 federal; conferir se há oferta na REMUME local.",
      },
    ],
  },
  {
    ingredientSlug: "cloridrato-de-hidralazina",
    genericName: "Cloridrato de Hidralazina",
    pharmacologicalClass: "Vasodilatador arterial direto",
    primarySpecialtySlugs: ["cardiologia", "ginecologia-e-obstetricia", "clinica-medica", "emergencia"],
    mechanismOfAction:
      "Relaxamento direto da musculatura lisa arteriolar periférica (redução da resistência vascular sistêmica e pós-carga). Na ICFEr, associada ao dinitrato de isossorbida, reduz pré e pós-carga e melhora a biodisponibilidade de óxido nítrico.",
    indications:
      "ICFEr sintomática (em associação com dinitrato de isossorbida) em pacientes que não toleram IECA/BRA/ARNI (ex.: hipercalemia ou DRC avançada) ou em pacientes autodeclarados negros com sintomas persistentes apesar de terapia otimizada; hipertensão arterial resistente; hipertensão gestacional e emergência hipertensiva na pré-eclâmpsia (forma IV).",
    renalAdjustment:
      "Em DRC avançada (TFGe < 30 mL/min), a eliminação pode ser prolongada; iniciar com doses menores e ampliar intervalo conforme PA.",
    hepaticAdjustment:
      "Metabolismo por acetilação hepática; cautela em insuficiência hepática grave.",
    contraindications:
      "Doença arterial coronariana grave com angina instável sem proteção betabloqueadora (risco de taquicardia reflexa); dissecção aórtica aguda; lúpus eritematoso sistêmico idiopático; estenose mitral reumática; taquicardia grave.",
    adverseReactions:
      "Cefaleia, taquicardia reflexa, palpitações, rubor facial, hipotensão postural, edema periférico, lúpus induzido por fármaco (especialmente em doses > 200 mg/dia e acetiladores lentos).",
    pregnancyLactation:
      "Gestação: amplamente utilizada no manejo de hipertensão na gestação e pré-eclâmpsia grave (alternativa consolidada na obstetrícia brasileira). Lactação: considerada compatível com amamentação.",
    pediatricUse:
      "Uso pediátrico exige cálculo em mg/kg sob orientação especializada.",
    geriatricUse:
      "Atenção a hipotensão ortostática e isquemia coronariana precipitada por taquicardia reflexa.",
    specialPrecautions:
      "Na ICFEr, usar **sempre em combinação com dinitrato de isossorbida** (isoladamente não demonstrou benefício de mortalidade) e monitorar adesão pela necessidade de múltiplas tomadas diárias (8/8h).",
    specialSituations:
      "Uma das opções mais seguras na gestação quando IECA/BRA/ARNI são contraindicados.",
    monitoring:
      "Pressão arterial, frequência cardíaca e sinais clínicos de lúpus induzido por droga (artralgia, febre, serosite) em uso prolongado de doses elevadas.",
    brazilianDivergenceSummary:
      "Alinhado entre ESC 2021, SBC 2021, PCDT ICFEr 2024 e RENAME 2024 (comprimidos de 25 mg e 50 mg no CBAF e solução injetável 20 mg/mL no Componente Hospitalar/Obstétrico).",
    roleInIcfer: "Vasodilatador arterial — associado a dinitrato de isossorbida na ICFEr em intolerantes a IECA/BRA/ARNI ou sintomas persistentes (A-HeFT)",
    icferSourceLocation: "ESC 2021 Section 5.4 & Table 8 (Hydralazine 37.5 mg t.i.d. → target 75 mg t.i.d.); PCDT ICFEr 2024",
    references: [
      {
        citation: "McDonagh TA et al. 2021 ESC Guidelines for the diagnosis and treatment of acute and chronic heart failure. Eur Heart J. 2021;42(36):3599-3726.",
        location: "Section 5.4 & Table 8 (Hydralazine + Isosorbide dinitrate)",
        url: "https://doi.org/10.1093/eurheartj/ehab368",
        scope: "international",
      },
      {
        citation: "Ministério da Saúde. RENAME 2024 (2ª edição) e Manual de Gestação de Alto Risco / PCDT ICFEr 2024.",
        location: "Anexo I — CBAF (Hidralazina 25 mg e 50 mg) e Hospitalar (20 mg/mL inj.)",
        url: "https://bvsms.saude.gov.br/bvs/publicacoes/relacao_nacional_medicamentos_2024_2ed.pdf",
        scope: "brazilian",
      },
    ],
    schemes: [
      {
        dedupKey: "dosage:hidralazina:icfer-nitrato:adult",
        schemeTitle: "ICFEr — Associada a dinitrato de isossorbida (intolerância a IECA/BRA ou A-HeFT)",
        population: "adult",
        indicationContext: "ICFEr sintomática com intolerância/contraindicação a IECA/BRA/ARNI ou sintomas persistentes em pacientes autodeclarados negros",
        therapeuticGoal: "continuous",
        severityContext: "NYHA III–IV / Intolerância a SRAA",
        careSetting: "Ambulatorial / Cardiologia",
        route: "Oral",
        startingDose: "25 mg (ou 37,5 mg conforme fração disponível)",
        maintenanceDose: "25 a 75 mg",
        targetDose: "75 mg 8/8h (sempre associada a dinitrato de isossorbida)",
        loadingDose: null,
        maxDose: "300 mg/dia (evitar > 200 mg/dia sem monitorar risco de lúpus fármaco-induzido)",
        doseUnit: "mg",
        frequency: "8/8h (3x/dia)",
        doseInterval: null,
        duration: "Uso contínuo",
        titrationSchedule: "Aumentar gradualmente a cada 2 semanas (25 → 50 → 75 mg 8/8h) conforme PA e tolerabilidade (cefaleia/taquicardia).",
        specialPopulationNotes: "No Brasil, apresentações padronizadas são de 25 mg e 50 mg (não há comprimido de 37,5 mg na RENAME).",
        renalAdjustmentNote: "Titular com cautela na DRC grave.",
        hepaticAdjustmentNote: "Cautela em hepatopatia grave.",
        brazilianAlignmentNote: "Consta na RENAME 2024 (CBAF: 25 mg e 50 mg) e no PCDT ICFEr 2024.",
        sourceKey: "esc2021",
        sourceLocation: "ESC 2021 Table 8 (Hydralazine 37.5 mg t.i.d. → target 75 mg t.i.d.) adaptado às concentrações 25/50 mg do Brasil",
        notes: "Associar sempre a nitrato (ex.: dinitrato de isossorbida) na ICFEr.",
        sortOrder: 10,
      },
      {
        dedupKey: "dosage:hidralazina:obstetricia-vo:pregnant",
        schemeTitle: "Hipertensão na Gestação — Uso oral (população obstétrica)",
        population: "pregnant",
        indicationContext: "Controle pressórico oral na gestação (alternativa ou adjuvante em HAS gestacional)",
        therapeuticGoal: "treatment",
        severityContext: "Ambulatorial obstétrico (não emergência)",
        careSetting: "Pré-natal de alto risco / Obstetrícia",
        route: "Oral",
        startingDose: "25 mg",
        maintenanceDose: "25 a 50 mg",
        targetDose: "Controle pressórico seguro sem hipotensão materna",
        loadingDose: null,
        maxDose: "200 mg/dia",
        doseUnit: "mg",
        frequency: "8/8h ou 6/6h",
        doseInterval: null,
        duration: "Durante a gestação conforme acompanhamento obstétrico",
        titrationSchedule: "Titular conforme PA materna e bem-estar fetal; crises hipertensivas graves (≥ 160/110 mmHg) exigem protocolo hospitalar IV específico.",
        specialPopulationNotes: "População estritamente gestante; diferenciar do protocolo de emergência hipertensiva IV (5 mg IV lento a cada 20 min).",
        renalAdjustmentNote: "Avaliar função renal e proteinúria (rastreio de pré-eclâmpsia).",
        hepaticAdjustmentNote: "Avaliar transaminases (descartar síndrome HELLP).",
        brazilianAlignmentNote: "Contemplada no Manual de Gestação de Alto Risco (MS) e na RENAME 2024.",
        sourceKey: null,
        sourceLocation: "[PENDENTE DE CONFERÊNCIA E VÍNCULO DE FONTE PRIMÁRIA] Manual de Gestação de Alto Risco — Ministério da Saúde",
        notes: "Crise hipertensiva grave na pré-eclâmpsia requer manejo hospitalar imediato.",
        sortOrder: 20,
      },
    ],
    susRecords: [
      {
        dedupKey: "sus:hidralazina:cbaf:rename2024",
        accessComponent: "cbaf_atencao_basica",
        requiresPcdt: false,
        pcdtReferenceName: "PCDT da Insuficiência Cardíaca com Fração de Ejeção Reduzida",
        pcdtVersion: "Portaria Conjunta SAES/SECTICS nº 10/2024",
        pcdtUrl: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        renameEdition: "RENAME 2024 (2ª edição)",
        coveredIndication: "ICFEr (associada a nitrato), HAS resistente e hipertensão na gestação",
        accessCriteria: "Receita médica simples na UBS (comprimidos 25 mg e 50 mg via CBAF); ampola 20 mg/mL na rede hospitalar/maternidades do SUS.",
        dispensingResponsibility: "Municípios (UBS — CBAF) e hospitais/maternidades do SUS.",
        requiredDocuments: ["Receita médica válida", "Documento de identificação e CNS"],
        restrictionsNote: "RENAME 2024: comprimidos 25 mg e 50 mg (CBAF); solução injetável 20 mg/mL (hospitalar).",
        effectivePeriod: "Vigente (RENAME 2024 2ª ed.)",
        sourceCitation: "Ministério da Saúde. RENAME 2024 (2ª edição), Anexo I — CBAF / Hospitalar.",
        sourceKey: "rename2024",
        localVariationWarning: LOCAL_SUS_WARNING,
      },
    ],
  },
];

interface InteractionSeedSpec {
  readonly dedupKey: string;
  readonly ingredientASlug: string;
  readonly ingredientBSlug: string | null;
  readonly interactingSubstanceName: string;
  readonly severity: "contraindicated" | "major" | "moderate" | "minor";
  readonly evidenceLevel: "confirmed" | "potential" | "theoretical" | "insufficient_data";
  readonly mechanism: string;
  readonly clinicalEffect: string;
  readonly management: string;
  readonly populationContext: string;
  readonly sourceCitation: string;
  readonly sourceLocation: string;
}

const INTERACTIONS: readonly InteractionSeedSpec[] = [
  {
    dedupKey: "inter:enalapril:sacubitril-valsartana",
    ingredientASlug: "maleato-de-enalapril",
    ingredientBSlug: "sacubitril-valsartana-sodica-hidratada",
    interactingSubstanceName: "Sacubitril + Valsartana",
    severity: "contraindicated",
    evidenceLevel: "confirmed",
    mechanism: "Inibição simultânea da ECA e da neprilisina leva a acúmulo sinérgico de bradicinina.",
    clinicalEffect: "Risco elevado de angioedema grave com obstrução de vias aéreas potencialmente fatal.",
    management: "CONTRAINDICADA a coadministração. Respeitar obrigatoriamente período mínimo de washout de 36 horas entre a suspensão do IECA e a primeira dose de sacubitril/valsartana (e vice-versa).",
    populationContext: "Todos os pacientes com ICFEr ou HAS",
    sourceCitation: "ESC 2021 Heart Failure Guidelines; Bula ANVISA Entresto/Enalapril.",
    sourceLocation: "ESC 2021 Section 5.3.1 (36-hour washout mandatory)",
  },
  {
    dedupKey: "inter:sacubitril-valsartana:enalapril",
    ingredientASlug: "sacubitril-valsartana-sodica-hidratada",
    ingredientBSlug: "maleato-de-enalapril",
    interactingSubstanceName: "Maleato de Enalapril (e demais IECA)",
    severity: "contraindicated",
    evidenceLevel: "confirmed",
    mechanism: "Inibição dupla de neprilisina + ECA promove acúmulo acentuado de bradicinina.",
    clinicalEffect: "Alto risco de angioedema grave e hipotensão severa.",
    management: "CONTRAINDICADA. Aguardar no mínimo 36 horas após última dose de qualquer IECA antes de iniciar sacubitril/valsartana.",
    populationContext: "Todos os pacientes",
    sourceCitation: "ESC 2021 Heart Failure Guidelines; Bula oficial ANVISA.",
    sourceLocation: "ESC 2021 Section 5.3.1",
  },
  {
    dedupKey: "inter:enalapril:losartana",
    ingredientASlug: "maleato-de-enalapril",
    ingredientBSlug: "losartana-potassica",
    interactingSubstanceName: "Losartana Potássica (duplo bloqueio SRAA — IECA + BRA)",
    severity: "contraindicated",
    evidenceLevel: "confirmed",
    mechanism: "Bloqueio redundante do sistema renina-angiotensina-aldosterona.",
    clinicalEffect: "Aumento significativo de hipercalemia, hipotensão e lesão renal aguda sem ganho adicional de sobrevida (estudo ONTARGET).",
    management: "Evitar associação de IECA com BRA. Escolher apenas um bloqueador SRAA (IECA, BRA ou ARNI).",
    populationContext: "ICFEr, HAS e DRC",
    sourceCitation: "ESC 2021 Heart Failure Guidelines; KDIGO CKD Guidelines.",
    sourceLocation: "ESC 2021 Section 5.3 (Avoid dual RAAS blockade)",
  },
  {
    dedupKey: "inter:enalapril:espironolactona",
    ingredientASlug: "maleato-de-enalapril",
    ingredientBSlug: "espironolactona",
    interactingSubstanceName: "Espironolactona",
    severity: "major",
    evidenceLevel: "confirmed",
    mechanism: "Redução aditiva da excreção renal de potássio (menor aldosterona + antagonismo mineralocorticoide).",
    clinicalEffect: "Hipercalemia potencialmente arritmogênica e elevação de creatinina, especialmente em idosos, diabéticos e DRC.",
    management: "Associação terapêutica padrão na ICFEr, porém exige monitoramento obrigatório de K+ e creatinina em 1 semana, 4 semanas e periodicamente; suspender suplementos de K+ e evitar AINEs.",
    populationContext: "ICFEr (atenção redobrada se TFGe < 45 mL/min ou idosos)",
    sourceCitation: "ESC 2021 Heart Failure Guidelines; PCDT ICFEr 2024.",
    sourceLocation: "ESC 2021 Section 5.3.3 & Web Table",
  },
  {
    dedupKey: "inter:sacubitril-valsartana:espironolactona",
    ingredientASlug: "sacubitril-valsartana-sodica-hidratada",
    ingredientBSlug: "espironolactona",
    interactingSubstanceName: "Espironolactona",
    severity: "major",
    evidenceLevel: "confirmed",
    mechanism: "Efeito aditivo poupador de potássio (valsartana + antagonismo mineralocorticoide).",
    clinicalEffect: "Risco aumentado de hipercalemia e hipotensão.",
    management: "Associação terapêutica recomendada na ICFEr sob monitorização estrita de potássio sérico, creatinina e PA.",
    populationContext: "ICFEr (sobretudo DRC e idosos)",
    sourceCitation: "ESC 2021 Heart Failure Guidelines.",
    sourceLocation: "ESC 2021 Section 5.3",
  },
  {
    dedupKey: "inter:losartana:espironolactona",
    ingredientASlug: "losartana-potassica",
    ingredientBSlug: "espironolactona",
    interactingSubstanceName: "Espironolactona",
    severity: "major",
    evidenceLevel: "confirmed",
    mechanism: "Inibição combinada da síntese/ação da aldosterona reduzindo excreção distal de potássio.",
    clinicalEffect: "Hipercalemia e piora da função renal.",
    management: "Monitorar K+ e creatinina em 1–2 semanas após início ou ajuste de dose; evitar suplementação de potássio.",
    populationContext: "ICFEr, HAS resistente e DRC",
    sourceCitation: "ESC 2021 Heart Failure Guidelines; Bula ANVISA.",
    sourceLocation: "ESC 2021 Section 5.3.3",
  },
  {
    dedupKey: "inter:carvedilol:verapamil-diltiazem",
    ingredientASlug: "carvedilol",
    ingredientBSlug: null,
    interactingSubstanceName: "Bloqueadores de canais de cálcio não di-hidropiridínicos (Verapamil / Diltiazem)",
    severity: "major",
    evidenceLevel: "confirmed",
    mechanism: "Efeito cronotrópico, dromotrópico e inotrópico negativo aditivo no nó sinusal, nó AV e miocárdio.",
    clinicalEffect: "Bradicardia grave, bloqueio atrioventricular de alto grau, hipotensão severa e descompensação aguda da ICFEr.",
    management: "Evitar associação na ICFEr (verapamil e diltiazem são contraindicados na ICFEr). Se indispensável em outra indicação, monitorizar ECG e hemodinâmica rigorosamente.",
    populationContext: "Especialmente contraindicado na ICFEr",
    sourceCitation: "ESC 2021 Heart Failure Guidelines (Table 10 — Treatments that may cause harm in HFrEF).",
    sourceLocation: "ESC 2021 Table 10",
  },
  {
    dedupKey: "inter:bisoprolol:verapamil-diltiazem",
    ingredientASlug: "hemifumarato-de-bisoprolol",
    ingredientBSlug: null,
    interactingSubstanceName: "Verapamil / Diltiazem (BCC não di-hidropiridínicos)",
    severity: "major",
    evidenceLevel: "confirmed",
    mechanism: "Depressão sinérgica da condução AV e contratilidade miocárdica.",
    clinicalEffect: "Bradicardia severa, bloqueio AV completo e descompensação de ICFEr.",
    management: "Contraindicado na ICFEr; evitar uso combinado rotineiro mesmo na FA sem monitorização especializada.",
    populationContext: "ICFEr e distúrbios de condução",
    sourceCitation: "ESC 2021 Heart Failure Guidelines Table 10.",
    sourceLocation: "ESC 2021 Table 10",
  },
  {
    dedupKey: "inter:furosemida:digoxina",
    ingredientASlug: "furosemida",
    ingredientBSlug: null,
    interactingSubstanceName: "Digoxina",
    severity: "major",
    evidenceLevel: "confirmed",
    mechanism: "Depleção de potássio e magnésio induzida por diurético de alça potencializa a ligação da digoxina à bomba Na+/K+-ATPase.",
    clinicalEffect: "Intoxicação digitálica grave (arritmias ventriculares, bloqueios, náuseas, visão amarelada) mesmo com digoxinemia em faixa limítrofe.",
    management: "Monitorar rigorosamente K+ e Mg2+ séricos mantendo K+ ≥ 4,0 mEq/L; vigiar sinais clínicos de intoxicação digitálica.",
    populationContext: "Pacientes com ICFEr ou FA em uso de digoxina",
    sourceCitation: "ESC 2021 Heart Failure Guidelines; Bula ANVISA Furosemida/Digoxina.",
    sourceLocation: "ESC 2021 Section 5.4 (Digoxin safety)",
  },
  {
    dedupKey: "inter:enalapril:aines-triple-whammy",
    ingredientASlug: "maleato-de-enalapril",
    ingredientBSlug: null,
    interactingSubstanceName: "Anti-inflamatórios não esteroides — AINEs (ex.: ibuprofeno, diclofenaco, naproxeno)",
    severity: "major",
    evidenceLevel: "confirmed",
    mechanism: "AINEs inibem prostaglandinas vasodilatadoras da arteríola aferente enquanto IECA dilata a eferente; associado a diuréticos compõe o 'triple whammy'.",
    clinicalEffect: "Queda abrupta da taxa de filtração glomerular (lesão renal aguda), retenção hidrossalina, hipercalemia e descompensação da ICFEr.",
    management: "Evitar AINEs em pacientes com ICFEr ou em uso de IECA/BRA + diurético (ESC 2021 Table 10). Preferir analgesia alternativa segura.",
    populationContext: "ICFEr, DRC, idosos e usuários de diuréticos",
    sourceCitation: "ESC 2021 Heart Failure Guidelines (Table 10 — NSAIDs/COX-2 inhibitors).",
    sourceLocation: "ESC 2021 Table 10",
  },
  {
    dedupKey: "inter:dapagliflozina:furosemida",
    ingredientASlug: "dapagliflozina",
    ingredientBSlug: "furosemida",
    interactingSubstanceName: "Furosemida (diuréticos de alça)",
    severity: "moderate",
    evidenceLevel: "confirmed",
    mechanism: "Natriurese e diurese osmótica aditivas entre iSGLT2 e diurético de alça.",
    clinicalEffect: "Depleção volêmica, hipotensão ortostática e elevação pré-renal transitória de creatinina em pacientes euvolêmicos.",
    management: "Associação segura e frequente na ICFEr; avaliar redução cautelosa da dose de furosemida em pacientes sem congestão, sobretudo idosos ≥ 75 anos.",
    populationContext: "ICFEr euvolêmica e idosos",
    sourceCitation: "ESC 2021 / ESC 2023 Focused Update; Bula ANVISA Dapagliflozina.",
    sourceLocation: "ESC 2021 Section 5.3.4",
  },
  {
    dedupKey: "inter:empagliflozina:furosemida",
    ingredientASlug: "empagliflozina",
    ingredientBSlug: "furosemida",
    interactingSubstanceName: "Furosemida (diuréticos de alça)",
    severity: "moderate",
    evidenceLevel: "confirmed",
    mechanism: "Efeito natriurético/diurético sinérgico.",
    clinicalEffect: "Risco aumentado de hipovolemia e hipotensão sintomática em pacientes sem sobrecarga hídrica.",
    management: "Monitorar PA e volemia ao iniciar iSGLT2; ajustar dose de furosemida conforme estado volêmico.",
    populationContext: "ICFEr euvolêmica e idosos",
    sourceCitation: "ESC 2021 / ESC 2023 Focused Update; Bula ANVISA Empagliflozina.",
    sourceLocation: "ESC 2021 Section 5.3.4",
  },
];

async function main() {
  loadEnvLocal();
  const safeTarget = assertSafePharmacologyIngestionEnv({
    env: process.env,
    expectedDatabase: "clinbase_dev",
    expectedRole: "clinbase_app",
  });

  const adminActorId =
    process.env.CLINBASE_DEV_ADMIN_ID ?? "6RbkpAHiIBjnDr6wH4XuBAWqtYJx8eIC";
  const adminActor = createServerVerifiedActorContext({
    actorId: adminActorId,
    role: "admin",
  });

  const result = await withActorTransaction(
    adminActor,
    async (tx) => {
      await assertConnectedDatabaseIdentity(tx, "clinbase_dev", "clinbase_app");

      // Resolve IDs de fontes reais ja existentes no banco
      const allSources = await tx
        .select({ id: sources.id, title: sources.title, versionLabel: sources.versionLabel })
        .from(sources);

      const findSourceId = (pattern: RegExp) =>
        allSources.find((s) => pattern.test(`${s.title} ${s.versionLabel ?? ""}`))?.id ?? null;

      const sourceIds = {
        esc2021: findSourceId(/2021 ESC Guidelines.*heart failure/i),
        esc2023: findSourceId(/2023 Focused Update.*heart failure/i),
        sbc2021: findSourceId(/Diretriz Brasileira de Insufici[eê]ncia Card[ií]aca/i),
        pcdtIcfer: findSourceId(/Protocolo Cl[ií]nico.*Insufici[eê]ncia Card[ií]aca/i),
        rename2024: findSourceId(/RENAME 2024/i),
      };

      const [icferDisease] = await tx
        .select({ id: diseases.id })
        .from(diseases)
        .where(eq(diseases.slug, "insuficiencia-cardiaca-fracao-ejecao-reduzida"))
        .limit(1);

      const targetSlugs = MONOGRAPHS.map((m) => m.ingredientSlug);
      const ingRows = await tx
        .select({
          id: activeIngredients.id,
          slug: activeIngredients.slug,
          displayName: activeIngredients.displayName,
          dcbName: activeIngredients.dcbName,
          dcbCode: activeIngredients.dcbCode,
          identityClassification: activeIngredients.identityClassification,
          medicationId: activeIngredients.medicationId,
        })
        .from(activeIngredients)
        .where(inArray(activeIngredients.slug, targetSlugs));

      const ingBySlug = new Map(ingRows.map((r) => [r.slug, r]));
      const medIdBySlug = new Map<string, string>();

      let monographsUpserted = 0;
      let schemesUpserted = 0;
      let susUpserted = 0;
      let chapterLinksUpserted = 0;

      for (const spec of MONOGRAPHS) {
        const ing = ingBySlug.get(spec.ingredientSlug);
        if (!ing) {
          throw new Error(`Princípio ativo não encontrado no catálogo: ${spec.ingredientSlug}`);
        }

        const refsWithIds: MonographReferenceInput[] = spec.references.map((r) => ({
          ...r,
          sourceId: r.url.includes("ehab368")
            ? sourceIds.esc2021
            : r.url.includes("ehad195")
              ? sourceIds.esc2023
              : r.url.includes("abc.20210367")
                ? sourceIds.sbc2021
                : r.url.includes("conitec")
                  ? sourceIds.pcdtIcfer
                  : r.url.includes("rename")
                    ? sourceIds.rename2024
                    : null,
        }));

        // Upsert estritamente em editorial_status = 'draft', monograph_workflow_stage = 'draft'
        // e visibility = 'authenticated_only' (padrao editorial uniforme; NUNCA publica automaticamente
        // e so preenche dcb_name/dcb_code quando identity_classification = 'official_dcb_confirmed').
        const hasConfirmedDcb =
          ing.identityClassification === "official_dcb_confirmed";
        const [medRow] = await tx
          .insert(medications)
          .values({
            slug: spec.ingredientSlug,
            genericName: spec.genericName,
            dcbName: hasConfirmedDcb ? ing.dcbName : null,
            dcbCode: hasConfirmedDcb ? ing.dcbCode : null,
            pharmacologicalClass: spec.pharmacologicalClass,
            mechanismOfAction: spec.mechanismOfAction,
            indications: spec.indications,
            renalAdjustment: spec.renalAdjustment,
            hepaticAdjustment: spec.hepaticAdjustment,
            contraindications: spec.contraindications,
            adverseReactions: spec.adverseReactions,
            pregnancyLactation: spec.pregnancyLactation,
            pediatricUse: spec.pediatricUse,
            geriatricUse: spec.geriatricUse,
            specialPrecautions: spec.specialPrecautions,
            specialSituations: spec.specialSituations,
            monitoring: spec.monitoring,
            brazilianDivergenceSummary: spec.brazilianDivergenceSummary,
            clinicalReferences: refsWithIds,
            primarySpecialtySlugs: [...spec.primarySpecialtySlugs],
            activeIngredientId: ing.id,
            editorialStatus: "draft",
            monographWorkflowStage: "draft",
            visibility: "authenticated_only",
            isDemoPlaceholder: false,
          })
          .onConflictDoUpdate({
            target: medications.slug,
            set: {
              genericName: sql`excluded.generic_name`,
              pharmacologicalClass: sql`excluded.pharmacological_class`,
              mechanismOfAction: sql`excluded.mechanism_of_action`,
              indications: sql`excluded.indications`,
              renalAdjustment: sql`excluded.renal_adjustment`,
              hepaticAdjustment: sql`excluded.hepatic_adjustment`,
              contraindications: sql`excluded.contraindications`,
              adverseReactions: sql`excluded.adverse_reactions`,
              pregnancyLactation: sql`excluded.pregnancy_lactation`,
              pediatricUse: sql`excluded.pediatric_use`,
              geriatricUse: sql`excluded.geriatric_use`,
              specialPrecautions: sql`excluded.special_precautions`,
              specialSituations: sql`excluded.special_situations`,
              monitoring: sql`excluded.monitoring`,
              brazilianDivergenceSummary: sql`excluded.brazilian_divergence_summary`,
              clinicalReferences: sql`excluded.clinical_references`,
              primarySpecialtySlugs: sql`excluded.primary_specialty_slugs`,
              activeIngredientId: sql`excluded.active_ingredient_id`,
              updatedAt: sql`now()`,
            },
          })
          .returning({ id: medications.id });

        const medId = medRow!.id;
        medIdBySlug.set(spec.ingredientSlug, medId);
        monographsUpserted += 1;

        // Vincula active_ingredients.medication_id -> medId (preserva clinicalReviewStatus = 'unreviewed_regulatory_only' ate revisao humana)
        if (ing.medicationId !== medId) {
          await tx
            .update(activeIngredients)
            .set({ medicationId: medId, updatedAt: new Date() })
            .where(eq(activeIngredients.id, ing.id));
        }

        // Vincula ao capitulo publicado ICFEr (inclui losartana e hidralazina -> 10/10 vinculados!)
        if (icferDisease) {
          await tx
            .insert(diseaseActiveIngredientLinks)
            .values({
              diseaseId: icferDisease.id,
              activeIngredientId: ing.id,
              sourceId: sourceIds.esc2021 ?? sourceIds.pcdtIcfer,
              roleSummary: spec.roleInIcfer,
              indicationContext: "Insuficiência Cardíaca com Fração de Ejeção Reduzida (ICFEr)",
              sourceLocationNote: spec.icferSourceLocation,
              clinicalReviewStatus: "source_backed_draft",
              createdBy: adminActorId,
            })
            .onConflictDoUpdate({
              target: [
                diseaseActiveIngredientLinks.diseaseId,
                diseaseActiveIngredientLinks.activeIngredientId,
              ],
              set: {
                roleSummary: sql`excluded.role_summary`,
                sourceLocationNote: sql`excluded.source_location_note`,
                updatedAt: sql`now()`,
              },
            });
          chapterLinksUpserted += 1;
        }

        // Upsert dos esquemas terapeuticos em medication_dosages (sempre draft_extracted — NUNCA clinically_reviewed sem revisao humana)
        for (const sch of spec.schemes) {
          await tx
            .insert(medicationDosages)
            .values({
              dedupKey: sch.dedupKey,
              medicationId: medId,
              activeIngredientId: ing.id,
              diseaseId: sch.dedupKey.includes(":icfer") || sch.dedupKey.includes(":ic-")
                ? icferDisease?.id ?? null
                : null,
              population: sch.population,
              indicationContext: sch.indicationContext,
              route: sch.route,
              dosePerAdministration: sch.maintenanceDose ?? sch.startingDose,
              dailyDose: sch.targetDose,
              maxDose: sch.maxDose,
              doseUnit: sch.doseUnit,
              frequency: sch.frequency,
              duration: sch.duration,
              notes: sch.notes,
              sourceId: sch.sourceKey ? sourceIds[sch.sourceKey] : null,
              sourceLocation: sch.sourceLocation,
              clinicalReviewStatus: "draft_extracted",
              schemeTitle: sch.schemeTitle,
              therapeuticGoal: sch.therapeuticGoal,
              severityContext: sch.severityContext,
              careSetting: sch.careSetting,
              startingDose: sch.startingDose,
              maintenanceDose: sch.maintenanceDose,
              targetDose: sch.targetDose,
              loadingDose: sch.loadingDose,
              doseInterval: sch.doseInterval,
              titrationSchedule: sch.titrationSchedule,
              specialPopulationNotes: sch.specialPopulationNotes,
              renalAdjustmentNote: sch.renalAdjustmentNote,
              hepaticAdjustmentNote: sch.hepaticAdjustmentNote,
              brazilianAlignmentNote: sch.brazilianAlignmentNote,
              sortOrder: sch.sortOrder,
            })
            .onConflictDoUpdate({
              target: medicationDosages.dedupKey,
              set: {
                schemeTitle: sql`excluded.scheme_title`,
                indicationContext: sql`excluded.indication_context`,
                therapeuticGoal: sql`excluded.therapeutic_goal`,
                severityContext: sql`excluded.severity_context`,
                careSetting: sql`excluded.care_setting`,
                startingDose: sql`excluded.starting_dose`,
                maintenanceDose: sql`excluded.maintenance_dose`,
                targetDose: sql`excluded.target_dose`,
                loadingDose: sql`excluded.loading_dose`,
                maxDose: sql`excluded.max_dose`,
                frequency: sql`excluded.frequency`,
                doseInterval: sql`excluded.dose_interval`,
                duration: sql`excluded.duration`,
                titrationSchedule: sql`excluded.titration_schedule`,
                specialPopulationNotes: sql`excluded.special_population_notes`,
                renalAdjustmentNote: sql`excluded.renal_adjustment_note`,
                hepaticAdjustmentNote: sql`excluded.hepatic_adjustment_note`,
                brazilianAlignmentNote: sql`excluded.brazilian_alignment_note`,
                sourceId: sql`excluded.source_id`,
                sourceLocation: sql`excluded.source_location`,
                notes: sql`excluded.notes`,
              },
            });
          schemesUpserted += 1;
        }

        // Upsert de acesso SUS / PCDT / RENAME em medication_sus_status
        for (const sus of spec.susRecords) {
          await tx
            .insert(medicationSusStatus)
            .values({
              dedupKey: sus.dedupKey,
              medicationId: medId,
              activeIngredientId: ing.id,
              accessComponent: sus.accessComponent,
              requiresPcdt: sus.requiresPcdt,
              pcdtReferenceName: sus.pcdtReferenceName,
              pcdtVersion: sus.pcdtVersion,
              pcdtUrl: sus.pcdtUrl,
              renameEdition: sus.renameEdition,
              coveredIndication: sus.coveredIndication,
              accessCriteria: sus.accessCriteria,
              dispensingResponsibility: sus.dispensingResponsibility,
              requiredDocuments: [...sus.requiredDocuments],
              restrictionsNote: sus.restrictionsNote,
              effectivePeriod: sus.effectivePeriod,
              sourceCitation: sus.sourceCitation,
              sourceId: sourceIds[sus.sourceKey],
              verificationStatus: "pending_verification",
              localVariationWarning: sus.localVariationWarning,
              verifiedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: medicationSusStatus.dedupKey,
              set: {
                accessComponent: sql`excluded.access_component`,
                requiresPcdt: sql`excluded.requires_pcdt`,
                pcdtReferenceName: sql`excluded.pcdt_reference_name`,
                pcdtVersion: sql`excluded.pcdt_version`,
                pcdtUrl: sql`excluded.pcdt_url`,
                coveredIndication: sql`excluded.covered_indication`,
                accessCriteria: sql`excluded.access_criteria`,
                dispensingResponsibility: sql`excluded.dispensing_responsibility`,
                requiredDocuments: sql`excluded.required_documents`,
                restrictionsNote: sql`excluded.restrictions_note`,
                effectivePeriod: sql`excluded.effective_period`,
                sourceCitation: sql`excluded.source_citation`,
                localVariationWarning: sql`excluded.local_variation_warning`,
                verificationStatus: sql`excluded.verification_status`,
                verifiedAt: sql`now()`,
              },
            });
          susUpserted += 1;
        }
      }

      // Upsert das 12 interacoes medicamentosas de alto risco (todas em editorial_status = 'draft')
      let interactionsUpserted = 0;
      for (const inter of INTERACTIONS) {
        const medAId = medIdBySlug.get(inter.ingredientASlug);
        const ingA = ingBySlug.get(inter.ingredientASlug);
        if (!medAId || !ingA) continue;
        const medBId = inter.ingredientBSlug
          ? medIdBySlug.get(inter.ingredientBSlug) ?? null
          : null;
        const ingB = inter.ingredientBSlug
          ? ingBySlug.get(inter.ingredientBSlug) ?? null
          : null;

        await tx
          .insert(medicationInteractions)
          .values({
            dedupKey: inter.dedupKey,
            medicationAId: medAId,
            medicationBId: medBId,
            activeIngredientAId: ingA.id,
            activeIngredientBId: ingB?.id ?? null,
            interactingSubstanceName: inter.interactingSubstanceName,
            severity: inter.severity,
            evidenceLevel: inter.evidenceLevel,
            mechanism: inter.mechanism,
            clinicalEffect: inter.clinicalEffect,
            management: inter.management,
            populationContext: inter.populationContext,
            sourceId: sourceIds.esc2021,
            sourceCitation: inter.sourceCitation,
            sourceLocation: inter.sourceLocation,
            editorialStatus: "draft",
          })
          .onConflictDoUpdate({
            target: medicationInteractions.dedupKey,
            set: {
              interactingSubstanceName: sql`excluded.interacting_substance_name`,
              severity: sql`excluded.severity`,
              evidenceLevel: sql`excluded.evidence_level`,
              mechanism: sql`excluded.mechanism`,
              clinicalEffect: sql`excluded.clinical_effect`,
              management: sql`excluded.management`,
              populationContext: sql`excluded.population_context`,
              sourceCitation: sql`excluded.source_citation`,
              sourceLocation: sql`excluded.source_location`,
              updatedAt: sql`now()`,
            },
          });
        interactionsUpserted += 1;
      }

      await tx.insert(auditLogs).values({
        actorId: adminActorId,
        action: "stage10_icfer_monographs_sus_interactions_seeded",
        entityType: "medication_batch",
        entityId: null,
        metadata: {
          monographsUpserted,
          schemesUpserted,
          susUpserted,
          interactionsUpserted,
          chapterLinksUpserted,
          publishedCount: 0,
        },
      });

      return {
        monographsUpserted,
        schemesUpserted,
        susUpserted,
        interactionsUpserted,
        chapterLinksUpserted,
        publishedCount: 0,
      };
    },
    { localFallbackUrl: safeTarget.connectionString },
  );

  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error("STAGE10_MONOGRAPHS_SEED_FAIL:", err);
  process.exit(1);
});
