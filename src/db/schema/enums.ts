import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "reader",
  "editor",
  "clinical_reviewer",
  "admin",
]);

export const professionalCategoryEnum = pgEnum("professional_category", [
  "student",
  "intern",
  "resident",
  "physician",
  "specialist_physician",
  "other_health_professional",
  "other",
]);

export const themePreferenceEnum = pgEnum("theme_preference", [
  "system",
  "light",
  "dark",
]);

export const contentVisibilityEnum = pgEnum("content_visibility", [
  "public_selected",
  "authenticated_only",
]);

export const editorialStatusEnum = pgEnum("editorial_status", [
  "draft",
  "in_review",
  "published",
  "archived",
]);

export const diseaseSectionTypeEnum = pgEnum("disease_section_type", [
  "definition",
  "pathophysiology",
  "classification",
  "clinical_presentation",
  "diagnosis",
  "complementary_exams",
  "differential_diagnosis",
  "risk_stratification",
  "non_pharmacological_treatment",
  "pharmacological_treatment",
  "outpatient_management",
  "inpatient_management",
  "decompensation",
  "refractory_cases",
  "contraindications_precautions",
  "admission_criteria",
  "referral_criteria",
  "flowchart",
  "custom",
]);

export const dosagePopulationEnum = pgEnum("dosage_population", [
  "adult",
  "pediatric",
  "neonatal",
  "elderly",
  "pregnant",
  "special",
]);

export const interactionSeverityEnum = pgEnum("interaction_severity", [
  "contraindicated",
  "major",
  "moderate",
  "minor",
]);

export const prescriptionTypeEnum = pgEnum("prescription_type", [
  "simple",
  "antimicrobial_two_copies",
  "special_control_c1",
  "notification_b",
  "notification_b2",
  "notification_a",
  "special_retinoid_c2",
  "thalidomide_c3",
  "hospital_only",
  "other_regulated",
]);

export const careSettingEnum = pgEnum("care_setting", [
  "outpatient",
  "inpatient",
  "emergency",
  "icu",
  "pediatric",
  "specialty",
]);

export const therapeuticLineCategoryEnum = pgEnum("therapeutic_line_category", [
  "first_line",
  "second_line",
  "alternative",
  "allergy_option",
  "treatment_failure",
  "refractory",
  "special_situation",
]);

export const therapeuticLineCareSettingEnum = pgEnum(
  "therapeutic_line_care_setting",
  ["outpatient", "inpatient", "emergency", "icu", "any"],
);

export const susAccessComponentEnum = pgEnum("sus_access_component", [
  "cbaf_atencao_basica",
  "cesaf_estrategico",
  "ceaf_especializado",
  "hospitalar_sus",
  "not_incorporated_sus",
  "commercial_only",
]);

export const priceQuoteTypeEnum = pgEnum("price_quote_type", [
  "cmed_pmc_ceiling",
  "pharmacy_market_estimate",
]);

export const sourceTypeEnum = pgEnum("source_type", [
  "clinical_guideline",
  "pcdt",
  "rename",
  "anvisa_bula",
  "cmed",
  "scientific_article",
  "textbook",
  "government_protocol",
]);

export const contentSourceEntityTypeEnum = pgEnum("content_source_entity_type", [
  "disease",
  "disease_section",
  "medication",
  "medication_dispensing_rule",
  "prescription_template",
  "therapeutic_line",
  "medication_sus_status",
  "medical_document_guide",
]);

export const versionedEntityTypeEnum = pgEnum("versioned_entity_type", [
  "disease",
  "medication",
  "prescription_template",
  "medical_document_guide",
]);

export const impactTargetEntityTypeEnum = pgEnum("impact_target_entity_type", [
  "disease",
  "prescription_template",
]);

export const impactAlertStatusEnum = pgEnum("impact_alert_status", [
  "open",
  "reviewed",
  "dismissed",
]);

export const userContentEntityTypeEnum = pgEnum("user_content_entity_type", [
  "disease",
  "medication",
  "prescription",
  "medical_document",
]);

export const medicalDocumentCategoryEnum = pgEnum("medical_document_category", [
  "prescriptions_recipes",
  "certificates_declarations",
  "medication_reports_lme_judicial",
  "death_certificate",
]);

export const medicalDocumentFieldTypeEnum = pgEnum(
  "medical_document_field_type",
  [
    "text",
    "textarea",
    "date",
    "select",
    "checkbox",
    "icd10_reference",
    "info_only",
  ],
);

export const searchEntityTypeEnum = pgEnum("search_entity_type", [
  "disease",
  "medication",
  "prescription",
  "protocol",
  "medical_document",
]);

export const sourceOrganizationKindEnum = pgEnum("source_organization_kind", [
  "medical_society",
  "journal",
  "government_agency",
  "regulatory_agency",
  "database_index",
  "research_institute",
  "sus_network",
]);

export const sourceScopeEnum = pgEnum("source_scope", [
  "national_br",
  "international",
  "global",
]);

export const evidenceCategoryEnum = pgEnum("evidence_category", [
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
]);

export const sourceVerificationStatusEnum = pgEnum(
  "source_verification_status",
  [
    "verified",
    "pending_verification",
    "verification_failed",
    "incomplete_metadata",
    "corrected",
    "retracted",
    "superseded",
    "in_review",
  ],
);

export const brazilianAlignmentStatusEnum = pgEnum(
  "brazilian_alignment_status",
  [
    "aligned",
    "divergent",
    "no_national_equivalent",
    "under_national_evaluation",
    "outdated_national_document",
    "regulatory_pending_verification",
    "sus_incorporation_unidentified",
    "not_incorporated_sus",
  ],
);

export const algorithmOriginTypeEnum = pgEnum("algorithm_origin_type", [
  "authorized_original",
  "external_link",
  "clinbase_editorial_adaptation",
  "didactic_flowchart",
]);

export const monitoringImpactLevelEnum = pgEnum("monitoring_impact_level", [
  "informative",
  "low",
  "moderate",
  "high",
  "critical",
]);

export const monitoringEventStatusEnum = pgEnum("monitoring_event_status", [
  "detected",
  "verified",
  "impact_assessed",
  "alert_opened",
  "under_review",
  "action_required",
  "no_content_change",
  "resolved",
  "dismissed",
]);

export const locationPrecisionEnum = pgEnum("location_precision", [
  "exact",
  "partial",
  "unverified",
]);
