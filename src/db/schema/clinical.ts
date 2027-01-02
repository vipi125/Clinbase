import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  char,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  careSettingEnum,
  contentVisibilityEnum,
  diseaseSectionTypeEnum,
  dosagePopulationEnum,
  editorialStatusEnum,
  impactAlertStatusEnum,
  impactTargetEntityTypeEnum,
  interactionSeverityEnum,
  medicalDocumentCategoryEnum,
  medicalDocumentFieldTypeEnum,
  prescriptionTypeEnum,
  priceQuoteTypeEnum,
  searchEntityTypeEnum,
  susAccessComponentEnum,
  therapeuticLineCareSettingEnum,
  therapeuticLineCategoryEnum,
} from "./enums";
import { contentVersions } from "./governance";
import { profiles } from "./profiles";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

// ============================================================================
// Modulo 01 — Biblioteca Clinica
// ============================================================================

export const specialties = pgTable("specialties", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  description: text("description"),
  iconName: text("icon_name"),
  isPilot: boolean("is_pilot").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const diseases = pgTable(
  "diseases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    specialtyId: uuid("specialty_id")
      .notNull()
      .references(() => specialties.id, { onDelete: "restrict" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => diseases.id, {
      onDelete: "restrict",
    }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    icd10Codes: text("icd10_codes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    synonyms: text("synonyms")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    popularTerms: text("popular_terms")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    summary: text("summary").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    visibility: contentVisibilityEnum("visibility")
      .notNull()
      .default("authenticated_only"),
    editorialStatus: editorialStatusEnum("editorial_status")
      .notNull()
      .default("draft"),
    currentVersion: integer("current_version").notNull().default(0),
    publishedVersionId: uuid("published_version_id").references(
      () => contentVersions.id,
      { onDelete: "restrict" },
    ),
    hasUnpublishedChanges: boolean("has_unpublished_changes")
      .notNull()
      .default(false),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    lastReviewedBy: text("last_reviewed_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    lastEditedBy: text("last_edited_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    submittedForReviewBy: text("submitted_for_review_by").references(
      () => profiles.id,
      {
        onDelete: "restrict",
      },
    ),
    submittedForReviewAt: timestamp("submitted_for_review_at", {
      withTimezone: true,
    }),
    reviewDecision: text("review_decision"),
    reviewNotes: text("review_notes"),
    approvedBy: text("approved_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    pendingRestoredFromVersionId: uuid(
      "pending_restored_from_version_id",
    ).references(() => contentVersions.id, {
      onDelete: "restrict",
    }),
    isDemoPlaceholder: boolean("is_demo_placeholder").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "diseases_parent_not_self_chk",
      sql`${table.parentId} IS NULL OR ${table.parentId} <> ${table.id}`,
    ),
    index("diseases_specialty_id_idx").on(table.specialtyId),
    index("diseases_parent_id_idx").on(table.parentId),
  ],
);

export const diseaseSections = pgTable(
  "disease_sections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    diseaseId: uuid("disease_id")
      .notNull()
      .references(() => diseases.id, { onDelete: "cascade" }),
    sectionType: diseaseSectionTypeEnum("section_type").notNull(),
    title: text("title").notNull(),
    contentMd: text("content_md").notNull(),
    copyableText: text("copyable_text"),
    sortOrder: integer("sort_order").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("disease_sections_disease_order_idx").on(
      table.diseaseId,
      table.sortOrder,
    ),
  ],
);

// ============================================================================
// Modulo 08 — Documentos e Formularios Medicos (Zero PHI no Servidor)
// ============================================================================

export const medicalDocumentGuides = pgTable("medical_document_guides", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  category: medicalDocumentCategoryEnum("category").notNull(),
  subcategory: text("subcategory"),
  title: text("title").notNull(),
  summary: text("summary").notNull(),
  purposeMd: text("purpose_md").notNull(),
  whenToUseMd: text("when_to_use_md").notNull(),
  whoCanIssueMd: text("who_can_issue_md").notNull(),
  legalRequirementsMd: text("legal_requirements_md").notNull(),
  commonErrorsMd: text("common_errors_md"),
  didacticExamplesMd: text("didactic_examples_md"),
  mandatorySafetyNotice: text("mandatory_safety_notice"),
  isOfficialControlledForm: boolean("is_official_controlled_form")
    .notNull()
    .default(false),
  officialTemplateUrl: text("official_template_url"),
  officialTemplateVersion: text("official_template_version"),
  regulatoryEffectiveFrom: date("regulatory_effective_from"),
  regulatorySupersededAt: date("regulatory_superseded_at"),
  supportsClientSideFillMode: boolean("supports_client_side_fill_mode")
    .notNull()
    .default(true),
  visibility: contentVisibilityEnum("visibility")
    .notNull()
    .default("authenticated_only"),
  editorialStatus: editorialStatusEnum("editorial_status")
    .notNull()
    .default("draft"),
  currentVersion: integer("current_version").notNull().default(0),
  publishedVersionId: uuid("published_version_id").references(
    () => contentVersions.id,
    { onDelete: "restrict" },
  ),
  hasUnpublishedChanges: boolean("has_unpublished_changes")
    .notNull()
    .default(false),
  lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
  lastReviewedBy: text("last_reviewed_by").references(() => profiles.id, {
    onDelete: "restrict",
  }),
  isDemoPlaceholder: boolean("is_demo_placeholder").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const medicalDocumentFields = pgTable(
  "medical_document_fields",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    documentGuideId: uuid("document_guide_id")
      .notNull()
      .references(() => medicalDocumentGuides.id, { onDelete: "cascade" }),
    sectionGroup: text("section_group").notNull(),
    fieldKey: text("field_key").notNull(),
    label: text("label").notNull(),
    fieldType: medicalDocumentFieldTypeEnum("field_type").notNull(),
    isRequired: boolean("is_required").notNull().default(false),
    exclusivePhysicianResponsibility: boolean(
      "exclusive_physician_responsibility",
    )
      .notNull()
      .default(false),
    guidanceText: text("guidance_text").notNull(),
    commonPitfall: text("common_pitfall"),
    placeholderHint: text("placeholder_hint"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    unique("medical_document_fields_guide_key_uq").on(
      table.documentGuideId,
      table.fieldKey,
    ),
    index("medical_document_fields_guide_order_idx").on(
      table.documentGuideId,
      table.sortOrder,
    ),
  ],
);

// ============================================================================
// Modulo 02 — Farmacologia e Requisitos de Prescricao/Dispensacao
// ============================================================================

export const medications = pgTable("medications", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  genericName: text("generic_name").notNull(),
  dcbName: text("dcb_name"),
  dcbCode: text("dcb_code"),
  brandNames: text("brand_names")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  synonyms: text("synonyms")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  popularTerms: text("popular_terms")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  pharmacologicalClass: text("pharmacological_class").notNull(),
  mechanismOfAction: text("mechanism_of_action"),
  pharmacokinetics: text("pharmacokinetics"),
  indications: text("indications"),
  renalAdjustment: text("renal_adjustment"),
  hepaticAdjustment: text("hepatic_adjustment"),
  contraindications: text("contraindications"),
  adverseReactions: text("adverse_reactions"),
  pregnancyLactation: text("pregnancy_lactation"),
  specialPrecautions: text("special_precautions"),
  monitoring: text("monitoring"),
  activeIngredientId: uuid("active_ingredient_id"),
  monographWorkflowStage: text("monograph_workflow_stage")
    .notNull()
    .default("draft"),
  pediatricUse: text("pediatric_use"),
  geriatricUse: text("geriatric_use"),
  specialSituations: text("special_situations"),
  brazilianDivergenceSummary: text("brazilian_divergence_summary"),
  clinicalReferences: jsonb("clinical_references")
    .$type<
      readonly {
        readonly sourceId?: string | null;
        readonly citation: string;
        readonly location?: string | null;
        readonly url?: string | null;
        readonly scope?: "brazilian" | "international" | "regulatory";
      }[]
    >()
    .notNull()
    .default(sql`'[]'::jsonb`),
  primarySpecialtySlugs: text("primary_specialty_slugs")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  visibility: contentVisibilityEnum("visibility")
    .notNull()
    .default("authenticated_only"),
  editorialStatus: editorialStatusEnum("editorial_status")
    .notNull()
    .default("draft"),
  currentVersion: integer("current_version").notNull().default(0),
  publishedVersionId: uuid("published_version_id").references(
    () => contentVersions.id,
    { onDelete: "restrict" },
  ),
  hasUnpublishedChanges: boolean("has_unpublished_changes")
    .notNull()
    .default(false),
  lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
  lastReviewedBy: text("last_reviewed_by").references(() => profiles.id, {
    onDelete: "restrict",
  }),
  isDemoPlaceholder: boolean("is_demo_placeholder").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const medicationPresentations = pgTable(
  "medication_presentations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    medicationId: uuid("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "cascade" }),
    pharmaceuticalForm: text("pharmaceutical_form").notNull(),
    concentration: text("concentration").notNull(),
    route: text("route").notNull(),
    packageDescription: text("package_description"),
    unitCount: integer("unit_count"),
    brandOrGenericLabel: text("brand_or_generic_label"),
    anvisaRegistration: text("anvisa_registration"),
  },
  (table) => [
    index("medication_presentations_medication_id_idx").on(table.medicationId),
  ],
);

export const medicationDosages = pgTable(
  "medication_dosages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    medicationId: uuid("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "cascade" }),
    presentationId: uuid("presentation_id").references(
      () => medicationPresentations.id,
      { onDelete: "set null" },
    ),
    diseaseId: uuid("disease_id").references(() => diseases.id, {
      onDelete: "set null",
    }),
    population: dosagePopulationEnum("population").notNull(),
    indicationContext: text("indication_context").notNull(),
    route: text("route").notNull(),
    dosePerAdministration: text("dose_per_administration"),
    dailyDose: text("daily_dose"),
    weightBasedDose: text("weight_based_dose"),
    maxDose: text("max_dose"),
    doseUnit: text("dose_unit"),
    frequency: text("frequency").notNull(),
    duration: text("duration"),
    notes: text("notes"),
    activeIngredientId: uuid("active_ingredient_id"),
    sourceId: uuid("source_id"),
    sourceLocation: text("source_location"),
    clinicalReviewStatus: text("clinical_review_status")
      .notNull()
      .default("unreviewed"),
    dedupKey: text("dedup_key").unique(),
    schemeTitle: text("scheme_title"),
    therapeuticGoal: text("therapeutic_goal").notNull().default("treatment"),
    severityContext: text("severity_context"),
    careSetting: text("care_setting"),
    startingDose: text("starting_dose"),
    maintenanceDose: text("maintenance_dose"),
    targetDose: text("target_dose"),
    loadingDose: text("loading_dose"),
    doseInterval: text("dose_interval"),
    titrationSchedule: text("titration_schedule"),
    specialPopulationNotes: text("special_population_notes"),
    renalAdjustmentNote: text("renal_adjustment_note"),
    hepaticAdjustmentNote: text("hepatic_adjustment_note"),
    brazilianAlignmentNote: text("brazilian_alignment_note"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    index("medication_dosages_medication_id_idx").on(table.medicationId),
    index("medication_dosages_disease_id_idx").on(table.diseaseId),
  ],
);

export const medicationInteractions = pgTable(
  "medication_interactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    medicationAId: uuid("medication_a_id")
      .notNull()
      .references(() => medications.id, { onDelete: "cascade" }),
    medicationBId: uuid("medication_b_id").references(() => medications.id, {
      onDelete: "set null",
    }),
    interactingSubstanceName: text("interacting_substance_name").notNull(),
    severity: interactionSeverityEnum("severity").notNull(),
    clinicalEffect: text("clinical_effect").notNull(),
    management: text("management").notNull(),
    dedupKey: text("dedup_key").unique(),
    activeIngredientAId: uuid("active_ingredient_a_id"),
    activeIngredientBId: uuid("active_ingredient_b_id"),
    mechanism: text("mechanism"),
    evidenceLevel: text("evidence_level").notNull().default("confirmed"),
    populationContext: text("population_context"),
    sourceId: uuid("source_id"),
    sourceCitation: text("source_citation"),
    sourceLocation: text("source_location"),
    editorialStatus: text("editorial_status").notNull().default("draft"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("medication_interactions_med_a_idx").on(table.medicationAId),
    index("medication_interactions_med_b_idx").on(table.medicationBId),
  ],
);

export const medicationDispensingRules = pgTable(
  "medication_dispensing_rules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    medicationId: uuid("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "cascade" }),
    presentationId: uuid("presentation_id").references(
      () => medicationPresentations.id,
      { onDelete: "set null" },
    ),
    prescriptionType: prescriptionTypeEnum("prescription_type").notNull(),
    copiesCount: integer("copies_count").notNull(),
    copyRetentionRule: text("copy_retention_rule").notNull(),
    validityDays: integer("validity_days"),
    validityNotes: text("validity_notes"),
    maxQuantityRule: text("max_quantity_rule"),
    requiresSpecificNotification: boolean("requires_specific_notification")
      .notNull()
      .default(false),
    specificNotificationType: text("specific_notification_type"),
    prolongedTreatmentRules: text("prolonged_treatment_rules"),
    mandatoryPrescriberFields: text("mandatory_prescriber_fields")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    mandatoryPatientFields: text("mandatory_patient_fields")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    documentGuideId: uuid("document_guide_id").references(
      () => medicalDocumentGuides.id,
      { onDelete: "set null" },
    ),
    officialTemplateVersion: text("official_template_version"),
    regulatoryEffectiveFrom: date("regulatory_effective_from"),
    regulatorySupersededAt: date("regulatory_superseded_at"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("medication_dispensing_rules_medication_id_idx").on(
      table.medicationId,
    ),
  ],
);

// ============================================================================
// Modulo 04 — Protocolos e Diretrizes
// ============================================================================

export const therapeuticLines = pgTable(
  "therapeutic_lines",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    diseaseId: uuid("disease_id")
      .notNull()
      .references(() => diseases.id, { onDelete: "cascade" }),
    lineCategory: therapeuticLineCategoryEnum("line_category").notNull(),
    careSetting: therapeuticLineCareSettingEnum("care_setting")
      .notNull()
      .default("any"),
    title: text("title").notNull(),
    clinicalRationale: text("clinical_rationale").notNull(),
    contraindicationsNotes: text("contraindications_notes"),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    index("therapeutic_lines_disease_order_idx").on(
      table.diseaseId,
      table.sortOrder,
    ),
  ],
);

export const therapeuticLineMedications = pgTable(
  "therapeutic_line_medications",
  {
    therapeuticLineId: uuid("therapeutic_line_id")
      .notNull()
      .references(() => therapeuticLines.id, { onDelete: "cascade" }),
    medicationId: uuid("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "restrict" }),
    roleNote: text("role_note"),
  },
  (table) => [
    primaryKey({
      name: "therapeutic_line_medications_pk",
      columns: [table.therapeuticLineId, table.medicationId],
    }),
  ],
);

// ============================================================================
// Modulo 03 — Prescricao Medica
// ============================================================================

export const prescriptionTemplates = pgTable(
  "prescription_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    diseaseId: uuid("disease_id").references(() => diseases.id, {
      onDelete: "set null",
    }),
    therapeuticLineId: uuid("therapeutic_line_id").references(
      () => therapeuticLines.id,
      { onDelete: "set null" },
    ),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    careSetting: careSettingEnum("care_setting").notNull(),
    applicablePopulation: text("applicable_population").notNull(),
    clinicalNotes: text("clinical_notes"),
    generalOrientations: text("general_orientations"),
    visibility: contentVisibilityEnum("visibility")
      .notNull()
      .default("authenticated_only"),
    editorialStatus: editorialStatusEnum("editorial_status")
      .notNull()
      .default("draft"),
    currentVersion: integer("current_version").notNull().default(0),
    publishedVersionId: uuid("published_version_id").references(
      () => contentVersions.id,
      { onDelete: "restrict" },
    ),
    hasUnpublishedChanges: boolean("has_unpublished_changes")
      .notNull()
      .default(false),
    lastReviewedAt: timestamp("last_reviewed_at", { withTimezone: true }),
    lastReviewedBy: text("last_reviewed_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    lastEditedBy: text("last_edited_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    submittedForReviewBy: text("submitted_for_review_by").references(
      () => profiles.id,
      {
        onDelete: "restrict",
      },
    ),
    submittedForReviewAt: timestamp("submitted_for_review_at", {
      withTimezone: true,
    }),
    reviewDecision: text("review_decision"),
    reviewNotes: text("review_notes"),
    approvedBy: text("approved_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    pendingRestoredFromVersionId: uuid(
      "pending_restored_from_version_id",
    ).references(() => contentVersions.id, {
      onDelete: "restrict",
    }),
    isDemoPlaceholder: boolean("is_demo_placeholder").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("prescription_templates_disease_id_idx").on(table.diseaseId),
    index("prescription_templates_line_id_idx").on(table.therapeuticLineId),
  ],
);

export const prescriptionItems = pgTable(
  "prescription_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    prescriptionTemplateId: uuid("prescription_template_id")
      .notNull()
      .references(() => prescriptionTemplates.id, { onDelete: "cascade" }),
    medicationId: uuid("medication_id").references(() => medications.id, {
      onDelete: "restrict",
    }),
    presentationId: uuid("presentation_id").references(
      () => medicationPresentations.id,
      { onDelete: "set null" },
    ),
    displayName: text("display_name").notNull(),
    presentationText: text("presentation_text").notNull(),
    concentrationText: text("concentration_text"),
    dosePerAdministration: text("dose_per_administration"),
    dailyDose: text("daily_dose"),
    weightBasedDose: text("weight_based_dose"),
    maxDose: text("max_dose"),
    doseUnit: text("dose_unit"),
    route: text("route").notNull(),
    frequency: text("frequency").notNull(),
    duration: text("duration"),
    quantity: text("quantity"),
    instructions: text("instructions"),
    isOptional: boolean("is_optional").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [
    index("prescription_items_template_order_idx").on(
      table.prescriptionTemplateId,
      table.sortOrder,
    ),
    index("prescription_items_medication_id_idx").on(table.medicationId),
  ],
);

// ============================================================================
// Modulos 05 e 06 — SUS e Inteligencia Economica (Exibicao Apenas com Dados Reais)
// ============================================================================

export const medicationSusStatus = pgTable(
  "medication_sus_status",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    medicationId: uuid("medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "cascade" }),
    presentationId: uuid("presentation_id").references(
      () => medicationPresentations.id,
      { onDelete: "set null" },
    ),
    accessComponent: susAccessComponentEnum("access_component").notNull(),
    requiresPcdt: boolean("requires_pcdt").notNull().default(false),
    pcdtReferenceName: text("pcdt_reference_name"),
    renameEdition: text("rename_edition"),
    accessCriteria: text("access_criteria"),
    localVariationWarning: text("local_variation_warning"),
    verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull(),
    dedupKey: text("dedup_key").unique(),
    activeIngredientId: uuid("active_ingredient_id"),
    coveredIndication: text("covered_indication"),
    dispensingResponsibility: text("dispensing_responsibility"),
    requiredDocuments: text("required_documents")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    restrictionsNote: text("restrictions_note"),
    pcdtUrl: text("pcdt_url"),
    pcdtVersion: text("pcdt_version"),
    effectivePeriod: text("effective_period"),
    sourceCitation: text("source_citation"),
    sourceId: uuid("source_id"),
    verificationStatus: text("verification_status")
      .notNull()
      .default("verified"),
  },
  (table) => [
    index("medication_sus_status_medication_id_idx").on(table.medicationId),
  ],
);

export const medicationPriceQuotes = pgTable(
  "medication_price_quotes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    presentationId: uuid("presentation_id")
      .notNull()
      .references(() => medicationPresentations.id, { onDelete: "cascade" }),
    priceType: priceQuoteTypeEnum("price_type").notNull(),
    regionUf: char("region_uf", { length: 2 }),
    ibgeCityCode: varchar("ibge_city_code", { length: 7 }),
    icmsAliquota: numeric("icms_aliquota", { precision: 5, scale: 2 }),
    minPriceCents: integer("min_price_cents"),
    avgPriceCents: integer("avg_price_cents"),
    maxPriceCents: integer("max_price_cents"),
    dataSourceName: text("data_source_name").notNull(),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => [
    index("medication_price_quotes_presentation_region_idx").on(
      table.presentationId,
      table.regionUf,
    ),
  ],
);

// ============================================================================
// Modulo 07 (Complemento) — Alertas de Impacto Cruzado de Medicamentos
// ============================================================================

export const editorialImpactAlerts = pgTable(
  "editorial_impact_alerts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceMedicationId: uuid("source_medication_id")
      .notNull()
      .references(() => medications.id, { onDelete: "restrict" }),
    sourceMedicationVersionId: uuid("source_medication_version_id")
      .notNull()
      .references(() => contentVersions.id, { onDelete: "restrict" }),
    targetEntityType: impactTargetEntityTypeEnum("target_entity_type").notNull(),
    targetEntityId: uuid("target_entity_id").notNull(),
    targetPublishedVersionId: uuid("target_published_version_id").references(
      () => contentVersions.id,
      { onDelete: "restrict" },
    ),
    reason: text("reason").notNull(),
    status: impactAlertStatusEnum("status").notNull().default("open"),
    resolvedBy: text("resolved_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    index("editorial_impact_alerts_status_target_idx").on(
      table.status,
      table.targetEntityType,
      table.targetEntityId,
    ),
  ],
);

// ============================================================================
// Indice Unificado de Busca Medica (Hibrida)
// ============================================================================

export const searchDocuments = pgTable(
  "search_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: searchEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    slug: text("slug").notNull(),
    visibility: contentVisibilityEnum("visibility").notNull(),
    title: text("title").notNull(),
    subtitle: text("subtitle"),
    activeIngredientName: text("active_ingredient_name"),
    brandNames: text("brand_names")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    exactAliases: text("exact_aliases")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    popularTerms: text("popular_terms")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    bodyText: text("body_text").notNull(),
    searchVectorPt: tsvector("search_vector_pt"),
    searchVectorSimple: tsvector("search_vector_simple"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("search_documents_entity_uq").on(table.entityType, table.entityId),
  ],
);
