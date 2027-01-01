export const SOURCE_ORGANIZATION_KINDS = [
  "medical_society",
  "journal",
  "government_agency",
  "regulatory_agency",
  "database_index",
  "research_institute",
  "sus_network",
] as const;

export type SourceOrganizationKind = (typeof SOURCE_ORGANIZATION_KINDS)[number];

export const SOURCE_ORGANIZATION_KIND_LABELS: Readonly<
  Record<SourceOrganizationKind, string>
> = {
  medical_society: "Sociedade médica",
  journal: "Periódico científico",
  government_agency: "Órgão governamental",
  regulatory_agency: "Agência regulatória",
  database_index: "Base de dados / Indexador",
  research_institute: "Instituto de pesquisa",
  sus_network: "Rede / Instância do SUS",
};

export const SOURCE_SCOPES = ["national_br", "international", "global"] as const;
export type SourceScope = (typeof SOURCE_SCOPES)[number];

export const SOURCE_SCOPE_LABELS: Readonly<Record<SourceScope, string>> = {
  national_br: "Nacional (Brasil)",
  international: "Internacional",
  global: "Global",
};

export const EVIDENCE_CATEGORIES = [
  "evidence_based_guideline",
  "official_clinical_protocol",
  "society_consensus",
  "systematic_review",
  "meta_analysis",
  "randomized_controlled_trial",
  "observational_study",
  "diagnostic_study",
  "prognostic_study",
  "narrative_review",
  "editorial_commentary",
  "scientific_letter",
  "preprint",
  "regulatory_document",
  "institutional_technical_document",
] as const;

export type EvidenceCategory = (typeof EVIDENCE_CATEGORIES)[number];

export const EVIDENCE_CATEGORY_LABELS: Readonly<
  Record<EvidenceCategory, string>
> = {
  evidence_based_guideline: "Diretriz clínica baseada em evidências",
  official_clinical_protocol: "Protocolo clínico oficial",
  society_consensus: "Consenso ou posicionamento de sociedade médica",
  systematic_review: "Revisão sistemática",
  meta_analysis: "Metanálise",
  randomized_controlled_trial: "Ensaio clínico randomizado",
  observational_study: "Estudo observacional",
  diagnostic_study: "Estudo diagnóstico",
  prognostic_study: "Estudo prognóstico",
  narrative_review: "Revisão narrativa",
  editorial_commentary: "Editorial ou comentário",
  scientific_letter: "Carta científica",
  preprint: "Preprint (não revisado por pares)",
  regulatory_document: "Documento regulatório",
  institutional_technical_document: "Documento técnico institucional",
};

export const SOURCE_VERIFICATION_STATUSES = [
  "verified",
  "pending_verification",
  "verification_failed",
  "incomplete_metadata",
  "corrected",
  "retracted",
  "superseded",
  "in_review",
] as const;

export type SourceVerificationStatus =
  (typeof SOURCE_VERIFICATION_STATUSES)[number];

export const SOURCE_VERIFICATION_STATUS_LABELS: Readonly<
  Record<SourceVerificationStatus, string>
> = {
  verified: "Verificada",
  pending_verification: "Verificação pendente",
  verification_failed: "Falha na verificação",
  incomplete_metadata: "Metadados incompletos",
  corrected: "Corrigida",
  retracted: "Retratada",
  superseded: "Substituída por versão mais recente",
  in_review: "Em revisão",
};

export const BRAZILIAN_ALIGNMENT_STATUSES = [
  "aligned",
  "divergent",
  "no_national_equivalent",
  "under_national_evaluation",
  "outdated_national_document",
  "regulatory_pending_verification",
  "sus_incorporation_unidentified",
  "not_incorporated_sus",
] as const;

export type BrazilianAlignmentStatus =
  (typeof BRAZILIAN_ALIGNMENT_STATUSES)[number];

export const BRAZILIAN_ALIGNMENT_LABELS: Readonly<
  Record<BrazilianAlignmentStatus, string>
> = {
  aligned: "Alinhado (internacional e nacional compatíveis)",
  divergent: "Divergente (diferenças relevantes identificadas)",
  no_national_equivalent: "Sem correspondência nacional identificada",
  under_national_evaluation: "Em avaliação nacional",
  outdated_national_document: "Documento nacional desatualizado",
  regulatory_pending_verification: "Situação regulatória pendente de verificação",
  sus_incorporation_unidentified: "Incorporação no SUS não identificada",
  not_incorporated_sus: "Não incorporado ao SUS (decisão oficial)",
};

export const BRAZILIAN_APPLICABILITY_WARNINGS: Readonly<
  Record<BrazilianAlignmentStatus, { readonly headline: string; readonly detail: string }>
> = {
  aligned: {
    headline: "ALINHAMENTO NACIONAL VERIFICADO",
    detail:
      "A recomendação apresenta compatibilidade documentada com diretriz ou protocolo brasileiro vigente. Verifique disponibilidade local e critérios de dispensação.",
  },
  divergent: {
    headline: "DIVERGÊNCIA ENTRE RECOMENDAÇÃO INTERNACIONAL E NACIONAL",
    detail:
      "Existem diferenças relevantes entre a diretriz internacional e o documento brasileiro. Consulte os detalhes da divergência, a situação regulatória na ANVISA e o protocolo aplicável no Brasil.",
  },
  no_national_equivalent: {
    headline: "RECOMENDAÇÃO INTERNACIONAL — SEM CORRESPONDÊNCIA NACIONAL IDENTIFICADA",
    detail:
      "Esta recomendação consta em diretriz internacional. A ausência de correspondência nacional não significa proibição nem falta de tratamento no Brasil, mas tampouco implica incorporação ao SUS.",
  },
  under_national_evaluation: {
    headline: "TECNOLOGIA OU PROTOCOLO EM AVALIAÇÃO NACIONAL",
    detail:
      "Há processo de avaliação ou atualização em curso em instância brasileira (CONITEC/Ministério da Saúde ou sociedade nacional). Consulte a situação regulatória vigente.",
  },
  outdated_national_document: {
    headline: "DOCUMENTO NACIONAL DESATUALIZADO EM RELAÇÃO À EVIDÊNCIA RECENTE",
    detail:
      "O documento brasileiro de referência antecede atualizações internacionais recentes. Avalie a aplicabilidade clínica, registro na ANVISA e disponibilidade efetiva no serviço.",
  },
  regulatory_pending_verification: {
    headline: "RECOMENDAÇÃO INTERNACIONAL — APLICABILIDADE BRASILEIRA EM VERIFICAÇÃO",
    detail:
      "Esta recomendação consta em diretriz internacional atualizada. A existência dessa recomendação não significa, isoladamente, que o tratamento esteja incorporado ao SUS ou contemplado em protocolo nacional. Consulte a situação regulatória e os documentos brasileiros relacionados.",
  },
  sus_incorporation_unidentified: {
    headline: "INCORPORAÇÃO NO SUS NÃO IDENTIFICADA",
    detail:
      "Não foi identificada incorporação documentada ao SUS até a última verificação. Registro na ANVISA não equivale a incorporação no SUS, e incorporação não equivale a disponibilidade imediata em todos os serviços.",
  },
  not_incorporated_sus: {
    headline: "NÃO INCORPORADO AO SUS (CONFORME DECISÃO OFICIAL)",
    detail:
      "Há decisão oficial documentada de não incorporação ao SUS para a indicação avaliada. Verifique alternativas incorporadas na RENAME/PCDT e a situação regulatória particular.",
  },
};

export const ALGORITHM_ORIGIN_TYPES = [
  "authorized_original",
  "external_link",
  "clinbase_editorial_adaptation",
  "didactic_flowchart",
] as const;

export type AlgorithmOriginType = (typeof ALGORITHM_ORIGIN_TYPES)[number];

export const ALGORITHM_ORIGIN_LABELS: Readonly<
  Record<AlgorithmOriginType, string>
> = {
  authorized_original: "Algoritmo original reproduzido com autorização",
  external_link: "Documento externo oficial (acesso por link)",
  clinbase_editorial_adaptation: "Adaptação editorial CLINBASE",
  didactic_flowchart: "Fluxograma didático baseado em recomendações",
};

export const CLINBASE_ADAPTATION_DISCLAIMER =
  "Adaptação editorial CLINBASE — não é reprodução oficial do documento original.";

export const MONITORING_IMPACT_LEVELS = [
  "informative",
  "low",
  "moderate",
  "high",
  "critical",
] as const;

export type MonitoringImpactLevel = (typeof MONITORING_IMPACT_LEVELS)[number];

export const MONITORING_IMPACT_LABELS: Readonly<
  Record<MonitoringImpactLevel, string>
> = {
  informative: "Informativo",
  low: "Baixo",
  moderate: "Moderado",
  high: "Alto",
  critical: "Crítico",
};

export const MONITORING_EVENT_STATUSES = [
  "detected",
  "verified",
  "impact_assessed",
  "alert_opened",
  "under_review",
  "action_required",
  "no_content_change",
  "resolved",
  "dismissed",
] as const;

export type MonitoringEventStatus = (typeof MONITORING_EVENT_STATUSES)[number];

export const MONITORING_EVENT_STATUS_LABELS: Readonly<
  Record<MonitoringEventStatus, string>
> = {
  detected: "Novo (detectado)",
  verified: "Verificado documentalmente",
  impact_assessed: "Impacto analisado",
  alert_opened: "Alerta editorial aberto",
  under_review: "Em análise editorial",
  action_required: "Ação / revisão clínica requerida",
  no_content_change: "Sem alteração de conteúdo",
  resolved: "Resolvido",
  dismissed: "Descartado (histórico preservado)",
};

export const MONITORING_DOCUMENT_TYPES = [
  "new_guideline",
  "guideline_update",
  "new_version",
  "erratum",
  "retraction",
  "expression_of_concern",
  "clinical_trial",
  "systematic_review",
  "meta_analysis",
  "brazilian_protocol_update",
  "regulatory_change",
  "superseded_document",
  "other",
] as const;

export type MonitoringDocumentType = (typeof MONITORING_DOCUMENT_TYPES)[number];

export const MONITORING_DOCUMENT_TYPE_LABELS: Readonly<
  Record<MonitoringDocumentType, string>
> = {
  new_guideline: "Nova diretriz clínica",
  guideline_update: "Atualização de diretriz",
  new_version: "Nova versão de documento",
  erratum: "Correção ou errata",
  retraction: "Retratação",
  expression_of_concern: "Expressão de preocupação",
  clinical_trial: "Novo ensaio clínico",
  systematic_review: "Revisão sistemática",
  meta_analysis: "Metanálise",
  brazilian_protocol_update: "Atualização de protocolo brasileiro",
  regulatory_change: "Alteração regulatória",
  superseded_document: "Documento descontinuado / substituído",
  other: "Publicação científica / técnica",
};

export const COMPARISON_AVAILABILITY_TYPES = [
  "full_text_available",
  "partial_document",
  "metadata_only",
  "inaccessible",
] as const;

export type ComparisonAvailability =
  (typeof COMPARISON_AVAILABILITY_TYPES)[number];

export const COMPARISON_AVAILABILITY_LABELS: Readonly<
  Record<ComparisonAvailability, string>
> = {
  full_text_available: "Documento integral disponível",
  partial_document: "Documento parcial (resumo / acesso restrito)",
  metadata_only: "Apenas metadados disponíveis",
  inaccessible: "Documento inacessível",
};

export const MONITORING_IMPACT_PRIORITY_RANK: Readonly<
  Record<MonitoringImpactLevel, number>
> = {
  critical: 5,
  high: 4,
  moderate: 3,
  low: 2,
  informative: 1,
};

export const MONITORING_MATCH_CONFIDENCES = [
  "direct_match",
  "strong_clinical_match",
  "probable_clinical_match",
  "weak_thematic_match",
  "uncertain_match",
] as const;

export type MonitoringMatchConfidence =
  (typeof MONITORING_MATCH_CONFIDENCES)[number];

export const MONITORING_MATCH_CONFIDENCE_LABELS: Readonly<
  Record<MonitoringMatchConfidence, string>
> = {
  direct_match: "Correspondência direta",
  strong_clinical_match: "Correspondência clínica forte",
  probable_clinical_match: "Correspondência clínica provável",
  weak_thematic_match: "Correspondência temática fraca",
  uncertain_match: "Correspondência incerta",
};

export const MONITORING_EVIDENCE_TIERS = [
  "guideline_consensus",
  "official_protocol_regulatory",
  "systematic_review_meta",
  "randomized_trial",
  "observational_study",
  "preliminary_preprint",
  "other",
] as const;

export type MonitoringEvidenceTier = (typeof MONITORING_EVIDENCE_TIERS)[number];

export const MONITORING_EVIDENCE_TIER_LABELS: Readonly<
  Record<MonitoringEvidenceTier, string>
> = {
  guideline_consensus: "Diretriz / Consenso de sociedade",
  official_protocol_regulatory: "Protocolo oficial / Regulatório",
  systematic_review_meta: "Revisão sistemática / Metanálise",
  randomized_trial: "Ensaio clínico randomizado",
  observational_study: "Estudo observacional",
  preliminary_preprint: "Estudo preliminar / Preprint",
  other: "Outro documento científico",
};

export const MONITORING_NATIONAL_STAGES = [
  "new_pcdt",
  "pcdt_update",
  "public_consultation",
  "preliminary_report",
  "final_report",
  "incorporation_recommendation",
  "incorporation_decision",
  "non_incorporation_decision",
  "access_criteria_change",
  "anvisa_registration",
  "anvisa_indication_label_change",
  "anvisa_restriction",
  "anvisa_pharmacovigilance",
  "brazilian_society_guideline",
  "ms_official_communication",
] as const;

export type MonitoringNationalStage =
  (typeof MONITORING_NATIONAL_STAGES)[number];

export const MONITORING_NATIONAL_STAGE_LABELS: Readonly<
  Record<MonitoringNationalStage, string>
> = {
  new_pcdt: "Novo PCDT",
  pcdt_update: "Atualização de PCDT",
  public_consultation: "Consulta pública (não é decisão final)",
  preliminary_report: "Relatório preliminar CONITEC (não definitivo)",
  final_report: "Relatório final CONITEC",
  incorporation_recommendation: "Recomendação de incorporação CONITEC",
  incorporation_decision: "Decisão oficial de incorporação ao SUS",
  non_incorporation_decision: "Decisão oficial de não incorporação ao SUS",
  access_criteria_change: "Alteração de critérios de acesso / dispensação",
  anvisa_registration: "Registro sanitário ANVISA (≠ incorporação SUS)",
  anvisa_indication_label_change: "Alteração de bula / indicação ANVISA",
  anvisa_restriction: "Restrição de uso / prescrição ANVISA",
  anvisa_pharmacovigilance: "Farmacovigilância / VigiMed ANVISA",
  brazilian_society_guideline: "Diretriz / consenso de sociedade brasileira",
  ms_official_communication: "Comunicado clínico Ministério da Saúde",
};

export const LOCATION_PRECISIONS = ["exact", "partial", "unverified"] as const;
export type LocationPrecision = (typeof LOCATION_PRECISIONS)[number];

export const LOCATION_PRECISION_LABELS: Readonly<
  Record<LocationPrecision, string>
> = {
  exact: "Localização exata verificada",
  partial: "Localização parcial",
  unverified: "Localização não verificada",
};

export const SUS_COMPONENT_LABELS: Readonly<Record<string, string>> = {
  cbaf_atencao_basica: "Componente Básico (CBAF — Atenção Básica)",
  cesaf_estrategico: "Componente Estratégico (CESAF)",
  ceaf_especializado: "Componente Especializado (CEAF / PCDT)",
  hospitalar_sus: "Uso Hospitalar / Padronização em Serviços SUS",
  not_incorporated_sus: "Não incorporado ao SUS",
  commercial_only: "Disponível comercialmente (Particular)",
};

export const APPRAISAL_FRAMEWORKS = [
  "GRADE",
  "AGREE_II",
  "RoB_2",
  "ROBINS_I",
  "AMSTAR_2",
  "QUADAS_2",
  "OTHER",
] as const;
