/**
 * Dicionário explícito e auditável de siglas clínicas ambíguas na prática médica brasileira.
 *
 * Princípio de segurança clínica (CLINBASE):
 * Quando uma sigla possui dois ou mais significados clínicos relevantes na prática brasileira
 * (ex.: IRA, IC, FA, DM, BAV, TV), a busca global NUNCA deve presumir um único significado como
 * inequívoco — deve sinalizar a ambiguidade e listar explicitamente as interpretações possíveis
 * com suas respectivas especialidades e termos de refinamento.
 */

export interface AmbiguousAcronymInterpretation {
  readonly fullName: string;
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly suggestedQuery: string;
}

export interface AmbiguousAcronymEntry {
  readonly acronym: string;
  readonly normalizedKey: string;
  readonly note: string;
  readonly interpretations: readonly AmbiguousAcronymInterpretation[];
}

export const AMBIGUOUS_CLINICAL_ACRONYMS: readonly AmbiguousAcronymEntry[] = [
  {
    acronym: "IRA",
    normalizedKey: "ira",
    note: "Sigla ambígua na prática médica brasileira; selecione o significado clínico desejado.",
    interpretations: [
      {
        fullName: "Injúria Renal Aguda (Insuficiência Renal Aguda)",
        specialtySlug: "nefrologia",
        specialtyName: "Nefrologia / Clínica Médica",
        suggestedQuery: "Injúria renal aguda",
      },
      {
        fullName: "Insuficiência Respiratória Aguda",
        specialtySlug: "emergencia",
        specialtyName: "Emergência / Pneumologia",
        suggestedQuery: "Insuficiência respiratória aguda",
      },
    ],
  },
  {
    acronym: "IC",
    normalizedKey: "ic",
    note: "Sigla ambígua com múltiplos usos em Cardiologia e Terapia Intensiva.",
    interpretations: [
      {
        fullName: "Insuficiência Cardíaca (ICFEr / ICFEp)",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        suggestedQuery: "Insuficiência cardíaca",
      },
      {
        fullName: "Insuficiência Coronariana",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        suggestedQuery: "Síndrome coronariana",
      },
      {
        fullName: "Índice Cardíaco (parâmetro hemodinâmico)",
        specialtySlug: "terapia-intensiva",
        specialtyName: "Terapia Intensiva",
        suggestedQuery: "Choque",
      },
    ],
  },
  {
    acronym: "FA",
    normalizedKey: "fa",
    note: "Sigla ambígua entre arritmia cardíaca e exame laboratorial.",
    interpretations: [
      {
        fullName: "Fibrilação Atrial",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        suggestedQuery: "Fibrilação atrial",
      },
      {
        fullName: "Fosfatase Alcalina (enzima canalicular/óssea)",
        specialtySlug: "gastroenterologia",
        specialtyName: "Gastroenterologia / Clínica Médica",
        suggestedQuery: "Colestase",
      },
    ],
  },
  {
    acronym: "DM",
    normalizedKey: "dm",
    note: "Sigla ambígua entre doenças endócrinas, reumatológicas e neurológicas.",
    interpretations: [
      {
        fullName: "Diabetes Mellitus (DM1 / DM2)",
        specialtySlug: "endocrinologia",
        specialtyName: "Endocrinologia / Clínica Médica",
        suggestedQuery: "Diabetes mellitus",
      },
      {
        fullName: "Dermatomiosite",
        specialtySlug: "reumatologia",
        specialtyName: "Reumatologia",
        suggestedQuery: "Dermatomiosite",
      },
      {
        fullName: "Distrofia Muscular",
        specialtySlug: "neurologia",
        specialtyName: "Neurologia",
        suggestedQuery: "Distrofia muscular",
      },
    ],
  },
  {
    acronym: "BAV",
    normalizedKey: "bav",
    note: "Sigla ambígua entre distúrbio de condução cardíaca e sintoma oftalmológico.",
    interpretations: [
      {
        fullName: "Bloqueio Atrioventricular",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        suggestedQuery: "Bloqueio atrioventricular",
      },
      {
        fullName: "Baixa Acuidade Visual",
        specialtySlug: "oftalmologia",
        specialtyName: "Oftalmologia",
        suggestedQuery: "Baixa acuidade visual",
      },
    ],
  },
  {
    acronym: "TV",
    normalizedKey: "tv",
    note: "Sigla ambígua entre arritmia ventricular e trombose venosa.",
    interpretations: [
      {
        fullName: "Taquicardia Ventricular",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia / Emergência",
        suggestedQuery: "Taquicardia ventricular",
      },
      {
        fullName: "Trombose Venosa (TVP / TVC)",
        specialtySlug: "clinica-medica",
        specialtyName: "Clínica Médica / Cirurgia",
        suggestedQuery: "Trombose venosa",
      },
    ],
  },
  {
    acronym: "PAC",
    normalizedKey: "pac",
    note: "Sigla mais usada para pneumonia, podendo também designar pressão arterial central.",
    interpretations: [
      {
        fullName: "Pneumonia Adquirida na Comunidade",
        specialtySlug: "pneumologia",
        specialtyName: "Pneumologia / Clínica Médica",
        suggestedQuery: "Pneumonia",
      },
      {
        fullName: "Pressão Arterial Central",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        suggestedQuery: "Hipertensão arterial",
      },
    ],
  },
  {
    acronym: "EA",
    normalizedKey: "ea",
    note: "Sigla ambígua entre valvopatia, espondiloartrite e farmacovigilância.",
    interpretations: [
      {
        fullName: "Estenose Aórtica",
        specialtySlug: "cardiologia",
        specialtyName: "Cardiologia",
        suggestedQuery: "Estenose aórtica",
      },
      {
        fullName: "Espondilite Anquilosante",
        specialtySlug: "reumatologia",
        specialtyName: "Reumatologia",
        suggestedQuery: "Espondilite anquilosante",
      },
      {
        fullName: "Evento Adverso medicamentoso",
        specialtySlug: "clinica-medica",
        specialtyName: "Farmacovigilância",
        suggestedQuery: "Evento adverso",
      },
    ],
  },
];

const ACRONYM_INDEX = new Map<string, AmbiguousAcronymEntry>(
  AMBIGUOUS_CLINICAL_ACRONYMS.map((entry) => [entry.normalizedKey, entry]),
);

function normalizeAcronymQuery(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

/**
 * Detecta se a consulta exata corresponde a uma sigla clínica ambígua conhecida.
 * Retorna `null` quando não há ambiguidade cadastrada para o termo pesquisado.
 */
export function resolveAmbiguousAcronym(
  rawQuery: string,
): AmbiguousAcronymEntry | null {
  const normalized = normalizeAcronymQuery(rawQuery);
  if (!normalized || normalized.length > 8) {
    return null;
  }
  return ACRONYM_INDEX.get(normalized) ?? null;
}
