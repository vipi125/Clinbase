import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { diseases, diseaseSections, medications, specialties } from "./clinical";
import {
  algorithmOriginTypeEnum,
  brazilianAlignmentStatusEnum,
  locationPrecisionEnum,
  monitoringEventStatusEnum,
  monitoringImpactLevelEnum,
  sourceOrganizationKindEnum,
  sourceScopeEnum,
  sourceVerificationStatusEnum,
  susAccessComponentEnum,
} from "./enums";
import { sources } from "./governance";
import { profiles } from "./profiles";

export const sourceOrganizations = pgTable(
  "source_organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    acronym: text("acronym"),
    name: text("name").notNull(),
    kind: sourceOrganizationKindEnum("kind").notNull(),
    scope: sourceScopeEnum("scope").notNull(),
    countryCode: char("country_code", { length: 2 }),
    officialUrl: text("official_url"),
    guidelinesUrl: text("guidelines_url"),
    issn: text("issn"),
    description: text("description"),
    verificationStatus: sourceVerificationStatusEnum("verification_status")
      .notNull()
      .default("pending_verification"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    httpStatusCode: integer("http_status_code"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("source_organizations_kind_scope_idx").on(table.kind, table.scope),
  ],
);

export const sourceOrganizationSpecialties = pgTable(
  "source_organization_specialties",
  {
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => sourceOrganizations.id, { onDelete: "cascade" }),
    specialtyId: uuid("specialty_id")
      .notNull()
      .references(() => specialties.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.specialtyId],
      name: "source_organization_specialties_pk",
    }),
    index("source_org_specialties_specialty_idx").on(table.specialtyId),
  ],
);

export const clinicalClaims = pgTable(
  "clinical_claims",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    diseaseId: uuid("disease_id")
      .notNull()
      .references(() => diseases.id, { onDelete: "cascade" }),
    sectionId: uuid("section_id").references(() => diseaseSections.id, {
      onDelete: "set null",
    }),
    statementText: text("statement_text").notNull(),
    recommendationSummary: text("recommendation_summary"),
    originalScaleLabel: text("original_scale_label"),
    evidenceQualityLabel: text("evidence_quality_label"),
    strengthLabel: text("strength_label"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: text("created_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("clinical_claims_disease_order_idx").on(
      table.diseaseId,
      table.sortOrder,
    ),
  ],
);

export const claimSourceLinks = pgTable(
  "claim_source_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    claimId: uuid("claim_id")
      .notNull()
      .references(() => clinicalClaims.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "restrict" }),
    precision: locationPrecisionEnum("precision").notNull().default("partial"),
    documentPage: text("document_page"),
    viewerPage: text("viewer_page"),
    sectionLabel: text("section_label"),
    subsectionLabel: text("subsection_label"),
    paragraphLabel: text("paragraph_label"),
    recommendationNumber: text("recommendation_number"),
    tableLabel: text("table_label"),
    figureLabel: text("figure_label"),
    supplementLabel: text("supplement_label"),
    lineReference: text("line_reference"),
    deepLinkUrl: text("deep_link_url"),
    locatorInstructions: text("locator_instructions"),
    excerptNote: text("excerpt_note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("claim_source_links_claim_idx").on(table.claimId),
    index("claim_source_links_source_idx").on(table.sourceId),
  ],
);

export const brazilianApplicabilityAssessments = pgTable(
  "brazilian_applicability_assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    diseaseId: uuid("disease_id").references(() => diseases.id, {
      onDelete: "cascade",
    }),
    claimId: uuid("claim_id").references(() => clinicalClaims.id, {
      onDelete: "cascade",
    }),
    alignmentStatus: brazilianAlignmentStatusEnum("alignment_status").notNull(),
    internationalEvidenceNote: text("international_evidence_note"),
    internationalRecommendationNote: text("international_recommendation_note"),
    brazilianSocietyNote: text("brazilian_society_note"),
    msProtocolNote: text("ms_protocol_note"),
    anvisaRegulatoryStatus: text("anvisa_regulatory_status"),
    susIncorporationStatus: text("sus_incorporation_status"),
    susAvailabilityNote: text("sus_availability_note"),
    divergenceSummary: text("divergence_summary"),
    nationalSourceId: uuid("national_source_id").references(() => sources.id, {
      onDelete: "set null",
    }),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    verifiedBy: text("verified_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("br_applicability_disease_idx").on(table.diseaseId),
    index("br_applicability_claim_idx").on(table.claimId),
  ],
);

export const renameEntries = pgTable(
  "rename_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    medicationId: uuid("medication_id").references(() => medications.id, {
      onDelete: "set null",
    }),
    activeIngredient: text("active_ingredient").notNull(),
    presentation: text("presentation").notNull(),
    concentration: text("concentration"),
    pharmaceuticalForm: text("pharmaceutical_form").notNull(),
    financingComponent: susAccessComponentEnum("financing_component").notNull(),
    classificationCode: text("classification_code"),
    plannedIndication: text("planned_indication"),
    dispensingRestrictions: text("dispensing_restrictions"),
    pcdtReference: text("pcdt_reference"),
    referenceSourceId: uuid("reference_source_id").references(() => sources.id, {
      onDelete: "set null",
    }),
    renameVersion: text("rename_version").notNull(),
    effectiveDate: date("effective_date"),
    verificationStatus: sourceVerificationStatusEnum("verification_status")
      .notNull()
      .default("pending_verification"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    activeIngredientId: uuid("active_ingredient_id"),
    matchConfidence: text("match_confidence")
      .notNull()
      .default("strong_documentary_match"),
    ingestionRunId: uuid("ingestion_run_id"),
    dedupKey: text("dedup_key").unique(),
    sourceProvenance: jsonb("source_provenance")
      .$type<Record<string, unknown> | null>()
      .default(null),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("rename_entries_active_ingredient_idx").on(table.activeIngredient),
    index("rename_entries_component_idx").on(table.financingComponent),
  ],
);

export const guidelineAlgorithms = pgTable(
  "guideline_algorithms",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    diseaseId: uuid("disease_id").references(() => diseases.id, {
      onDelete: "cascade",
    }),
    specialtyId: uuid("specialty_id")
      .notNull()
      .references(() => specialties.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description"),
    originType: algorithmOriginTypeEnum("origin_type").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "restrict" }),
    sourceLocationNote: text("source_location_note"),
    versionLabel: text("version_label"),
    publishedDate: date("published_date"),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    licenseNote: text("license_note"),
    allowDownloadPrint: boolean("allow_download_print")
      .notNull()
      .default(false),
    externalUrl: text("external_url"),
    diagramDefinition: text("diagram_definition"),
    isClinicallyReviewed: boolean("is_clinically_reviewed")
      .notNull()
      .default(false),
    reviewedBy: text("reviewed_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("guideline_algorithms_disease_idx").on(table.diseaseId),
    index("guideline_algorithms_specialty_idx").on(table.specialtyId),
  ],
);

export const sourceVerificationLogs = pgTable(
  "source_verification_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceId: uuid("source_id").references(() => sources.id, {
      onDelete: "cascade",
    }),
    organizationId: uuid("organization_id").references(
      () => sourceOrganizations.id,
      { onDelete: "cascade" },
    ),
    previousStatus: sourceVerificationStatusEnum("previous_status"),
    newStatus: sourceVerificationStatusEnum("new_status").notNull(),
    httpStatusCode: integer("http_status_code"),
    verificationMethod: text("verification_method").notNull(),
    notes: text("notes"),
    verifiedBy: text("verified_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    verifiedAt: timestamp("verified_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("source_verification_logs_source_idx").on(
      table.sourceId,
      table.verifiedAt,
    ),
    index("source_verification_logs_org_idx").on(
      table.organizationId,
      table.verifiedAt,
    ),
  ],
);

export interface MonitoringProviderDiagnostic {
  readonly provider: string;
  readonly status: "ok" | "error" | "rate_limited" | "timeout" | "skipped";
  readonly fetched: number;
  readonly durationMs: number;
  readonly error?: string | null;
}

export interface MonitoringDecisionRecord {
  readonly at: string;
  readonly actorId: string;
  readonly actorRole: string;
  readonly action: string;
  readonly previousStatus: string;
  readonly nextStatus: string;
  readonly previousImpactLevel?: string | null;
  readonly nextImpactLevel?: string | null;
  readonly note: string | null;
}

export interface MonitoringMatchedChapter {
  readonly diseaseId: string;
  readonly slug: string;
  readonly name: string;
  readonly specialtyId: string;
  readonly specialtyName: string;
  readonly editorialStatus: string;
  readonly hasPublishedSnapshot: boolean;
  readonly matchScore: number;
  readonly reasons: readonly string[];
}

export interface MonitoringMatchedClaim {
  readonly claimId: string;
  readonly diseaseId: string;
  readonly diseaseName: string;
  readonly statementExcerpt: string;
  readonly matchScore: number;
  readonly reasons: readonly string[];
  readonly brazilianAlignmentStatus: string | null;
}

export interface MonitoringVersionComparison {
  readonly availability:
    | "full_text_available"
    | "partial_document"
    | "metadata_only"
    | "inaccessible";
  readonly previousSourceId: string | null;
  readonly previousSourceTitle: string | null;
  readonly previousVersionLabel: string | null;
  readonly previousPublicationYear: number | null;
  readonly newVersionLabel: string | null;
  readonly newPublicationYear: number | null;
  readonly metadataDiffs: readonly {
    readonly field: string;
    readonly previous: string | null;
    readonly current: string | null;
  }[];
  readonly limitationNote: string;
  readonly automatedInterpretation: string;
}

export interface MonitoringBrazilianContext {
  readonly scope: "international" | "national_br" | "global" | "unknown";
  readonly internationalEvidenceNote: string | null;
  readonly internationalGuidelineNote: string | null;
  readonly brazilianGuidelineNotes: readonly string[];
  readonly pcdtNotes: readonly string[];
  readonly conitecNotes: readonly string[];
  readonly anvisaNotes: readonly string[];
  readonly susIncorporationNotes: readonly string[];
  readonly susAvailabilityNotes: readonly string[];
  readonly statusClassification:
    | "international_updated_national_active"
    | "national_divergence_identified"
    | "national_evaluation_pending"
    | "regulatory_pending"
    | "national_document_updated"
    | "unassessed";
  readonly separationDisclaimer: string;
}

export interface MonitoringMatchDetails {
  readonly extractedFromSource?: {
    readonly title: string;
    readonly authors: string | null;
    readonly journalOrInstitution: string | null;
    readonly doi: string | null;
    readonly pmid: string | null;
    readonly pmcid: string | null;
    readonly nctId: string | null;
    readonly url: string | null;
    readonly publishedDate: string | null;
    readonly updatedDate: string | null;
    readonly versionLabel: string | null;
    readonly provider: string;
  };
  readonly matchedOrganization?: {
    readonly organizationId: string;
    readonly name: string;
    readonly acronym: string | null;
    readonly scope: string;
    readonly reason: string;
  } | null;
  readonly matchedSpecialties?: readonly {
    readonly specialtyId: string;
    readonly name: string;
    readonly reason: string;
  }[];
  readonly matchedPreviousSource?: {
    readonly sourceId: string;
    readonly title: string;
    readonly institution: string;
    readonly publicationYear: number;
    readonly versionLabel: string | null;
    readonly verificationStatus: string;
    readonly reason: string;
  } | null;
  readonly matchedChapters?: readonly MonitoringMatchedChapter[];
  readonly matchedClaims?: readonly MonitoringMatchedClaim[];
  readonly versionComparison?: MonitoringVersionComparison | null;
  readonly brazilianContext?: MonitoringBrazilianContext | null;
  readonly impactRationale?: {
    readonly level: string;
    readonly reasons: readonly string[];
    readonly automatedAnalysisOnly: true;
    readonly aiSuggestion: string | null;
  };
  readonly decisionHistory?: readonly MonitoringDecisionRecord[];
}

export const scientificMonitoringRuns = pgTable(
  "scientific_monitoring_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    triggerMode: text("trigger_mode").notNull(),
    triggeredBy: text("triggered_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    providers: text("providers")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    scopeFilter: jsonb("scope_filter")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    status: text("status").notNull().default("running"),
    discoveredCount: integer("discovered_count").notNull().default(0),
    deduplicatedCount: integer("deduplicated_count").notNull().default(0),
    alertsCreatedCount: integer("alerts_created_count").notNull().default(0),
    alertsUpdatedCount: integer("alerts_updated_count").notNull().default(0),
    providerDiagnostics: jsonb("provider_diagnostics")
      .$type<readonly MonitoringProviderDiagnostic[]>()
      .notNull()
      .default([]),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("scientific_monitoring_runs_started_idx").on(table.startedAt),
  ],
);

export const scientificMonitoringEvents = pgTable(
  "scientific_monitoring_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    runId: uuid("run_id").references(() => scientificMonitoringRuns.id, {
      onDelete: "set null",
    }),
    sourceId: uuid("source_id").references(() => sources.id, {
      onDelete: "set null",
    }),
    previousSourceId: uuid("previous_source_id").references(() => sources.id, {
      onDelete: "set null",
    }),
    organizationId: uuid("organization_id").references(
      () => sourceOrganizations.id,
      { onDelete: "set null" },
    ),
    specialtyId: uuid("specialty_id").references(() => specialties.id, {
      onDelete: "set null",
    }),
    discoveryProvider: text("discovery_provider"),
    documentType: text("document_type"),
    eventType: text("event_type").notNull(),
    impactLevel: monitoringImpactLevelEnum("impact_level").notNull(),
    status: monitoringEventStatusEnum("status").notNull().default("detected"),
    title: text("title").notNull(),
    discoveredTitle: text("discovered_title"),
    summary: text("summary").notNull(),
    externalReferenceUrl: text("external_reference_url"),
    externalIdentifier: text("external_identifier"),
    discoveredDoi: text("discovered_doi"),
    discoveredPmid: text("discovered_pmid"),
    discoveredVersion: text("discovered_version"),
    discoveredPublishedDate: date("discovered_published_date"),
    discoveredUpdatedDate: date("discovered_updated_date"),
    dedupKey: text("dedup_key").unique(),
    impactedDiseaseIds: uuid("impacted_disease_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    impactedClaimIds: uuid("impacted_claim_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    comparisonAvailability: text("comparison_availability")
      .notNull()
      .default("metadata_only"),
    matchConfidence: text("match_confidence")
      .notNull()
      .default("uncertain_match"),
    evidenceTier: text("evidence_tier").notNull().default("other"),
    nationalStage: text("national_stage"),
    pharmacologyImpact: boolean("pharmacology_impact").notNull().default(false),
    assignedTo: text("assigned_to").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    matchDetails: jsonb("match_details")
      .$type<MonitoringMatchDetails>()
      .notNull()
      .default({}),
    detectedAt: timestamp("detected_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    resolvedBy: text("resolved_by").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolutionNotes: text("resolution_notes"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("scientific_monitoring_status_impact_idx").on(
      table.status,
      table.impactLevel,
      table.detectedAt,
    ),
    index("scientific_monitoring_org_idx").on(
      table.organizationId,
      table.detectedAt,
    ),
    index("scientific_monitoring_specialty_idx").on(
      table.specialtyId,
      table.detectedAt,
    ),
    index("scientific_monitoring_doc_type_idx").on(
      table.documentType,
      table.impactLevel,
    ),
    index("scientific_monitoring_run_idx").on(table.runId),
  ],
);
