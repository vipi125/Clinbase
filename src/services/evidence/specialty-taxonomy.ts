/**
 * Taxonomia clinica operacional da CLINBASE cobrindo integralmente as 29 especialidades
 * cadastradas no banco de dados.
 *
 * Cada cluster possui:
 * - id estavel (nunca alterado entre execucoes);
 * - specialtySlug correspondente ao registro real em public.specialties;
 * - searchQuery especializada para descoberta cientifica direcionada;
 * - coreTerms (sinonimos PT/EN, siglas e denominacoes clinicas);
 * - interventionDrugTerms (intervencoes, procedimentos e farmacos para match preciso de claims);
 * - excludeTerms (termos de exclusao/desambiguacao contra falsos positivos).
 */

export interface ClinicalTaxonomyCluster {
  readonly id: string;
  readonly specialtySlug: string;
  readonly label: string;
  readonly searchQuery: string;
  readonly coreTerms: readonly string[];
  readonly interventionDrugTerms: readonly string[];
  readonly excludeTerms: readonly string[];
}

export interface SpecialtyMonitoringProfile {
  readonly specialtySlug: string;
  readonly primarySearchQuery: string;
  readonly brazilianJournals: readonly string[];
  readonly priorityOrganizations: readonly string[];
}

export const SPECIALTY_MONITORING_PROFILES: readonly SpecialtyMonitoringProfile[] = [
  {
    specialtySlug: "cardiologia",
    primarySearchQuery:
      '("heart failure" OR "acute coronary syndrome" OR "atrial fibrillation" OR "hypertension") AND (guideline OR consensus)',
    brazilianJournals: ["Arquivos Brasileiros de Cardiologia", "Arq Bras Cardiol"],
    priorityOrganizations: ["SBC", "ESC", "AHA", "ACC"],
  },
  {
    specialtySlug: "clinica-medica",
    primarySearchQuery:
      '("type 2 diabetes" OR "metabolic syndrome" OR "obesity" OR "hypertension") AND ("practice guideline" OR "standards of care")',
    brazilianJournals: ["Revista da Associação Médica Brasileira", "Rev Assoc Med Bras", "Einstein"],
    priorityOrganizations: ["SBCM", "SBD", "ADA", "ACP", "NICE"],
  },
  {
    specialtySlug: "emergencia",
    primarySearchQuery:
      '("sepsis" OR "septic shock" OR "cardiac arrest" OR "acute trauma") AND (guideline OR consensus)',
    brazilianJournals: ["Revista Brasileira de Terapia Intensiva", "Crit Care Sci"],
    priorityOrganizations: ["ABRAMEDE", "ILAS", "SSC", "AHA", "ACEP"],
  },
  {
    specialtySlug: "urologia",
    primarySearchQuery:
      '("benign prostatic hyperplasia" OR "urolithiasis" OR "urinary tract infection" OR "prostate cancer") AND (guideline OR consensus)',
    brazilianJournals: ["International Braz J Urol", "Int Braz J Urol"],
    priorityOrganizations: ["SBU", "EAU", "AUA"],
  },
  {
    specialtySlug: "terapia-intensiva",
    primarySearchQuery:
      '("acute respiratory distress syndrome" OR "ARDS" OR "mechanical ventilation" OR "septic shock") AND (guideline OR consensus)',
    brazilianJournals: ["Critical Care Science", "Rev Bras Ter Intensiva"],
    priorityOrganizations: ["AMIB", "ESICM", "SCCM", "ATS"],
  },
  {
    specialtySlug: "ginecologia-e-obstetricia",
    primarySearchQuery:
      '("preeclampsia" OR "postpartum hemorrhage" OR "gestational diabetes" OR "contraception") AND (guideline OR consensus)',
    brazilianJournals: ["Revista Brasileira de Ginecologia e Obstetrícia", "Rev Bras Ginecol Obstet"],
    priorityOrganizations: ["FEBRASGO", "ACOG", "FIGO", "RCOG", "WHO"],
  },
  {
    specialtySlug: "pediatria",
    primarySearchQuery:
      '("bronchiolitis" OR "pediatric immunization" OR "neonatology" OR "pediatric sepsis") AND (guideline OR consensus)',
    brazilianJournals: ["Jornal de Pediatria", "J Pediatr (Rio J)", "Rev Paul Pediatr"],
    priorityOrganizations: ["SBP", "AAP", "WHO", "NICE"],
  },
  {
    specialtySlug: "oftalmologia",
    primarySearchQuery:
      '("open-angle glaucoma" OR "diabetic retinopathy" OR "cataract") AND ("preferred practice" OR guideline)',
    brazilianJournals: ["Arquivos Brasileiros de Oftalmologia", "Arq Bras Oftalmol"],
    priorityOrganizations: ["CBO", "SBG", "AAO", "EGS"],
  },
  {
    specialtySlug: "cirurgia",
    primarySearchQuery:
      '("acute appendicitis" OR "acute cholecystitis" OR "perioperative care") AND (guideline OR consensus)',
    brazilianJournals: ["Revista do Colégio Brasileiro de Cirurgiões", "Rev Col Bras Cir", "ABCD Arq Bras Cir Dig"],
    priorityOrganizations: ["CBC", "WSES", "ACS", "SAGES"],
  },
  {
    specialtySlug: "reumatologia",
    primarySearchQuery:
      '("rheumatoid arthritis" OR "systemic lupus" OR "spondyloarthritis" OR "gout") AND (guideline OR recommendations)',
    brazilianJournals: ["Advances in Rheumatology", "Adv Rheumatol"],
    priorityOrganizations: ["SBR", "EULAR", "ACR"],
  },
  {
    specialtySlug: "pneumologia",
    primarySearchQuery:
      '("chronic obstructive pulmonary disease" OR "asthma" OR "interstitial lung disease") AND (GOLD OR GINA OR guideline)',
    brazilianJournals: ["Jornal Brasileiro de Pneumologia", "J Bras Pneumol"],
    priorityOrganizations: ["SBPT", "GOLD", "GINA", "ATS", "ERS"],
  },
  {
    specialtySlug: "neurologia",
    primarySearchQuery:
      '("acute ischemic stroke" OR "epilepsy" OR "migraine" OR "Alzheimer disease") AND (guideline OR consensus)',
    brazilianJournals: ["Arquivos de Neuro-Psiquiatria", "Arq Neuropsiquiatr"],
    priorityOrganizations: ["ABN", "AHA/ASA", "ESO", "AAN", "ILAE"],
  },
  {
    specialtySlug: "infectologia",
    primarySearchQuery:
      '("community-acquired pneumonia" OR "HIV" OR "tuberculosis" OR "antimicrobial stewardship") AND (guideline OR consensus)',
    brazilianJournals: ["Brazilian Journal of Infectious Diseases", "Braz J Infect Dis"],
    priorityOrganizations: ["SBI", "IDSA", "WHO", "ESCMID", "MS"],
  },
  {
    specialtySlug: "gastroenterologia",
    primarySearchQuery:
      '("gastroesophageal reflux disease" OR "Helicobacter pylori" OR "cirrhosis" OR "inflammatory bowel disease") AND (guideline OR consensus)',
    brazilianJournals: ["Arquivos de Gastroenterologia", "Arq Gastroenterol"],
    priorityOrganizations: ["FBG", "ACG", "AGA", "ESGE", "ECCO"],
  },
  {
    specialtySlug: "nefrologia",
    primarySearchQuery:
      '("chronic kidney disease" OR "acute kidney injury" OR "glomerulonephritis" OR "hyperkalemia") AND (KDIGO OR guideline)',
    brazilianJournals: ["Brazilian Journal of Nephrology", "J Bras Nefrol"],
    priorityOrganizations: ["SBN", "KDIGO", "KDOQI"],
  },
  {
    specialtySlug: "endocrinologia",
    primarySearchQuery:
      '("hypothyroidism" OR "thyroid nodule" OR "osteoporosis" OR "adrenal insufficiency") AND (guideline OR consensus)',
    brazilianJournals: ["Archives of Endocrinology and Metabolism", "Arch Endocrinol Metab"],
    priorityOrganizations: ["SBEM", "ATA", "Endocrine Society", "ETA"],
  },
  {
    specialtySlug: "dermatologia",
    primarySearchQuery:
      '("atopic dermatitis" OR "psoriasis" OR "melanoma" OR "urticaria") AND (guideline OR consensus)',
    brazilianJournals: ["Anais Brasileiros de Dermatologia", "An Bras Dermatol"],
    priorityOrganizations: ["SBD", "AAD", "EADV"],
  },
  {
    specialtySlug: "hematologia",
    primarySearchQuery:
      '("venous thromboembolism" OR "pulmonary embolism" OR "deep vein thrombosis" OR "iron deficiency anemia") AND (ASH OR guideline)',
    brazilianJournals: ["Hematology, Transfusion and Cell Therapy", "Hematol Transfus Cell Ther"],
    priorityOrganizations: ["ABHH", "ASH", "ISTH", "ESC"],
  },
  {
    specialtySlug: "oncologia",
    primarySearchQuery:
      '("early breast cancer" OR "non-small cell lung cancer" OR "colorectal cancer") AND (ESMO OR ASCO OR NCCN OR guideline)',
    brazilianJournals: ["Brazilian Journal of Oncology", "Braz J Oncol"],
    priorityOrganizations: ["SBOC", "INCA", "ESMO", "ASCO", "NCCN"],
  },
  {
    specialtySlug: "anestesiologia",
    primarySearchQuery:
      '("difficult airway" OR "perioperative fasting" OR "regional anesthesia" OR "procedural sedation") AND (ASA OR DAS OR guideline)',
    brazilianJournals: ["Brazilian Journal of Anesthesiology", "Braz J Anesthesiol"],
    priorityOrganizations: ["SBA", "ASA", "DAS", "ESAIC"],
  },
  {
    specialtySlug: "neurocirurgia",
    primarySearchQuery:
      '("severe traumatic brain injury" OR "subarachnoid hemorrhage" OR "intracranial pressure") AND (guideline OR consensus)',
    brazilianJournals: ["Arquivos Brasileiros de Neurocirurgia", "Arq Neuropsiquiatr"],
    priorityOrganizations: ["SBN-NC", "BTF", "CNS", "AANS"],
  },
  {
    specialtySlug: "psiquiatria",
    primarySearchQuery:
      '("major depressive disorder" OR "bipolar disorder" OR "schizophrenia" OR "anxiety disorders") AND (CANMAT OR APA OR NICE OR guideline)',
    brazilianJournals: ["Brazilian Journal of Psychiatry", "Braz J Psychiatry"],
    priorityOrganizations: ["ABP", "CANMAT", "APA", "NICE", "WFSBP"],
  },
  {
    specialtySlug: "ortopedia",
    primarySearchQuery:
      '("hip fracture" OR "proximal femur fracture" OR "knee osteoarthritis") AND (AAOS OR NICE OR guideline)',
    brazilianJournals: ["Revista Brasileira de Ortopedia", "Rev Bras Ortop"],
    priorityOrganizations: ["SBOT", "AAOS", "NICE", "BOA"],
  },
  {
    specialtySlug: "otorrinolaringologia",
    primarySearchQuery:
      '("rhinosinusitis" OR "acute otitis media" OR "sudden sensorineural hearing loss") AND (EPOS OR AAO-HNS OR guideline)',
    brazilianJournals: ["Brazilian Journal of Otorhinolaryngology", "Braz J Otorhinolaryngol"],
    priorityOrganizations: ["ABORL-CCF", "EPOS", "AAO-HNS"],
  },
  {
    specialtySlug: "radiologia",
    primarySearchQuery:
      '("solitary pulmonary nodule" OR "Fleischner" OR "Lung-RADS" OR "BI-RADS") AND (guideline OR consensus)',
    brazilianJournals: ["Radiologia Brasileira", "Radiol Bras"],
    priorityOrganizations: ["CBR", "ACR", "Fleischner", "ESR"],
  },
  {
    specialtySlug: "patologia",
    primarySearchQuery:
      '("HER2 testing" OR "breast cancer biomarker" OR "immunohistochemistry" OR "PD-L1 testing") AND (ASCO OR CAP OR guideline)',
    brazilianJournals: ["Jornal Brasileiro de Patologia e Medicina Laboratorial", "J Bras Patol Med Lab"],
    priorityOrganizations: ["SBP-PAT", "ASCO", "CAP"],
  },
  {
    specialtySlug: "medicina-de-familia-e-comunidade",
    primarySearchQuery:
      '("primary care hypertension" OR "arterial hypertension" OR "chronic care primary health") AND (guideline OR consensus)',
    brazilianJournals: ["Revista Brasileira de Medicina de Família e Comunidade", "Rev Bras Med Fam Comunidade"],
    priorityOrganizations: ["SBMFC", "MS", "WHO", "ESC", "SBC"],
  },
  {
    specialtySlug: "geriatria",
    primarySearchQuery:
      '("delirium in older adults" OR "frailty" OR "deprescribing" OR "Beers criteria") AND (AGS OR NICE OR guideline)',
    brazilianJournals: ["Geriatrics, Gerontology and Aging", "Geriatr Gerontol Aging"],
    priorityOrganizations: ["SBGG", "AGS", "BGS", "NICE"],
  },
  {
    specialtySlug: "medicina-preventiva",
    primarySearchQuery:
      '("cervical cancer screening" OR "HPV DNA testing" OR "cancer screening") AND (WHO OR USPSTF OR INCA OR guideline)',
    brazilianJournals: ["Cadernos de Saúde Pública", "Revista de Saúde Pública", "Epidemiol Serv Saude"],
    priorityOrganizations: ["ABRASCO", "INCA", "MS", "WHO", "USPSTF"],
  },
];

/**
 * 58 clusters clinicos estaveis cobrindo todas as 29 especialidades da CLINBASE.
 * Inclui termos nucleares (PT/EN), termos de intervencao/farmacos (para precisao em claims)
 * e termos de exclusao/desambiguacao (para eliminar falsos positivos observados na Etapa 6).
 */
export const CLINICAL_TAXONOMY_CLUSTERS: readonly ClinicalTaxonomyCluster[] = [
  // 1. Cardiologia (6 clusters)
  {
    id: "cardio_heart_failure",
    specialtySlug: "cardiologia",
    label: "Insuficiência cardíaca / ICFEr",
    searchQuery: '("heart failure" OR "HFrEF") AND (guideline OR "focused update")',
    coreTerms: [
      "heart failure", "hfref", "hfpef", "icfer", "insuficiencia cardiaca",
      "fracao de ejecao", "reduced ejection fraction", "improved ejection fraction",
    ],
    interventionDrugTerms: [
      "sacubitril", "valsartan", "valsartana", "dapagliflozin", "dapagliflozina",
      "empagliflozin", "empagliflozina", "sglt2", "arni", "spironolactone",
      "espironolactona", "eplerenone", "carvedilol", "bisoprolol", "metoprolol", "gdmt",
    ],
    excludeTerms: ["animal model", "murine heart failure", "zebrafish"],
  },
  {
    id: "cardio_acs",
    specialtySlug: "cardiologia",
    label: "Síndrome coronariana aguda / DAC",
    searchQuery: '("acute coronary syndrome" OR "STEMI" OR "NSTEMI") AND guideline',
    coreTerms: [
      "acute coronary syndrome", "sindrome coronariana aguda", "myocardial infarction",
      "infarto agudo do miocardio", "stemi", "nstemi", "chronic coronary syndrome",
    ],
    interventionDrugTerms: [
      "ticagrelor", "prasugrel", "clopidogrel", "aspirin", "pci", "angioplastia",
      "troponin", "troponina", "dual antiplatelet", "dapt",
    ],
    excludeTerms: ["veterinary", "in vitro"],
  },
  {
    id: "cardio_arrhythmia",
    specialtySlug: "cardiologia",
    label: "Arritmias / Fibrilação atrial",
    searchQuery: '("atrial fibrillation" OR "ventricular arrhythmia") AND guideline',
    coreTerms: [
      "atrial fibrillation", "fibrilacao atrial", "ventricular arrhythmia",
      "arritmia ventricular", "supraventricular tachycardia",
    ],
    interventionDrugTerms: [
      "cha2ds2", "apixaban", "apixabana", "rivaroxaban", "rivaroxabana",
      "dabigatran", "edoxaban", "amiodarone", "amiodarona", "catheter ablation", "ablacao",
    ],
    excludeTerms: ["scatter plot", "lorenz"],
  },
  {
    id: "cardio_hypertension",
    specialtySlug: "cardiologia",
    label: "Hipertensão arterial",
    searchQuery: '("arterial hypertension" OR "high blood pressure") AND guideline',
    coreTerms: [
      "arterial hypertension", "hipertensao arterial", "high blood pressure",
      "resistant hypertension", "hipertensao resistente", "hypertensive crisis",
    ],
    interventionDrugTerms: [
      "losartan", "losartana", "amlodipine", "anlodipino", "hydrochlorothiazide",
      "hidroclorotiazida", "chlorthalidone", "clortalidona", "enalapril", "indapamide",
    ],
    excludeTerms: ["pulmonary hypertension", "portal hypertension", "intracranial hypertension", "ocular hypertension", "gestational hypertension"],
  },
  {
    id: "cardio_valvular",
    specialtySlug: "cardiologia",
    label: "Valvopatias",
    searchQuery: '("valvular heart disease" OR "aortic stenosis") AND guideline',
    coreTerms: [
      "valvular heart disease", "valvopatia", "aortic stenosis", "estenose aortica",
      "mitral regurgitation", "insuficiencia mitral",
    ],
    interventionDrugTerms: ["tavr", "tavi", "mitral valve repair", "valvoplastia"],
    excludeTerms: ["deep learning", "single-view"],
  },
  {
    id: "cardio_dyslipidemia",
    specialtySlug: "cardiologia",
    label: "Dislipidemia e prevenção cardiovascular",
    searchQuery: '("dyslipidemia" OR "lipid management" OR "hypercholesterolemia") AND guideline',
    coreTerms: [
      "dyslipidemia", "dislipidemia", "hypercholesterolemia", "hipercolesterolemia",
      "ldl cholesterol", "lipid lowering",
    ],
    interventionDrugTerms: [
      "atorvastatin", "atorvastatina", "rosuvastatin", "rosuvastatina",
      "ezetimibe", "ezetimiba", "evolocumab", "alirocumab", "inclisiran", "pcsk9",
    ],
    excludeTerms: ["mouse", "rat model"],
  },

  // 2. Clínica Médica (2 clusters)
  {
    id: "clinmed_diabetes_t2",
    specialtySlug: "clinica-medica",
    label: "Diabetes mellitus tipo 2",
    searchQuery: '("type 2 diabetes" OR "standards of care in diabetes") AND guideline',
    coreTerms: [
      "type 2 diabetes", "diabetes mellitus tipo 2", "t2dm", "dm2",
      "standards of care in diabetes", "hyperglycemia in type 2",
    ],
    interventionDrugTerms: [
      "metformin", "metformina", "semaglutide", "semaglutida", "tirzepatide",
      "tirzepatida", "glp-1", "sglt2", "hba1c", "empagliflozin", "dapagliflozin",
      "liraglutide", "insulin glargine", "insulina",
    ],
    excludeTerms: ["gestational diabetes", "diabetes gestacional", "diabetes insipidus", "type 1 diabetes only"],
  },
  {
    id: "clinmed_obesity_metabolic",
    specialtySlug: "clinica-medica",
    label: "Obesidade e síndrome metabólica",
    searchQuery: '("obesity management" OR "metabolic syndrome") AND guideline',
    coreTerms: [
      "obesity", "obesidade", "metabolic syndrome", "sindrome metabolica",
      "weight management", "masld", "nafld",
    ],
    interventionDrugTerms: ["semaglutide", "tirzepatide", "orlistat", "bariatric surgery", "cirurgia bariatrica"],
    excludeTerms: ["childhood obesity only", "pediatric"],
  },

  // 3. Emergência (3 clusters)
  {
    id: "emerg_sepsis",
    specialtySlug: "emergencia",
    label: "Sepse e choque séptico",
    searchQuery: '("sepsis" OR "septic shock") AND ("Surviving Sepsis" OR guideline)',
    coreTerms: [
      "sepsis", "sepse", "septic shock", "choque septico", "surviving sepsis",
    ],
    interventionDrugTerms: [
      "norepinephrine", "noradrenalina", "vasopressin", "vasopressina",
      "lactate", "lactato", "crystalloid", "cristaloide", "hydrocortisone", "hidrocortisona",
      "antimicrobial within 1 hour", "hemocultura", "sofa",
    ],
    excludeTerms: ["neonatal sepsis", "sepse neonatal", "pediatric sepsis"],
  },
  {
    id: "emerg_cardiac_arrest",
    specialtySlug: "emergencia",
    label: "Parada cardiorrespiratória e ressuscitação",
    searchQuery: '("cardiac arrest" OR "cardiopulmonary resuscitation" OR "ACLS") AND guideline',
    coreTerms: [
      "cardiac arrest", "parada cardiorrespiratoria", "cardiopulmonary resuscitation",
      "acls", "basic life support", "post-cardiac arrest",
    ],
    interventionDrugTerms: ["epinephrine", "adrenalina", "defibrillation", "desfibrilacao", "targeted temperature"],
    excludeTerms: ["pediatric only", "neonatal resuscitation"],
  },
  {
    id: "emerg_trauma",
    specialtySlug: "emergencia",
    label: "Trauma grave e hemorragia",
    searchQuery: '("major trauma" OR "hemorrhagic shock" OR "ATLS") AND guideline',
    coreTerms: [
      "major trauma", "trauma grave", "hemorrhagic shock", "choque hemorragico",
      "trauma-induced coagulopathy", "polytrauma",
    ],
    interventionDrugTerms: ["tranexamic acid", "acido tranexamico", "massive transfusion", "transfusao macica"],
    excludeTerms: ["psychological trauma", "trauma psicologico", "dental trauma"],
  },

  // 4. Urologia (3 clusters)
  {
    id: "urol_bph_luts",
    specialtySlug: "urologia",
    label: "HPB e LUTS masculino",
    searchQuery: '("benign prostatic hyperplasia" OR "male LUTS") AND (EAU OR AUA OR guideline)',
    coreTerms: [
      "benign prostatic hyperplasia", "hiperplasia prostatica benigna", "hpb",
      "bph", "male luts", "lower urinary tract symptoms",
    ],
    interventionDrugTerms: [
      "tamsulosin", "tansulosina", "doxazosin", "doxazosina", "finasteride",
      "finasterida", "dutasteride", "dutasterida", "alpha-blocker", "alfabloqueador",
      "turp", "rtu de prostata", "ipss",
    ],
    excludeTerms: ["prostate cancer screening only"],
  },
  {
    id: "urol_urolithiasis",
    specialtySlug: "urologia",
    label: "Litíase urinária / Nefrolitíase",
    searchQuery: '("urolithiasis" OR "kidney stones" OR "nephrolithiasis") AND guideline',
    coreTerms: [
      "urolithiasis", "litiase urinaria", "nephrolithiasis", "nefrolitiase",
      "renal colic", "colica renal", "ureteral stone",
    ],
    interventionDrugTerms: ["tamsulosin", "ureteroscopy", "lithotripsy", "litotripsia", "potassium citrate"],
    excludeTerms: ["gallstones", "colelitiase"],
  },
  {
    id: "urol_uti_oncology",
    specialtySlug: "urologia",
    label: "Infecções urinárias e câncer urológico",
    searchQuery: '("urinary tract infection" OR "prostate cancer" OR "bladder cancer") AND (EAU OR AUA OR guideline)',
    coreTerms: [
      "urinary tract infection", "infeccao do trato urinario", "pyelonephritis",
      "pielonefrite", "prostate cancer", "cancer de prostata", "bladder cancer",
    ],
    interventionDrugTerms: ["nitrofurantoin", "fosfomycin", "fosfomicina", "psa", "cystoscopy"],
    excludeTerms: ["pediatric uti only"],
  },

  // 5. Terapia Intensiva (2 clusters)
  {
    id: "uti_ards",
    specialtySlug: "terapia-intensiva",
    label: "SDRA / ARDS e ventilação mecânica",
    searchQuery: '("acute respiratory distress syndrome" OR "ARDS") AND (ESICM OR ATS OR guideline)',
    coreTerms: [
      "acute respiratory distress syndrome", "sindrome do desconforto respiratorio agudo",
      "sdra", "ards", "lung protective ventilation",
    ],
    interventionDrugTerms: [
      "low tidal volume", "volume corrente", "peep", "prone positioning",
      "posicao prona", "driving pressure", "pressao de distensao", "ecmo", "neuromuscular blocker",
    ],
    excludeTerms: ["neonatal respiratory distress", "pediatric ards only"],
  },
  {
    id: "uti_sedation_shock",
    specialtySlug: "terapia-intensiva",
    label: "Analgo-sedação e suporte hemodinâmico em UTI",
    searchQuery: '("ICU sedation" OR "vasopressor" OR "PADIS") AND guideline',
    coreTerms: [
      "icu sedation", "padis", "mechanical ventilation weaning", "desmame ventilatorio",
      "vasopressor in critical care",
    ],
    interventionDrugTerms: ["dexmedetomidine", "dexmedetomidina", "propofol", "midazolam", "norepinephrine"],
    excludeTerms: ["dental sedation", "pediatric dental"],
  },

  // 6. Ginecologia e Obstetrícia (3 clusters)
  {
    id: "go_preeclampsia",
    specialtySlug: "ginecologia-e-obstetricia",
    label: "Pré-eclâmpsia e distúrbios hipertensivos da gestação",
    searchQuery: '("preeclampsia" OR "hypertensive disorders of pregnancy") AND (ACOG OR FIGO OR guideline)',
    coreTerms: [
      "preeclampsia", "pre-eclampsia", "eclampsia", "hellp syndrome",
      "hypertensive disorders of pregnancy", "disturbios hipertensivos da gestacao",
    ],
    interventionDrugTerms: [
      "magnesium sulfate", "sulfato de magnesio", "low-dose aspirin", "aas",
      "nifedipine", "nifedipino", "hydralazine", "hidralazina", "labetalol", "methyldopa", "metildopa",
    ],
    excludeTerms: ["animal model"],
  },
  {
    id: "go_obstetric_hemorrhage",
    specialtySlug: "ginecologia-e-obstetricia",
    label: "Hemorragia pós-parto e urgências obstétricas",
    searchQuery: '("postpartum hemorrhage" OR "obstetric hemorrhage") AND (WHO OR FIGO OR guideline)',
    coreTerms: [
      "postpartum hemorrhage", "hemorragia pos-parto", "obstetric hemorrhage",
      "hemorragia obstetrica", "uterine atony",
    ],
    interventionDrugTerms: ["oxytocin", "ocitocina", "tranexamic acid", "misoprostol", "carbetocin"],
    excludeTerms: ["veterinary"],
  },
  {
    id: "go_gdm_contraception",
    specialtySlug: "ginecologia-e-obstetricia",
    label: "Diabetes gestacional e contracepção",
    searchQuery: '("gestational diabetes" OR "contraception" OR "medical eligibility criteria") AND guideline',
    coreTerms: [
      "gestational diabetes", "diabetes gestacional", "contraception",
      "contracepcao", "long-acting reversible contraception",
    ],
    interventionDrugTerms: ["levonorgestrel", "iud", "diu", "oral glucose tolerance", "insulin"],
    excludeTerms: ["male contraception experimental"],
  },

  // 7. Pediatria (2 clusters)
  {
    id: "ped_bronchiolitis",
    specialtySlug: "pediatria",
    label: "Bronquiolite viral aguda e VSR pediátrico",
    searchQuery: '("acute viral bronchiolitis" OR "RSV infant") AND (AAP OR NICE OR guideline)',
    coreTerms: [
      "bronchiolitis", "bronquiolite", "respiratory syncytial virus",
      "virus sincicial respiratorio", "vsr",
    ],
    interventionDrugTerms: [
      "nirsevimab", "nirsevimabe", "palivizumab", "palivizumabe",
      "high-flow nasal cannula", "cateter nasal de alto fluxo", "supportive care", "bronchodilator",
    ],
    excludeTerms: ["bronchiolitis obliterans", "adult rsv vaccine only"],
  },
  {
    id: "ped_immunization_neonatology",
    specialtySlug: "pediatria",
    label: "Imunizações pediátricas e neonatologia",
    searchQuery: '("pediatric immunization" OR "neonatal resuscitation" OR "neonatal sepsis") AND guideline',
    coreTerms: [
      "pediatric immunization", "calendario vacinal pediatrico", "neonatal resuscitation",
      "reanimacao neonatal", "neonatal sepsis", "sepse neonatal",
    ],
    interventionDrugTerms: ["surfactant", "cpap", "pentavalent", "pneumococcal conjugate"],
    excludeTerms: ["adult vaccination only"],
  },

  // 8. Oftalmologia (2 clusters)
  {
    id: "oftalmo_glaucoma",
    specialtySlug: "oftalmologia",
    label: "Glaucoma primário de ângulo aberto",
    searchQuery: '("primary open-angle glaucoma" OR "glaucoma management") AND (AAO OR EGS OR guideline)',
    coreTerms: [
      "primary open-angle glaucoma", "glaucoma primario de angulo aberto",
      "open-angle glaucoma", "ocular hypertension", "hipertensao ocular", "glaucoma",
    ],
    interventionDrugTerms: [
      "prostaglandin analog", "latanoprost", "latanoprosta", "timolol",
      "selective laser trabeculoplasty", "trabeculoplastia", "intraocular pressure", "pressao intraocular",
    ],
    excludeTerms: ["angle-closure only", "congenital glaucoma only"],
  },
  {
    id: "oftalmo_retina_cataract",
    specialtySlug: "oftalmologia",
    label: "Retinopatia diabética, DMRI e catarata",
    searchQuery: '("diabetic retinopathy" OR "age-related macular degeneration" OR "cataract") AND guideline',
    coreTerms: [
      "diabetic retinopathy", "retinopatia diabetica", "macular degeneration",
      "cataract surgery", "cirurgia de catarata",
    ],
    interventionDrugTerms: ["anti-vegf", "ranibizumab", "aflibercept", "bevacizumab", "phacoemulsification"],
    excludeTerms: ["animal retina"],
  },

  // 9. Cirurgia (2 clusters)
  {
    id: "cir_appendicitis",
    specialtySlug: "cirurgia",
    label: "Apendicite aguda no adulto",
    searchQuery: '("acute appendicitis") AND (WSES OR guideline OR consensus)',
    coreTerms: [
      "acute appendicitis", "apendicite aguda", "appendicitis", "apendicite",
    ],
    interventionDrugTerms: [
      "appendectomy", "apendicectomia", "laparoscopic", "laparoscopica",
      "non-operative management", "alvarado", "air score", "antibiotics-first",
    ],
    excludeTerms: ["pediatric appendicitis only", "epiploic appendagitis"],
  },
  {
    id: "cir_biliary_perioperative",
    specialtySlug: "cirurgia",
    label: "Colecistite aguda e cuidados perioperatórios (ERAS)",
    searchQuery: '("acute cholecystitis" OR "Tokyo guidelines" OR "ERAS perioperative") AND guideline',
    coreTerms: [
      "acute cholecystitis", "colecistite aguda", "tokyo guidelines",
      "enhanced recovery after surgery", "eras protocol",
    ],
    interventionDrugTerms: ["cholecystectomy", "colecistectomia", "laparoscopy", "antimicrobial prophylaxis"],
    excludeTerms: ["veterinary"],
  },

  // 10. Reumatologia (2 clusters)
  {
    id: "reumato_ra",
    specialtySlug: "reumatologia",
    label: "Artrite reumatoide",
    searchQuery: '("rheumatoid arthritis") AND (EULAR OR ACR OR guideline OR recommendations)',
    coreTerms: [
      "rheumatoid arthritis", "artrite reumatoide",
    ],
    interventionDrugTerms: [
      "methotrexate", "metotrexato", "dmard", "mmcd", "das28", "cdai", "sdai",
      "anti-ccp", "adalimumab", "adalimumabe", "tocilizumab", "baricitinib",
      "tofacitinib", "upadacitinib", "treat-to-target",
    ],
    excludeTerms: ["juvenile idiopathic arthritis only", "psoriatic arthritis only"],
  },
  {
    id: "reumato_sle_gout",
    specialtySlug: "reumatologia",
    label: "Lúpus eritematoso sistêmico, espondiloartrites e gota",
    searchQuery: '("systemic lupus erythematosus" OR "axial spondyloarthritis" OR "gout") AND (EULAR OR ACR)',
    coreTerms: [
      "systemic lupus erythematosus", "lupus eritematoso sistemico",
      "axial spondyloarthritis", "espondiloartrite", "gout", "gota",
    ],
    interventionDrugTerms: ["hydroxychloroquine", "hidroxicloroquina", "belimumab", "allopurinol", "alopurinol", "colchicine"],
    excludeTerms: ["cutaneous lupus only"],
  },

  // 11. Pneumologia (3 clusters)
  {
    id: "pneumo_copd",
    specialtySlug: "pneumologia",
    label: "DPOC / Doença Pulmonar Obstrutiva Crônica",
    searchQuery: '("chronic obstructive pulmonary disease" OR "COPD") AND (GOLD OR ATS OR ERS OR guideline)',
    coreTerms: [
      "copd", "dpoc", "chronic obstructive pulmonary", "obstrutiva cronica",
      "gold report", "ecopd", "exacerbation of copd",
    ],
    interventionDrugTerms: [
      "lama", "laba", "tiotropium", "tiotropio", "formoterol", "budesonide",
      "dupilumab", "dupilumabe", "mepolizumab", "mepolizumabe", "roflumilast",
      "ensifentrine", "spirometry", "espirometria", "prednisone", "prednisona",
      "non-invasive ventilation", "vni", "hfnt", "eosinophil", "eosinofilo", "pcv20", "pcv21",
    ],
    excludeTerms: ["vaping in healthy", "in vitro airway"],
  },
  {
    id: "pneumo_asthma",
    specialtySlug: "pneumologia",
    label: "Asma",
    searchQuery: '("asthma management" OR "GINA") AND (guideline OR report)',
    coreTerms: ["asthma", "asma", "gina report", "severe asthma", "asma grave"],
    interventionDrugTerms: ["ics-formoterol", "mart", "budesonide", "omalizumab", "tezepelumab", "dupilumab"],
    excludeTerms: ["native hawaiian parents", "qualitative interview"],
  },
  {
    id: "pneumo_ild",
    specialtySlug: "pneumologia",
    label: "Doença pulmonar intersticial / Fibrose pulmonar",
    searchQuery: '("interstitial lung disease" OR "idiopathic pulmonary fibrosis") AND (ATS OR ERS OR guideline)',
    coreTerms: [
      "interstitial lung disease", "doenca pulmonar intersticial",
      "idiopathic pulmonary fibrosis", "fibrose pulmonar idiopatica",
    ],
    interventionDrugTerms: ["nintedanib", "nintedanibe", "pirfenidone", "pirfenidona"],
    excludeTerms: ["animal fibrosis"],
  },

  // 12. Neurologia (3 clusters)
  {
    id: "neuro_ischemic_stroke",
    specialtySlug: "neurologia",
    label: "AVC isquêmico agudo",
    searchQuery: '("acute ischemic stroke") AND (AHA OR ASA OR ESO OR guideline)',
    coreTerms: [
      "acute ischemic stroke", "ischemic stroke", "avc isquemico",
      "acidente vascular cerebral isquemico", "cerebral ischemia",
    ],
    interventionDrugTerms: [
      "alteplase", "tenecteplase", "tenecteplase", "thrombolysis", "trombolise",
      "mechanical thrombectomy", "trombectomia mecanica", "nihss", "door-to-needle",
    ],
    excludeTerms: ["hemorrhagic stroke only", "subarachnoid hemorrhage only", "animal stroke"],
  },
  {
    id: "neuro_epilepsy",
    specialtySlug: "neurologia",
    label: "Epilepsia e estado de mal epiléptico",
    searchQuery: '("epilepsy" OR "status epilepticus") AND (ILAE OR AAN OR guideline)',
    coreTerms: ["epilepsy", "epilepsia", "status epilepticus", "estado de mal epileptico", "seizure"],
    interventionDrugTerms: ["levetiracetam", "valproate", "lamotrigine", "carbamazepine", "benzodiazepine"],
    excludeTerms: ["febrile seizure only", "veterinary"],
  },
  {
    id: "neuro_headache_dementia",
    specialtySlug: "neurologia",
    label: "Cefaleias / Enxaqueca e Demências",
    searchQuery: '("migraine" OR "Alzheimer disease" OR "dementia") AND (AAN OR EAN OR guideline)',
    coreTerms: ["migraine", "enxaqueca", "alzheimer", "dementia", "demencia"],
    interventionDrugTerms: ["cgrp", "erenumab", "sumatriptan", "lecanemab", "donanemab", "donepezil"],
    excludeTerms: ["caregiver burden only"],
  },

  // 13. Infectologia (3 clusters)
  {
    id: "infec_cap",
    specialtySlug: "infectologia",
    label: "Pneumonia adquirida na comunidade (PAC)",
    searchQuery: '("community-acquired pneumonia") AND (ATS OR IDSA OR ERS OR guideline)',
    coreTerms: [
      "community-acquired pneumonia", "community acquired pneumonia",
      "pneumonia adquirida na comunidade",
    ],
    interventionDrugTerms: [
      "curb-65", "curb65", "psi", "procalcitonin", "procalcitonina",
      "amoxicillin", "amoxicilina", "azithromycin", "azitromicina",
      "ceftriaxone", "ceftriaxona", "levofloxacin", "levofloxacino",
      "lung ultrasound", "ultrassonografia pulmonar", "corticosteroid", "corticoide",
      "hydrocortisone", "influenza",
    ],
    excludeTerms: [
      "hospital-acquired pneumonia", "ventilator-associated pneumonia",
      "nosocomial pneumonia", "pneumonia hospitalar", "pediatric pneumonia only",
    ],
  },
  {
    id: "infec_hiv_tb",
    specialtySlug: "infectologia",
    label: "HIV / AIDS e Tuberculose",
    searchQuery: '("HIV antiretroviral" OR "tuberculosis treatment") AND (WHO OR DHHS OR guideline)',
    coreTerms: [
      "hiv", "antiretroviral", "antirretroviral", "prep", "tuberculosis",
      "tuberculose", "mdr-tb", "latent tuberculosis",
    ],
    interventionDrugTerms: [
      "dolutegravir", "tenofovir", "lamivudine", "cabotegravir", "rifampicin",
      "rifampicina", "isoniazid", "isoniazida", "bedaquiline",
    ],
    excludeTerms: ["non-tuberculous mycobacterial", "ntm"],
  },
  {
    id: "infec_amr_stewardship",
    specialtySlug: "infectologia",
    label: "Resistência antimicrobiana e stewardship",
    searchQuery: '("antimicrobial resistance" OR "carbapenem-resistant" OR "ESBL") AND (IDSA OR ESCMID OR guideline)',
    coreTerms: [
      "antimicrobial resistance", "resistencia antimicrobiana", "antimicrobial stewardship",
      "carbapenem-resistant", "esbl", "mrsa",
    ],
    interventionDrugTerms: ["ceftazidime-avibactam", "meropenem", "vancomycin", "polymyxin"],
    excludeTerms: ["veterinary", "agriculture", "wastewater"],
  },

  // 14. Gastroenterologia (2 clusters)
  {
    id: "gastro_gerd",
    specialtySlug: "gastroenterologia",
    label: "Doença do refluxo gastroesofágico (DRGE)",
    searchQuery: '("gastroesophageal reflux disease" OR "GERD") AND (ACG OR AGA OR guideline)',
    coreTerms: [
      "gastroesophageal reflux disease", "doenca do refluxo gastroesofagico",
      "gerd", "drge", "erosive esophagitis", "esofagite erosiva", "barrett esophagus",
    ],
    interventionDrugTerms: [
      "proton pump inhibitor", "inibidor de bomba de protons", "ibp", "omeprazole",
      "omeprazol", "esomeprazole", "vonoprazan", "vonoprazana", "p-cab",
      "upper endoscopy", "endoscopia digestiva alta", "ph-metry", "fundoplication",
    ],
    excludeTerms: ["pediatric reflux", "infant regurgitation"],
  },
  {
    id: "gastro_hpylori_cirrhosis",
    specialtySlug: "gastroenterologia",
    label: "H. pylori, cirrose e DII",
    searchQuery: '("Helicobacter pylori" OR "decompensated cirrhosis" OR "ulcerative colitis") AND guideline',
    coreTerms: [
      "helicobacter pylori", "cirrhosis", "cirrose", "ulcerative colitis",
      "crohn disease", "doenca inflamatoria intestinal",
    ],
    interventionDrugTerms: ["bismuth quadruple", "clarithromycin", "rifaximin", "carvedilol", "infliximab"],
    excludeTerms: ["pediatric ibd only"],
  },

  // 15. Nefrologia (2 clusters)
  {
    id: "nefro_ckd",
    specialtySlug: "nefrologia",
    label: "Doença renal crônica (DRC)",
    searchQuery: '("chronic kidney disease") AND (KDIGO OR guideline)',
    coreTerms: [
      "chronic kidney disease", "doenca renal cronica", "ckd", "drc", "kdigo",
      "albuminuria", "diabetic kidney disease",
    ],
    interventionDrugTerms: [
      "egfr", "tfge", "sglt2", "dapagliflozin", "empagliflozin", "finerenone",
      "finerenona", "ace inhibitor", "ieca", "bra", "potassium binder", "patiromer",
      "sodium zirconium cyclosilicate",
    ],
    excludeTerms: ["pediatric ckd only", "veterinary"],
  },
  {
    id: "nefro_aki_electrolytes",
    specialtySlug: "nefrologia",
    label: "Lesão renal aguda e distúrbios hidroeletrolíticos",
    searchQuery: '("acute kidney injury" OR "hyperkalemia" OR "hyponatremia") AND (KDIGO OR guideline)',
    coreTerms: [
      "acute kidney injury", "lesao renal aguda", "hyperkalemia", "hipercalemia",
      "hyponatremia", "hiponatremia", "glomerulonephritis",
    ],
    interventionDrugTerms: ["renal replacement therapy", "dialysis", "potassium binder", "hypertonic saline"],
    excludeTerms: ["animal aki"],
  },

  // 16. Endocrinologia (2 clusters)
  {
    id: "endo_hypothyroidism",
    specialtySlug: "endocrinologia",
    label: "Hipotireoidismo primário e distúrbios tireoidianos",
    searchQuery: '("hypothyroidism" OR "thyroid dysfunction") AND (ATA OR ETA OR guideline)',
    coreTerms: [
      "hypothyroidism", "hipotireoidismo", "subclinical hypothyroidism",
      "hipotireoidismo subclinico", "thyroid hormone replacement",
    ],
    interventionDrugTerms: ["levothyroxine", "levotiroxina", "tsh", "free t4", "t4 livre", "liothyronine"],
    excludeTerms: ["congenital hypothyroidism only", "thyroid cancer only"],
  },
  {
    id: "endo_osteoporosis_adrenal",
    specialtySlug: "endocrinologia",
    label: "Osteoporose e doenças adrenais/hipofisárias",
    searchQuery: '("osteoporosis" OR "adrenal insufficiency") AND (Endocrine Society OR guideline)',
    coreTerms: ["osteoporosis", "osteoporose", "adrenal insufficiency", "insuficiencia adrenal"],
    interventionDrugTerms: ["alendronate", "zoledronic acid", "denosumab", "romosozumab", "hydrocortisone"],
    excludeTerms: ["animal bone"],
  },

  // 17. Dermatologia (2 clusters)
  {
    id: "derm_atopic_dermatitis",
    specialtySlug: "dermatologia",
    label: "Dermatite atópica",
    searchQuery: '("atopic dermatitis") AND (AAD OR EADV OR SBD OR guideline)',
    coreTerms: ["atopic dermatitis", "dermatite atopica", "atopic eczema"],
    interventionDrugTerms: [
      "emollient", "hidratante", "topical corticosteroid", "corticoide topico",
      "tacrolimus", "dupilumab", "dupilumabe", "upadacitinib", "abrocitinib",
      "baricitinib", "tralokinumab", "jak inhibitor", "cyclosporine", "ciclosporina",
    ],
    excludeTerms: ["contact dermatitis only", "seborrheic dermatitis only"],
  },
  {
    id: "derm_psoriasis_melanoma",
    specialtySlug: "dermatologia",
    label: "Psoríase e melanoma cutâneo",
    searchQuery: '("psoriasis" OR "cutaneous melanoma") AND (AAD OR EADV OR guideline)',
    coreTerms: ["psoriasis", "psoriase", "cutaneous melanoma", "melanoma cutaneo"],
    interventionDrugTerms: ["secukinumab", "risankizumab", "guselkumab", "methotrexate", "dermoscopy"],
    excludeTerms: ["uveal melanoma"],
  },

  // 18. Hematologia (2 clusters)
  {
    id: "hema_vte",
    specialtySlug: "hematologia",
    label: "Tromboembolismo venoso (TVP e TEP)",
    searchQuery: '("venous thromboembolism" OR "pulmonary embolism" OR "deep vein thrombosis") AND (ASH OR ESC OR guideline)',
    coreTerms: [
      "venous thromboembolism", "tromboembolismo venoso", "pulmonary embolism",
      "embolia pulmonar", "deep vein thrombosis", "trombose venosa profunda",
    ],
    interventionDrugTerms: [
      "doac", "apixaban", "apixabana", "rivaroxaban", "rivaroxabana",
      "dabigatran", "enoxaparin", "enoxaparina", "warfarin", "varfarina",
      "wells score", "d-dimer", "d-dimero", "thrombolysis",
    ],
    excludeTerms: ["arterial thrombosis only"],
  },
  {
    id: "hema_anemia_transfusion",
    specialtySlug: "hematologia",
    label: "Anemias e medicina transfusional",
    searchQuery: '("iron deficiency anemia" OR "red blood cell transfusion") AND (ASH OR AABB OR guideline)',
    coreTerms: [
      "iron deficiency anemia", "anemia ferropriva", "red blood cell transfusion",
      "transfusao de hemacias", "sickle cell disease", "doenca falciforme",
    ],
    interventionDrugTerms: ["ferric carboxymaltose", "ferrous sulfate", "hemoglobin threshold", "hydroxyurea"],
    excludeTerms: ["veterinary"],
  },

  // 19. Oncologia (2 clusters)
  {
    id: "onco_early_breast_cancer",
    specialtySlug: "oncologia",
    label: "Câncer de mama em estádio inicial",
    searchQuery: '("early breast cancer") AND (ESMO OR ASCO OR NCCN OR guideline)',
    coreTerms: [
      "early breast cancer", "cancer de mama em estadio inicial", "cancer de mama inicial",
      "early-stage breast cancer",
    ],
    interventionDrugTerms: [
      "trastuzumab", "trastuzumabe", "pertuzumab", "t-dm1", "abemaciclib",
      "ribociclib", "tamoxifen", "tamoxifeno", "anastrozole", "letrozole",
      "neoadjuvant", "adjuvant endocrine", "pembrolizumab",
    ],
    excludeTerms: ["metastatic only", "screening mammography only"],
  },
  {
    id: "onco_thoracic_gi",
    specialtySlug: "oncologia",
    label: "Neoplasias torácicas, gastrointestinais e cuidados paliativos",
    searchQuery: '("non-small cell lung cancer" OR "colorectal cancer" OR "palliative oncology") AND (ESMO OR ASCO)',
    coreTerms: [
      "non-small cell lung cancer", "cancer de pulmao", "colorectal cancer",
      "cancer colorretal", "palliative care in oncology",
    ],
    interventionDrugTerms: ["osimertinib", "pembrolizumab", "nivolumab", "folfox", "immunotherapy"],
    excludeTerms: ["in vitro cell line"],
  },

  // 20. Anestesiologia (2 clusters)
  {
    id: "anest_difficult_airway",
    specialtySlug: "anestesiologia",
    label: "Manejo de via aérea difícil no adulto",
    searchQuery: '("difficult airway") AND (ASA OR DAS OR guideline)',
    coreTerms: [
      "difficult airway", "via aerea dificil", "airway management",
      "manejo de via aerea", "failed intubation", "unanticipated difficult intubation",
    ],
    interventionDrugTerms: [
      "videolaryngoscop", "videolaringoscop", "supraglottic airway", "mascara laringea",
      "cricothyrotomy", "cricotireoidostomia", "capnography", "capnografia",
      "awake intubation", "intubacao acordado", "sugammadex", "rocuronium", "rocuronio",
    ],
    excludeTerms: ["pediatric airway only", "airway microbiota"],
  },
  {
    id: "anest_perioperative_regional",
    specialtySlug: "anestesiologia",
    label: "Avaliação pré-anestésica, sedação e bloqueios regionais",
    searchQuery: '("preoperative fasting" OR "regional anesthesia" OR "procedural sedation") AND (ASA OR ESAIC OR guideline)',
    coreTerms: [
      "preoperative fasting", "jejum pre-operatorio", "regional anesthesia",
      "anestesia regional", "neuraxial block", "procedural sedation",
    ],
    interventionDrugTerms: ["bupivacaine", "ropivacaine", "glp-1 agonist perioperative", "ultrasound-guided block"],
    excludeTerms: ["veterinary"],
  },

  // 21. Neurocirurgia (2 clusters)
  {
    id: "neurosurg_severe_tbi",
    specialtySlug: "neurocirurgia",
    label: "Traumatismo cranioencefálico (TCE) grave",
    searchQuery: '("severe traumatic brain injury") AND ("Brain Trauma Foundation" OR guideline)',
    coreTerms: [
      "severe traumatic brain injury", "traumatismo cranioencefalico grave",
      "tce grave", "traumatic brain injury", "intracranial hypertension",
    ],
    interventionDrugTerms: [
      "intracranial pressure", "pressao intracraniana", "pic", "icp monitoring",
      "decompressive craniectomy", "craniectomia descompressiva",
      "hypertonic saline", "salina hipertonica", "mannitol", "manitol",
      "cerebral perfusion pressure", "ppc", "tranexamic acid",
    ],
    excludeTerms: ["mild concussion only", "sport concussion only", "pediatric tbi only"],
  },
  {
    id: "neurosurg_sah_spine",
    specialtySlug: "neurocirurgia",
    label: "Hemorragia subaracnóidea aneurismática e trauma raquimedular",
    searchQuery: '("aneurysmal subarachnoid hemorrhage" OR "spinal cord injury") AND (AHA OR CNS OR guideline)',
    coreTerms: [
      "subarachnoid hemorrhage", "hemorragia subaracnoidea", "spinal cord injury",
      "trauma raquimedular",
    ],
    interventionDrugTerms: ["nimodipine", "nimodipino", "endovascular coiling", "clipping"],
    excludeTerms: ["animal model"],
  },

  // 22. Psiquiatria (2 clusters)
  {
    id: "psych_major_depression",
    specialtySlug: "psiquiatria",
    label: "Transtorno depressivo maior",
    searchQuery: '("major depressive disorder") AND (CANMAT OR APA OR NICE OR guideline)',
    coreTerms: [
      "major depressive disorder", "transtorno depressivo maior",
      "major depression", "depressao maior", "treatment-resistant depression",
    ],
    interventionDrugTerms: [
      "ssri", "isrs", "snri", "sertraline", "sertralina", "escitalopram",
      "fluoxetine", "fluoxetina", "venlafaxine", "venlafaxina", "bupropion",
      "bupropiona", "esketamine", "escetamina", "cognitive behavioral therapy",
      "terapia cognitivo-comportamental", "phq-9", "lithium",
    ],
    excludeTerms: [
      "respiratory depression", "depressao respiratoria", "st-segment depression",
      "st depression", "bone marrow depression", "myocardial depression",
      "postpartum depression only", "bipolar depression only",
    ],
  },
  {
    id: "psych_bipolar_schizophrenia",
    specialtySlug: "psiquiatria",
    label: "Transtorno bipolar, esquizofrenia e ansiedade",
    searchQuery: '("bipolar disorder" OR "schizophrenia" OR "generalized anxiety disorder") AND (CANMAT OR APA OR NICE)',
    coreTerms: [
      "bipolar disorder", "transtorno bipolar", "schizophrenia", "esquizofrenia",
      "generalized anxiety disorder", "transtorno de ansiedade",
    ],
    interventionDrugTerms: ["lithium", "litio", "quetiapine", "olanzapine", "clozapine", "clozapina", "risperidone"],
    excludeTerms: ["animal model"],
  },

  // 23. Ortopedia (2 clusters)
  {
    id: "orto_proximal_femur",
    specialtySlug: "ortopedia",
    label: "Fratura do fêmur proximal no idoso",
    searchQuery: '("hip fracture" OR "proximal femur fracture") AND (AAOS OR NICE OR guideline)',
    coreTerms: [
      "hip fracture", "fratura do femur proximal", "proximal femur fracture",
      "femoral neck fracture", "intertrochanteric fracture", "fratura de quadril",
    ],
    interventionDrugTerms: [
      "early surgery", "cirurgia precoce", "hemiarthroplasty", "hemiartroplastia",
      "total hip arthroplasty", "cephalomedullary nail", "haste cefalomedular",
      "fascia iliaca block", "bloqueio de fascia iliaca", "orthogeriatric", "tromboprofilaxia",
    ],
    excludeTerms: ["pediatric femur", "periprosthetic only"],
  },
  {
    id: "orto_osteoarthritis_fracture",
    specialtySlug: "ortopedia",
    label: "Osteoartrite e trauma ortopédico",
    searchQuery: '("knee osteoarthritis" OR "open fracture") AND (AAOS OR OARSI OR guideline)',
    coreTerms: ["knee osteoarthritis", "osteoartrite de joelho", "open fracture", "fratura exposta"],
    interventionDrugTerms: ["arthroplasty", "artroplastia", "intra-articular", "debridement"],
    excludeTerms: ["veterinary"],
  },

  // 24. Otorrinolaringologia (2 clusters)
  {
    id: "orl_rhinosinusitis",
    specialtySlug: "otorrinolaringologia",
    label: "Rinossinusite aguda e crônica",
    searchQuery: '("rhinosinusitis") AND (EPOS OR AAO-HNS OR guideline)',
    coreTerms: [
      "rhinosinusitis", "rinossinusite", "acute bacterial rhinosinusitis",
      "chronic rhinosinusitis", "nasal polyps", "polipose nasal",
    ],
    interventionDrugTerms: [
      "intranasal corticosteroid", "corticoide intranasal", "saline irrigation",
      "lavagem nasal", "amoxicillin-clavulanate", "amoxicilina-clavulanato",
      "dupilumab", "mepolizumab", "endoscopic sinus surgery",
    ],
    excludeTerms: ["fungal sinusitis animal", "odontogenic only"],
  },
  {
    id: "orl_otitis_hearing",
    specialtySlug: "otorrinolaringologia",
    label: "Otite média, perda auditiva súbita e vertigem",
    searchQuery: '("acute otitis media" OR "sudden sensorineural hearing loss" OR "BPPV") AND guideline',
    coreTerms: [
      "acute otitis media", "otite media aguda", "sudden sensorineural hearing loss",
      "perda auditiva subita", "benign paroxysmal positional vertigo", "vppb",
    ],
    interventionDrugTerms: ["intratympanic corticosteroid", "epley maneuver", "amoxicillin"],
    excludeTerms: ["hearing assistance technology", "school screening"],
  },

  // 25. Radiologia e Diagnóstico por Imagem (2 clusters)
  {
    id: "radiol_pulmonary_nodule",
    specialtySlug: "radiologia",
    label: "Nódulo pulmonar solitário (Fleischner / Lung-RADS)",
    searchQuery: '("pulmonary nodule" OR "Fleischner" OR "Lung-RADS") AND (guideline OR consensus)',
    coreTerms: [
      "solitary pulmonary nodule", "nodulo pulmonar solitario", "pulmonary nodule",
      "nodulo pulmonar", "fleischner", "lung-rads", "subsolid nodule",
    ],
    interventionDrugTerms: [
      "low-dose ct", "tc de baixa dose", "pet-ct", "brock model", "follow-up ct",
      "biopsy", "ground-glass", "vidro fosco",
    ],
    excludeTerms: ["thyroid nodule", "liver nodule", "breast nodule"],
  },
  {
    id: "radiol_birads_contrast",
    specialtySlug: "radiologia",
    label: "BI-RADS, LI-RADS e segurança de meios de contraste",
    searchQuery: '("BI-RADS" OR "LI-RADS" OR "contrast media safety") AND (ACR OR ESUR OR guideline)',
    coreTerms: ["bi-rads", "li-rads", "contrast media", "meio de contraste", "gadolinium"],
    interventionDrugTerms: ["iodinated contrast", "nephrogenic systemic fibrosis", "mammography"],
    excludeTerms: ["preclinical imaging"],
  },

  // 26. Patologia (2 clusters)
  {
    id: "pathol_breast_her2",
    specialtySlug: "patologia",
    label: "Avaliação anatomopatológica e testagem de HER2",
    searchQuery: '("HER2 testing" OR "HER2-low") AND (ASCO OR CAP OR guideline)',
    coreTerms: [
      "her2 testing", "testagem de her2", "her2-low", "her2 ultralow",
      "erbb2 testing", "breast cancer biomarker testing",
    ],
    interventionDrugTerms: [
      "immunohistochemistry", "imuno-histoquimica", "ihc", "ish", "fish",
      "cold ischemia time", "tempo de isquemia fria", "formalin fixation", "fixacao em formol",
      "trastuzumab deruxtecan",
    ],
    excludeTerms: ["gastric her2 only", "animal tumor"],
  },
  {
    id: "pathol_molecular_biomarkers",
    specialtySlug: "patologia",
    label: "Biomarcadores moleculares e anatomia patológica oncológica",
    searchQuery: '("PD-L1 testing" OR "MSI-H MMR testing" OR "molecular pathology") AND (CAP OR ASCO OR guideline)',
    coreTerms: ["pd-l1 testing", "mismatch repair", "microsatellite instability", "molecular pathology"],
    interventionDrugTerms: ["ngs", "next-generation sequencing", "pcr", "liquid biopsy"],
    excludeTerms: ["plant pathology"],
  },

  // 27. Medicina de Família e Comunidade (2 clusters)
  {
    id: "mfc_primary_hypertension",
    specialtySlug: "medicina-de-familia-e-comunidade",
    label: "Hipertensão arterial na Atenção Primária",
    searchQuery: '("primary care" AND "hypertension") AND (WHO OR SBC OR ESC OR guideline)',
    coreTerms: [
      "hipertensao arterial sistemica", "primary care hypertension",
      "atencao primaria hipertensao", "blood pressure control in primary care",
      "hypertension guideline",
    ],
    interventionDrugTerms: [
      "mapa", "mrpa", "ambulatory blood pressure", "home blood pressure",
      "losartan", "losartana", "amlodipine", "anlodipino", "hydrochlorothiazide",
      "hidroclorotiazida", "enalapril", "single-pill combination",
    ],
    excludeTerms: ["pulmonary hypertension", "portal hypertension", "intracranial hypertension", "gestational hypertension"],
  },
  {
    id: "mfc_chronic_care_aps",
    specialtySlug: "medicina-de-familia-e-comunidade",
    label: "Cuidado longitudinal de doenças crônicas na APS",
    searchQuery: '("primary health care" AND "multimorbidity" OR "chronic disease management") AND (WHO OR NICE OR guideline)',
    coreTerms: ["multimorbidity", "multimorbidade", "primary health care", "atencao primaria a saude"],
    interventionDrugTerms: ["care coordination", "lifestyle intervention", "smoking cessation"],
    excludeTerms: ["quebec human resources", "nursing competence"],
  },

  // 28. Geriatria (2 clusters)
  {
    id: "geriat_delirium",
    specialtySlug: "geriatria",
    label: "Delirium no idoso hospitalizado",
    searchQuery: '("delirium") AND ("older adults" OR "hospitalized") AND (NICE OR AGS OR guideline)',
    coreTerms: [
      "delirium", "acute confusional state", "estado confusional agudo",
      "postoperative delirium", "delirium no idoso",
    ],
    interventionDrugTerms: [
      "cam", "confusion assessment method", "help program", "multicomponent non-pharmacological",
      "haloperidol", "antipsychotic", "antipsicotico", "benzodiazepine avoidance",
      "deprescribing", "beers criteria",
    ],
    excludeTerms: ["delirium tremens only", "alcohol withdrawal only", "pediatric delirium"],
  },
  {
    id: "geriat_frailty_polypharmacy",
    specialtySlug: "geriatria",
    label: "Fragilidade, polifarmácia e critérios de Beers/STOPP-START",
    searchQuery: '("Beers criteria" OR "STOPP START" OR "frailty management") AND (AGS OR guideline)',
    coreTerms: ["beers criteria", "stopp/start", "polypharmacy", "polifarmacia", "frailty", "fragilidade"],
    interventionDrugTerms: ["deprescribing", "desprescricao", "comprehensive geriatric assessment", "aga"],
    excludeTerms: ["gabapentinoid-opioid chronic pain"],
  },

  // 29. Medicina Preventiva (2 clusters)
  {
    id: "prev_cervical_screening",
    specialtySlug: "medicina-preventiva",
    label: "Rastreamento do câncer do colo do útero (DNA-HPV / citologia)",
    searchQuery: '("cervical cancer screening" OR "HPV DNA testing") AND (WHO OR USPSTF OR INCA OR guideline)',
    coreTerms: [
      "cervical cancer screening", "rastreamento do cancer do colo do utero",
      "hpv dna testing", "teste molecular de hpv", "pap smear", "citopatologico",
    ],
    interventionDrugTerms: [
      "primary hpv testing", "dna-hpv", "self-sampling", "autocoleta",
      "colposcopy", "colposcopia", "hpv vaccination", "vacina hpv", "conitec",
    ],
    excludeTerms: ["cervical spine", "coluna cervical"],
  },
  {
    id: "prev_cancer_immunization",
    specialtySlug: "medicina-preventiva",
    label: "Rastreamento oncológico populacional e imunização do adulto",
    searchQuery: '("colorectal cancer screening" OR "breast cancer screening" OR "adult immunization") AND (USPSTF OR WHO OR guideline)',
    coreTerms: [
      "colorectal cancer screening", "rastreamento cancer colorretal",
      "breast cancer screening", "rastreamento mamografico", "adult immunization",
    ],
    interventionDrugTerms: ["fit test", "colonoscopy", "mammography", "pni", "vaccine schedule"],
    excludeTerms: ["hearing screening"],
  },
];

export function getClustersForSpecialty(
  specialtySlug: string,
): readonly ClinicalTaxonomyCluster[] {
  return CLINICAL_TAXONOMY_CLUSTERS.filter(
    (c) => c.specialtySlug === specialtySlug,
  );
}

export function getSpecialtyMonitoringProfile(
  specialtySlug: string,
): SpecialtyMonitoringProfile | null {
  return (
    SPECIALTY_MONITORING_PROFILES.find(
      (p) => p.specialtySlug === specialtySlug,
    ) ?? null
  );
}

export function getAllBrazilianMedicalJournals(): readonly string[] {
  return Array.from(
    new Set(SPECIALTY_MONITORING_PROFILES.flatMap((p) => p.brazilianJournals)),
  );
}
