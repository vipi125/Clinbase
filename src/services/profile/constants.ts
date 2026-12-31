import {
  BRAZILIAN_UFS,
  type InterestedModule,
  type ProfessionalCategory,
} from "@/auth/schemas";

export interface ProfessionalCategoryMeta {
  readonly value: ProfessionalCategory;
  readonly label: string;
  readonly shortHint: string;
  readonly showEducationFields: boolean;
  readonly showResidencyFields: boolean;
  readonly showCrmFields: boolean;
}

export const PROFESSIONAL_CATEGORY_OPTIONS: readonly ProfessionalCategoryMeta[] =
  [
    {
      value: "student",
      label: "Estudante de Medicina",
      shortHint: "Graduação em andamento (ciclo básico ou clínico).",
      showEducationFields: true,
      showResidencyFields: false,
      showCrmFields: false,
    },
    {
      value: "intern",
      label: "Interno de Medicina",
      shortHint: "Estágio curricular obrigatório (internato).",
      showEducationFields: true,
      showResidencyFields: false,
      showCrmFields: false,
    },
    {
      value: "physician",
      label: "Médico generalista",
      shortHint: "Atuação clínica geral, atenção primária ou pronto atendimento.",
      showEducationFields: true,
      showResidencyFields: false,
      showCrmFields: true,
    },
    {
      value: "resident",
      label: "Médico residente",
      shortHint: "Programa de residência médica em andamento.",
      showEducationFields: false,
      showResidencyFields: true,
      showCrmFields: true,
    },
    {
      value: "specialist_physician",
      label: "Médico especialista",
      shortHint: "Atuação focada em uma ou mais especialidades médicas.",
      showEducationFields: false,
      showResidencyFields: true,
      showCrmFields: true,
    },
    {
      value: "other_health_professional",
      label: "Outro profissional da saúde",
      shortHint: "Enfermagem, Farmácia, Fisioterapia, Odontologia e áreas afins.",
      showEducationFields: true,
      showResidencyFields: false,
      showCrmFields: false,
    },
    {
      value: "other",
      label: "Outro",
      shortHint: "Pesquisador, docente, gestor ou outro perfil.",
      showEducationFields: true,
      showResidencyFields: false,
      showCrmFields: false,
    },
  ];

export interface InterestedModuleMeta {
  readonly value: InterestedModule;
  readonly label: string;
  readonly description: string;
}

export const INTERESTED_MODULE_OPTIONS: readonly InterestedModuleMeta[] = [
  {
    value: "clinical_library",
    label: "Biblioteca clínica",
    description: "Doenças, síndromes e revisões clínicas estruturadas.",
  },
  {
    value: "pharmacology",
    label: "Farmacologia",
    description: "Princípios ativos, apresentações, posologias e ajustes.",
  },
  {
    value: "medical_prescription",
    label: "Prescrição médica",
    description: "Modelos estruturados por contexto assistencial.",
  },
  {
    value: "protocols_guidelines",
    label: "Protocolos e diretrizes",
    description: "Linhas terapêuticas, critérios e fluxos de conduta.",
  },
  {
    value: "sus_access",
    label: "SUS e acesso a medicamentos",
    description: "Enquadramento CBAF, CESAF, CEAF/PCDT e uso hospitalar.",
  },
  {
    value: "regional_pricing",
    label: "Preços regionais",
    description: "Referência CMED separada de preços comerciais por CEP/município.",
  },
  {
    value: "medical_documents",
    label: "Documentos e formulários médicos",
    description: "Receituários, atestados, LME/CEAF, relatórios e Declaração de Óbito.",
  },
];

export const COUNTRY_OPTIONS = [
  { code: "BR", label: "Brasil" },
  { code: "PT", label: "Portugal" },
  { code: "AR", label: "Argentina" },
  { code: "UY", label: "Uruguai" },
  { code: "PY", label: "Paraguai" },
  { code: "US", label: "Estados Unidos" },
] as const;

export const LANGUAGE_OPTIONS = [
  { code: "pt-BR", label: "Português (Brasil)" },
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
] as const;

export const BRAZILIAN_UF_OPTIONS = BRAZILIAN_UFS;

export function getProfessionalCategoryLabel(
  category: ProfessionalCategory | null,
): string | null {
  if (!category) return null;
  return (
    PROFESSIONAL_CATEGORY_OPTIONS.find((item) => item.value === category)
      ?.label ?? category
  );
}

export function formatPostalCode(digits: string | null): string {
  if (!digits) return "";
  const clean = digits.replace(/\D/g, "").slice(0, 8);
  if (clean.length <= 5) return clean;
  return `${clean.slice(0, 5)}-${clean.slice(5)}`;
}
