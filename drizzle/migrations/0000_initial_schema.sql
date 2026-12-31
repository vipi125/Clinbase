CREATE SCHEMA "auth";
--> statement-breakpoint
CREATE TYPE "public"."care_setting" AS ENUM('outpatient', 'inpatient', 'emergency', 'icu', 'pediatric', 'specialty');--> statement-breakpoint
CREATE TYPE "public"."content_source_entity_type" AS ENUM('disease', 'disease_section', 'medication', 'medication_dispensing_rule', 'prescription_template', 'therapeutic_line', 'medication_sus_status', 'medical_document_guide');--> statement-breakpoint
CREATE TYPE "public"."content_visibility" AS ENUM('public_selected', 'authenticated_only');--> statement-breakpoint
CREATE TYPE "public"."disease_section_type" AS ENUM('definition', 'pathophysiology', 'classification', 'clinical_presentation', 'diagnosis', 'complementary_exams', 'differential_diagnosis', 'risk_stratification', 'non_pharmacological_treatment', 'pharmacological_treatment', 'outpatient_management', 'inpatient_management', 'decompensation', 'refractory_cases', 'contraindications_precautions', 'admission_criteria', 'referral_criteria', 'flowchart', 'custom');--> statement-breakpoint
CREATE TYPE "public"."dosage_population" AS ENUM('adult', 'pediatric', 'neonatal', 'elderly', 'pregnant', 'special');--> statement-breakpoint
CREATE TYPE "public"."editorial_status" AS ENUM('draft', 'in_review', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."impact_alert_status" AS ENUM('open', 'reviewed', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."impact_target_entity_type" AS ENUM('disease', 'prescription_template');--> statement-breakpoint
CREATE TYPE "public"."interaction_severity" AS ENUM('contraindicated', 'major', 'moderate', 'minor');--> statement-breakpoint
CREATE TYPE "public"."medical_document_category" AS ENUM('prescriptions_recipes', 'certificates_declarations', 'medication_reports_lme_judicial', 'death_certificate');--> statement-breakpoint
CREATE TYPE "public"."medical_document_field_type" AS ENUM('text', 'textarea', 'date', 'select', 'checkbox', 'icd10_reference', 'info_only');--> statement-breakpoint
CREATE TYPE "public"."prescription_type" AS ENUM('simple', 'antimicrobial_two_copies', 'special_control_c1', 'notification_b', 'notification_b2', 'notification_a', 'special_retinoid_c2', 'thalidomide_c3', 'hospital_only', 'other_regulated');--> statement-breakpoint
CREATE TYPE "public"."price_quote_type" AS ENUM('cmed_pmc_ceiling', 'pharmacy_market_estimate');--> statement-breakpoint
CREATE TYPE "public"."professional_category" AS ENUM('student', 'intern', 'resident', 'physician');--> statement-breakpoint
CREATE TYPE "public"."search_entity_type" AS ENUM('disease', 'medication', 'prescription', 'protocol', 'medical_document');--> statement-breakpoint
CREATE TYPE "public"."source_type" AS ENUM('clinical_guideline', 'pcdt', 'rename', 'anvisa_bula', 'cmed', 'scientific_article', 'textbook', 'government_protocol');--> statement-breakpoint
CREATE TYPE "public"."sus_access_component" AS ENUM('cbaf_atencao_basica', 'cesaf_estrategico', 'ceaf_especializado', 'hospitalar_sus', 'not_incorporated_sus', 'commercial_only');--> statement-breakpoint
CREATE TYPE "public"."theme_preference" AS ENUM('system', 'light', 'dark');--> statement-breakpoint
CREATE TYPE "public"."therapeutic_line_care_setting" AS ENUM('outpatient', 'inpatient', 'emergency', 'icu', 'any');--> statement-breakpoint
CREATE TYPE "public"."therapeutic_line_category" AS ENUM('first_line', 'second_line', 'alternative', 'allergy_option', 'treatment_failure', 'refractory', 'special_situation');--> statement-breakpoint
CREATE TYPE "public"."user_content_entity_type" AS ENUM('disease', 'medication', 'prescription', 'medical_document');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('reader', 'editor', 'clinical_reviewer', 'admin');--> statement-breakpoint
CREATE TYPE "public"."versioned_entity_type" AS ENUM('disease', 'medication', 'prescription_template', 'medical_document_guide');--> statement-breakpoint
CREATE TABLE "auth"."auth_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"password_hash" text,
	"access_token" text,
	"refresh_token" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth"."auth_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "auth"."auth_users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "auth"."auth_verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disease_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"disease_id" uuid NOT NULL,
	"section_type" "disease_section_type" NOT NULL,
	"title" text NOT NULL,
	"content_md" text NOT NULL,
	"copyable_text" text,
	"sort_order" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "diseases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"specialty_id" uuid NOT NULL,
	"parent_id" uuid,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"icd10_codes" text[] DEFAULT '{}'::text[] NOT NULL,
	"synonyms" text[] DEFAULT '{}'::text[] NOT NULL,
	"popular_terms" text[] DEFAULT '{}'::text[] NOT NULL,
	"summary" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"visibility" "content_visibility" DEFAULT 'authenticated_only' NOT NULL,
	"editorial_status" "editorial_status" DEFAULT 'draft' NOT NULL,
	"current_version" integer DEFAULT 0 NOT NULL,
	"published_version_id" uuid,
	"has_unpublished_changes" boolean DEFAULT false NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"last_reviewed_by" text,
	"is_demo_placeholder" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "diseases_slug_unique" UNIQUE("slug"),
	CONSTRAINT "diseases_parent_not_self_chk" CHECK ("diseases"."parent_id" IS NULL OR "diseases"."parent_id" <> "diseases"."id")
);
--> statement-breakpoint
CREATE TABLE "editorial_impact_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_medication_id" uuid NOT NULL,
	"source_medication_version_id" uuid NOT NULL,
	"target_entity_type" "impact_target_entity_type" NOT NULL,
	"target_entity_id" uuid NOT NULL,
	"target_published_version_id" uuid,
	"reason" text NOT NULL,
	"status" "impact_alert_status" DEFAULT 'open' NOT NULL,
	"resolved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "medical_document_fields" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document_guide_id" uuid NOT NULL,
	"section_group" text NOT NULL,
	"field_key" text NOT NULL,
	"label" text NOT NULL,
	"field_type" "medical_document_field_type" NOT NULL,
	"is_required" boolean DEFAULT false NOT NULL,
	"exclusive_physician_responsibility" boolean DEFAULT false NOT NULL,
	"guidance_text" text NOT NULL,
	"common_pitfall" text,
	"placeholder_hint" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "medical_document_fields_guide_key_uq" UNIQUE("document_guide_id","field_key")
);
--> statement-breakpoint
CREATE TABLE "medical_document_guides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"category" "medical_document_category" NOT NULL,
	"subcategory" text,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"purpose_md" text NOT NULL,
	"when_to_use_md" text NOT NULL,
	"who_can_issue_md" text NOT NULL,
	"legal_requirements_md" text NOT NULL,
	"common_errors_md" text,
	"didactic_examples_md" text,
	"mandatory_safety_notice" text,
	"is_official_controlled_form" boolean DEFAULT false NOT NULL,
	"official_template_url" text,
	"official_template_version" text,
	"regulatory_effective_from" date,
	"regulatory_superseded_at" date,
	"supports_client_side_fill_mode" boolean DEFAULT true NOT NULL,
	"visibility" "content_visibility" DEFAULT 'authenticated_only' NOT NULL,
	"editorial_status" "editorial_status" DEFAULT 'draft' NOT NULL,
	"current_version" integer DEFAULT 0 NOT NULL,
	"published_version_id" uuid,
	"has_unpublished_changes" boolean DEFAULT false NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"last_reviewed_by" text,
	"is_demo_placeholder" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medical_document_guides_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "medication_dispensing_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medication_id" uuid NOT NULL,
	"presentation_id" uuid,
	"prescription_type" "prescription_type" NOT NULL,
	"copies_count" integer NOT NULL,
	"copy_retention_rule" text NOT NULL,
	"validity_days" integer,
	"validity_notes" text,
	"max_quantity_rule" text,
	"requires_specific_notification" boolean DEFAULT false NOT NULL,
	"specific_notification_type" text,
	"prolonged_treatment_rules" text,
	"mandatory_prescriber_fields" text[] DEFAULT '{}'::text[] NOT NULL,
	"mandatory_patient_fields" text[] DEFAULT '{}'::text[] NOT NULL,
	"document_guide_id" uuid,
	"official_template_version" text,
	"regulatory_effective_from" date,
	"regulatory_superseded_at" date,
	"verified_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medication_dosages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medication_id" uuid NOT NULL,
	"presentation_id" uuid,
	"disease_id" uuid,
	"population" "dosage_population" NOT NULL,
	"indication_context" text NOT NULL,
	"route" text NOT NULL,
	"dose_per_administration" text,
	"daily_dose" text,
	"weight_based_dose" text,
	"max_dose" text,
	"dose_unit" text,
	"frequency" text NOT NULL,
	"duration" text,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "medication_interactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medication_a_id" uuid NOT NULL,
	"medication_b_id" uuid,
	"interacting_substance_name" text NOT NULL,
	"severity" "interaction_severity" NOT NULL,
	"clinical_effect" text NOT NULL,
	"management" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medication_presentations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medication_id" uuid NOT NULL,
	"pharmaceutical_form" text NOT NULL,
	"concentration" text NOT NULL,
	"route" text NOT NULL,
	"package_description" text,
	"unit_count" integer,
	"brand_or_generic_label" text,
	"anvisa_registration" text
);
--> statement-breakpoint
CREATE TABLE "medication_price_quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"presentation_id" uuid NOT NULL,
	"price_type" "price_quote_type" NOT NULL,
	"region_uf" char(2),
	"ibge_city_code" varchar(7),
	"icms_aliquota" numeric(5, 2),
	"min_price_cents" integer,
	"avg_price_cents" integer,
	"max_price_cents" integer,
	"data_source_name" text NOT NULL,
	"collected_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "medication_sus_status" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"medication_id" uuid NOT NULL,
	"presentation_id" uuid,
	"access_component" "sus_access_component" NOT NULL,
	"requires_pcdt" boolean DEFAULT false NOT NULL,
	"pcdt_reference_name" text,
	"rename_edition" text,
	"access_criteria" text,
	"local_variation_warning" text,
	"verified_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "medications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"generic_name" text NOT NULL,
	"dcb_name" text,
	"dcb_code" text,
	"brand_names" text[] DEFAULT '{}'::text[] NOT NULL,
	"synonyms" text[] DEFAULT '{}'::text[] NOT NULL,
	"popular_terms" text[] DEFAULT '{}'::text[] NOT NULL,
	"pharmacological_class" text NOT NULL,
	"mechanism_of_action" text,
	"pharmacokinetics" text,
	"indications" text,
	"renal_adjustment" text,
	"hepatic_adjustment" text,
	"contraindications" text,
	"adverse_reactions" text,
	"pregnancy_lactation" text,
	"special_precautions" text,
	"monitoring" text,
	"visibility" "content_visibility" DEFAULT 'authenticated_only' NOT NULL,
	"editorial_status" "editorial_status" DEFAULT 'draft' NOT NULL,
	"current_version" integer DEFAULT 0 NOT NULL,
	"published_version_id" uuid,
	"has_unpublished_changes" boolean DEFAULT false NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"last_reviewed_by" text,
	"is_demo_placeholder" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medications_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "prescription_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"prescription_template_id" uuid NOT NULL,
	"medication_id" uuid,
	"presentation_id" uuid,
	"display_name" text NOT NULL,
	"presentation_text" text NOT NULL,
	"concentration_text" text,
	"dose_per_administration" text,
	"daily_dose" text,
	"weight_based_dose" text,
	"max_dose" text,
	"dose_unit" text,
	"route" text NOT NULL,
	"frequency" text NOT NULL,
	"duration" text,
	"quantity" text,
	"instructions" text,
	"is_optional" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prescription_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"disease_id" uuid,
	"therapeutic_line_id" uuid,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"care_setting" "care_setting" NOT NULL,
	"applicable_population" text NOT NULL,
	"clinical_notes" text,
	"general_orientations" text,
	"visibility" "content_visibility" DEFAULT 'authenticated_only' NOT NULL,
	"editorial_status" "editorial_status" DEFAULT 'draft' NOT NULL,
	"current_version" integer DEFAULT 0 NOT NULL,
	"published_version_id" uuid,
	"has_unpublished_changes" boolean DEFAULT false NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"last_reviewed_by" text,
	"is_demo_placeholder" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prescription_templates_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "search_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" "search_entity_type" NOT NULL,
	"entity_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"visibility" "content_visibility" NOT NULL,
	"title" text NOT NULL,
	"subtitle" text,
	"active_ingredient_name" text,
	"brand_names" text[] DEFAULT '{}'::text[] NOT NULL,
	"exact_aliases" text[] DEFAULT '{}'::text[] NOT NULL,
	"popular_terms" text[] DEFAULT '{}'::text[] NOT NULL,
	"body_text" text NOT NULL,
	"search_vector_pt" "tsvector",
	"search_vector_simple" "tsvector",
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_documents_entity_uq" UNIQUE("entity_type","entity_id")
);
--> statement-breakpoint
CREATE TABLE "specialties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"icon_name" text,
	"is_pilot" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "specialties_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "therapeutic_line_medications" (
	"therapeutic_line_id" uuid NOT NULL,
	"medication_id" uuid NOT NULL,
	"role_note" text,
	CONSTRAINT "therapeutic_line_medications_pk" PRIMARY KEY("therapeutic_line_id","medication_id")
);
--> statement-breakpoint
CREATE TABLE "therapeutic_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"disease_id" uuid NOT NULL,
	"line_category" "therapeutic_line_category" NOT NULL,
	"care_setting" "therapeutic_line_care_setting" DEFAULT 'any' NOT NULL,
	"title" text NOT NULL,
	"clinical_rationale" text NOT NULL,
	"contraindications_notes" text,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" "content_source_entity_type" NOT NULL,
	"entity_id" uuid NOT NULL,
	"source_id" uuid NOT NULL,
	"citation_detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_sources_entity_source_citation_uq" UNIQUE NULLS NOT DISTINCT("entity_type","entity_id","source_id","citation_detail")
);
--> statement-breakpoint
CREATE TABLE "content_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_type" "versioned_entity_type" NOT NULL,
	"entity_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"snapshot_schema_version" integer DEFAULT 1 NOT NULL,
	"published_snapshot" jsonb NOT NULL,
	"change_summary" text NOT NULL,
	"restored_from_version_id" uuid,
	"authored_by" text NOT NULL,
	"reviewed_by" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_versions_entity_version_uq" UNIQUE("entity_type","entity_id","version_number")
);
--> statement-breakpoint
CREATE TABLE "sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"institution" text NOT NULL,
	"title" text NOT NULL,
	"source_type" "source_type" NOT NULL,
	"publication_year" integer NOT NULL,
	"version_label" text,
	"url" text,
	"license_or_copyright_note" text,
	"accessed_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_favorites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"entity_type" "user_content_entity_type" NOT NULL,
	"entity_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_favorites_user_entity_uq" UNIQUE("user_id","entity_type","entity_id")
);
--> statement-breakpoint
CREATE TABLE "user_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"entity_type" "user_content_entity_type" NOT NULL,
	"entity_id" uuid NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" text PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"role" "user_role" DEFAULT 'reader' NOT NULL,
	"professional_category" "professional_category",
	"specialty_interest" text,
	"state_uf" char(2),
	"city_name" text,
	"ibge_city_code" varchar(7),
	"theme_preference" "theme_preference" DEFAULT 'system' NOT NULL,
	"accepted_terms_at" timestamp with time zone,
	"anonymized_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auth"."auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth"."auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "auth"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disease_sections" ADD CONSTRAINT "disease_sections_disease_id_diseases_id_fk" FOREIGN KEY ("disease_id") REFERENCES "public"."diseases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diseases" ADD CONSTRAINT "diseases_specialty_id_specialties_id_fk" FOREIGN KEY ("specialty_id") REFERENCES "public"."specialties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diseases" ADD CONSTRAINT "diseases_parent_id_diseases_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."diseases"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diseases" ADD CONSTRAINT "diseases_published_version_id_content_versions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "diseases" ADD CONSTRAINT "diseases_last_reviewed_by_profiles_id_fk" FOREIGN KEY ("last_reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_impact_alerts" ADD CONSTRAINT "editorial_impact_alerts_source_medication_id_medications_id_fk" FOREIGN KEY ("source_medication_id") REFERENCES "public"."medications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_impact_alerts" ADD CONSTRAINT "editorial_impact_alerts_source_medication_version_id_content_versions_id_fk" FOREIGN KEY ("source_medication_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_impact_alerts" ADD CONSTRAINT "editorial_impact_alerts_target_published_version_id_content_versions_id_fk" FOREIGN KEY ("target_published_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editorial_impact_alerts" ADD CONSTRAINT "editorial_impact_alerts_resolved_by_profiles_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_document_fields" ADD CONSTRAINT "medical_document_fields_document_guide_id_medical_document_guides_id_fk" FOREIGN KEY ("document_guide_id") REFERENCES "public"."medical_document_guides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_document_guides" ADD CONSTRAINT "medical_document_guides_published_version_id_content_versions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_document_guides" ADD CONSTRAINT "medical_document_guides_last_reviewed_by_profiles_id_fk" FOREIGN KEY ("last_reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_dispensing_rules" ADD CONSTRAINT "medication_dispensing_rules_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_dispensing_rules" ADD CONSTRAINT "medication_dispensing_rules_presentation_id_medication_presentations_id_fk" FOREIGN KEY ("presentation_id") REFERENCES "public"."medication_presentations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_dispensing_rules" ADD CONSTRAINT "medication_dispensing_rules_document_guide_id_medical_document_guides_id_fk" FOREIGN KEY ("document_guide_id") REFERENCES "public"."medical_document_guides"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_dosages" ADD CONSTRAINT "medication_dosages_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_dosages" ADD CONSTRAINT "medication_dosages_presentation_id_medication_presentations_id_fk" FOREIGN KEY ("presentation_id") REFERENCES "public"."medication_presentations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_dosages" ADD CONSTRAINT "medication_dosages_disease_id_diseases_id_fk" FOREIGN KEY ("disease_id") REFERENCES "public"."diseases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_interactions" ADD CONSTRAINT "medication_interactions_medication_a_id_medications_id_fk" FOREIGN KEY ("medication_a_id") REFERENCES "public"."medications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_interactions" ADD CONSTRAINT "medication_interactions_medication_b_id_medications_id_fk" FOREIGN KEY ("medication_b_id") REFERENCES "public"."medications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_presentations" ADD CONSTRAINT "medication_presentations_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_price_quotes" ADD CONSTRAINT "medication_price_quotes_presentation_id_medication_presentations_id_fk" FOREIGN KEY ("presentation_id") REFERENCES "public"."medication_presentations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_sus_status" ADD CONSTRAINT "medication_sus_status_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_sus_status" ADD CONSTRAINT "medication_sus_status_presentation_id_medication_presentations_id_fk" FOREIGN KEY ("presentation_id") REFERENCES "public"."medication_presentations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medications" ADD CONSTRAINT "medications_published_version_id_content_versions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medications" ADD CONSTRAINT "medications_last_reviewed_by_profiles_id_fk" FOREIGN KEY ("last_reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_prescription_template_id_prescription_templates_id_fk" FOREIGN KEY ("prescription_template_id") REFERENCES "public"."prescription_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_presentation_id_medication_presentations_id_fk" FOREIGN KEY ("presentation_id") REFERENCES "public"."medication_presentations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_templates" ADD CONSTRAINT "prescription_templates_disease_id_diseases_id_fk" FOREIGN KEY ("disease_id") REFERENCES "public"."diseases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_templates" ADD CONSTRAINT "prescription_templates_therapeutic_line_id_therapeutic_lines_id_fk" FOREIGN KEY ("therapeutic_line_id") REFERENCES "public"."therapeutic_lines"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_templates" ADD CONSTRAINT "prescription_templates_published_version_id_content_versions_id_fk" FOREIGN KEY ("published_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescription_templates" ADD CONSTRAINT "prescription_templates_last_reviewed_by_profiles_id_fk" FOREIGN KEY ("last_reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "therapeutic_line_medications" ADD CONSTRAINT "therapeutic_line_medications_therapeutic_line_id_therapeutic_lines_id_fk" FOREIGN KEY ("therapeutic_line_id") REFERENCES "public"."therapeutic_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "therapeutic_line_medications" ADD CONSTRAINT "therapeutic_line_medications_medication_id_medications_id_fk" FOREIGN KEY ("medication_id") REFERENCES "public"."medications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "therapeutic_lines" ADD CONSTRAINT "therapeutic_lines_disease_id_diseases_id_fk" FOREIGN KEY ("disease_id") REFERENCES "public"."diseases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_profiles_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_sources" ADD CONSTRAINT "content_sources_source_id_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."sources"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_restored_from_version_id_content_versions_id_fk" FOREIGN KEY ("restored_from_version_id") REFERENCES "public"."content_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_authored_by_profiles_id_fk" FOREIGN KEY ("authored_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_versions" ADD CONSTRAINT "content_versions_reviewed_by_profiles_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_favorites" ADD CONSTRAINT "user_favorites_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_history" ADD CONSTRAINT "user_history_user_id_profiles_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_auth_users_id_fk" FOREIGN KEY ("id") REFERENCES "auth"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_accounts_user_id_idx" ON "auth"."auth_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth"."auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_verifications_identifier_idx" ON "auth"."auth_verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "disease_sections_disease_order_idx" ON "disease_sections" USING btree ("disease_id","sort_order");--> statement-breakpoint
CREATE INDEX "diseases_specialty_id_idx" ON "diseases" USING btree ("specialty_id");--> statement-breakpoint
CREATE INDEX "diseases_parent_id_idx" ON "diseases" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "editorial_impact_alerts_status_target_idx" ON "editorial_impact_alerts" USING btree ("status","target_entity_type","target_entity_id");--> statement-breakpoint
CREATE INDEX "medical_document_fields_guide_order_idx" ON "medical_document_fields" USING btree ("document_guide_id","sort_order");--> statement-breakpoint
CREATE INDEX "medication_dispensing_rules_medication_id_idx" ON "medication_dispensing_rules" USING btree ("medication_id");--> statement-breakpoint
CREATE INDEX "medication_dosages_medication_id_idx" ON "medication_dosages" USING btree ("medication_id");--> statement-breakpoint
CREATE INDEX "medication_dosages_disease_id_idx" ON "medication_dosages" USING btree ("disease_id");--> statement-breakpoint
CREATE INDEX "medication_interactions_med_a_idx" ON "medication_interactions" USING btree ("medication_a_id");--> statement-breakpoint
CREATE INDEX "medication_interactions_med_b_idx" ON "medication_interactions" USING btree ("medication_b_id");--> statement-breakpoint
CREATE INDEX "medication_presentations_medication_id_idx" ON "medication_presentations" USING btree ("medication_id");--> statement-breakpoint
CREATE INDEX "medication_price_quotes_presentation_region_idx" ON "medication_price_quotes" USING btree ("presentation_id","region_uf");--> statement-breakpoint
CREATE INDEX "medication_sus_status_medication_id_idx" ON "medication_sus_status" USING btree ("medication_id");--> statement-breakpoint
CREATE INDEX "prescription_items_template_order_idx" ON "prescription_items" USING btree ("prescription_template_id","sort_order");--> statement-breakpoint
CREATE INDEX "prescription_items_medication_id_idx" ON "prescription_items" USING btree ("medication_id");--> statement-breakpoint
CREATE INDEX "prescription_templates_disease_id_idx" ON "prescription_templates" USING btree ("disease_id");--> statement-breakpoint
CREATE INDEX "prescription_templates_line_id_idx" ON "prescription_templates" USING btree ("therapeutic_line_id");--> statement-breakpoint
CREATE INDEX "therapeutic_lines_disease_order_idx" ON "therapeutic_lines" USING btree ("disease_id","sort_order");--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "content_sources_entity_idx" ON "content_sources" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "content_versions_entity_idx" ON "content_versions" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "user_favorites_user_id_idx" ON "user_favorites" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_history_user_viewed_idx" ON "user_history" USING btree ("user_id","viewed_at");