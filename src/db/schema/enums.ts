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
