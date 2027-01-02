export type ContentMaturityState =
  | "specialty_registered"
  | "draft"
  | "in_review"
  | "published";

export interface SpecialtyNavNode {
  slug: string;
  name: string;
  isPilot: boolean;
  maturity: ContentMaturityState;
  plannedFocusTopics?: string[];
}

export interface DynamicSpecialtyNavItem {
  readonly slug: string;
  readonly name: string;
  readonly publishedChapterCount: number;
  readonly maturity: ContentMaturityState;
  readonly isPilot?: boolean;
  readonly plannedFocusTopics?: readonly string[];
}

export interface SearchCategoryMeta {
  id:
    | "diseases"
    | "medications"
    | "active_ingredients"
    | "brand_names"
    | "protocols"
    | "prescriptions";
  label: string;
  description: string;
}

export interface PlatformModuleMeta {
  code: string;
  title: string;
  summary: string;
  phaseLabel: string;
  href?: string;
}

export interface MedicalDocumentAreaMeta {
  id:
    | "prescriptions_recipes"
    | "certificates_declarations"
    | "medication_reports_lme_judicial"
    | "death_certificate";
  number: string;
  title: string;
  description: string;
  scopeHighlights: string[];
  statusLabel: string;
}

export const MATURITY_LABELS: Record<
  ContentMaturityState,
  { label: string; description: string }
> = {
  specialty_registered: {
    label: "Especialidade cadastrada",
    description:
      "Estrutura taxonômica pronta no sistema; aguarda curadoria e revisão clínica para publicação.",
  },
  draft: {
    label: "Em elaboração",
    description: "Rascunho interno restrito ao painel editorial.",
  },
  in_review: {
    label: "Em revisão",
    description:
      "Em conferência médica qualificada com checagem de fontes antes da publicação.",
  },
  published: {
    label: "Validado e publicado",
    description:
      "Conteúdo com fonte identificável, data de revisão e aprovação humana qualificada.",
  },
};

export const SEARCH_CATEGORIES: SearchCategoryMeta[] = [
  {
    id: "diseases",
    label: "Doenças",
    description: "Condições clínicas, síndromes, subcapítulos e siglas",
  },
  {
    id: "medications",
    label: "Medicamentos",
    description: "Fichas farmacológicas completas e ajustes posológicos",
  },
  {
    id: "active_ingredients",
    label: "Princípios ativos",
    description: "Denominação Comum Brasileira (DCB) e substâncias ativas",
  },
  {
    id: "brand_names",
    label: "Nomes comerciais",
    description: "Nomes comerciais vinculados explicitamente ao princípio ativo",
  },
  {
    id: "protocols",
    label: "Protocolos",
    description: "Linhas terapêuticas (1ª, 2ª, alternativas e refratários)",
  },
  {
    id: "prescriptions",
    label: "Prescrições",
    description: "Modelos estruturados por contexto assistencial",
  },
];

/**
 * Estrutura taxonômica inicial (sem conteúdo clínico inventado).
 * Todas as 29 especialidades cadastradas permanecem suportadas dinamicamente;
 * Cardiologia, Clínica Médica, Emergência e Urologia são apenas frentes iniciais de validação de conteúdo.
 */
export const INITIAL_SPECIALTIES: SpecialtyNavNode[] = [
  {
    slug: "cardiologia",
    name: "Cardiologia",
    isPilot: true,
    maturity: "specialty_registered",
    plannedFocusTopics: [
      "Hipertensão arterial",
      "Insuficiência cardíaca",
      "Síndrome coronariana aguda",
      "Arritmias e bloqueios",
    ],
  },
  {
    slug: "clinica-medica",
    name: "Clínica Médica",
    isPilot: true,
    maturity: "specialty_registered",
    plannedFocusTopics: [
      "Diabetes mellitus",
      "DPOC",
      "Pneumonia",
      "Injúria renal aguda",
    ],
  },
  {
    slug: "emergencia",
    name: "Emergência",
    isPilot: true,
    maturity: "specialty_registered",
    plannedFocusTopics: [
      "Sepse",
      "Choque",
      "Parada cardiorrespiratória",
      "Insuficiência respiratória",
    ],
  },
  {
    slug: "urologia",
    name: "Urologia",
    isPilot: true,
    maturity: "specialty_registered",
  },
  {
    slug: "terapia-intensiva",
    name: "Terapia Intensiva",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "ginecologia-e-obstetricia",
    name: "Ginecologia e Obstetrícia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "pediatria",
    name: "Pediatria",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "oftalmologia",
    name: "Oftalmologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "cirurgia",
    name: "Cirurgia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "reumatologia",
    name: "Reumatologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "pneumologia",
    name: "Pneumologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "neurologia",
    name: "Neurologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "infectologia",
    name: "Infectologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "gastroenterologia",
    name: "Gastroenterologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "nefrologia",
    name: "Nefrologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "endocrinologia",
    name: "Endocrinologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "dermatologia",
    name: "Dermatologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "hematologia",
    name: "Hematologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "oncologia",
    name: "Oncologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "anestesiologia",
    name: "Anestesiologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "neurocirurgia",
    name: "Neurocirurgia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "psiquiatria",
    name: "Psiquiatria",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "ortopedia",
    name: "Ortopedia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "otorrinolaringologia",
    name: "Otorrinolaringologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "radiologia",
    name: "Radiologia e Diagnóstico por Imagem",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "patologia",
    name: "Patologia",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "medicina-de-familia-e-comunidade",
    name: "Medicina de Família e Comunidade",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "geriatria",
    name: "Geriatria",
    isPilot: false,
    maturity: "specialty_registered",
  },
  {
    slug: "medicina-preventiva",
    name: "Medicina Preventiva",
    isPilot: false,
    maturity: "specialty_registered",
  },
];

export const PLATFORM_MODULES: PlatformModuleMeta[] = [
  {
    code: "01",
    title: "Biblioteca Clínica",
    summary:
      "Doenças e síndromes organizadas em blocos estruturados, copiáveis e hierárquicos por especialidade.",
    phaseLabel: "Disponível",
    href: "/biblioteca",
  },
  {
    code: "02",
    title: "Farmacologia",
    summary:
      "Catálogo regulatório brasileiro (ANVISA, CMED e RENAME) e monografias em revisão clínica progressiva.",
    phaseLabel: "Disponível",
    href: "/medicamentos",
  },
  {
    code: "03",
    title: "Prescrição Médica",
    summary:
      "Construtor de prescrição estruturada zero-PHI com alerta de segurança para interações e restrições.",
    phaseLabel: "Disponível",
    href: "/prescricoes",
  },
  {
    code: "04",
    title: "Protocolos e Diretrizes",
    summary:
      "Comparação estruturada entre 1ª linha, 2ª linha, alternativas, alergias, falhas terapêuticas e casos refratários.",
    phaseLabel: "Em curadoria",
    href: "/biblioteca",
  },
  {
    code: "05",
    title: "SUS e Particulares",
    summary:
      "Classificação qualificada (CBAF, CESAF, CEAF/PCDT, Hospitalar), exibida apenas com fonte oficial verificada.",
    phaseLabel: "Em curadoria",
    href: "/medicamentos",
  },
  {
    code: "06",
    title: "Inteligência Econômica",
    summary:
      "Faixas regionais de preço separadas do teto CMED, exibidas apenas quando houver dados reais e autorizados.",
    phaseLabel: "Planejado",
  },
  {
    code: "07",
    title: "Fontes e Versionamento",
    summary:
      "Rastreabilidade obrigatória, citação ABNT/Vancouver, aplicabilidade brasileira, catálogo de sociedades e histórico imutável de versões.",
    phaseLabel: "Disponível",
    href: "/evidencias",
  },
  {
    code: "08",
    title: "Documentos Médicos",
    summary:
      "Orientações oficiais versionadas para receituários, atestados, LME/CEAF, relatórios judiciais e Declaração de Óbito.",
    phaseLabel: "Em preparação",
    href: "/documentos",
  },
];

export const MEDICAL_DOCUMENT_AREAS: MedicalDocumentAreaMeta[] = [
  {
    id: "prescriptions_recipes",
    number: "01",
    title: "Receituários e prescrições",
    description:
      "Tipos de receita, quantidade de vias, retenção, validade, preenchimento correto e acompanhamento de modelos oficiais vigentes.",
    scopeHighlights: [
      "Receita simples, antimicrobianos e controle especial",
      "Notificações específicas e vigência normativa (ANVISA)",
    ],
    statusLabel: "Em preparação",
  },
  {
    id: "certificates_declarations",
    number: "02",
    title: "Atestados e declarações médicas",
    description:
      "Orientações sobre finalidade, campos obrigatórios e emissão correta de atestados, declarações e relatórios circunstanciados.",
    scopeHighlights: [
      "Afastamento, acompanhamento, comparecimento e saúde",
      "Alinhamento às normas vigentes do CFM",
    ],
    statusLabel: "Em preparação",
  },
  {
    id: "medication_reports_lme_judicial",
    number: "03",
    title: "Laudos e solicitações de medicamentos",
    description:
      "Fluxo do Componente Especializado (CEAF/PCDT/LME) e estrutura de relatório médico para demanda judicial, separados por finalidade.",
    scopeHighlights: [
      "LME, renovação e documentos complementares no SUS",
      "Relatório clínico circunstanciado para demanda judicial",
    ],
    statusLabel: "Em preparação",
  },
  {
    id: "death_certificate",
    number: "04",
    title: "Declaração de Óbito",
    description:
      "Orientações campo a campo, sequência causal na Parte I, condições contribuintes na Parte II e critérios de encaminhamento ao IML ou SVO.",
    scopeHighlights: [
      "Baseado no Manual Oficial do Ministério da Saúde",
      "Governança ética e legal própria, sem sugestões automáticas",
    ],
    statusLabel: "Em preparação",
  },
];
