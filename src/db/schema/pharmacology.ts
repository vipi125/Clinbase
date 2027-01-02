import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { diseases, medications, therapeuticLines } from "./clinical";
import { sources } from "./governance";
import { profiles } from "./profiles";

/**
 * Niveis explicaveis de confianca para reconciliacao de entidades farmacologicas
 * (ANVISA Registros <-> CMED PF/PMC/PMVG <-> ANVISA Restricoes <-> DCB <-> RENAME).
 */
export const PHARMACOLOGY_MATCH_CONFIDENCES = [
  "official_id_confirmed",
  "strong_documentary_match",
  "probable_text_match",
  "unconfirmed",
  "conflicting",
] as const;

export type PharmacologyMatchConfidence =
  (typeof PHARMACOLOGY_MATCH_CONFIDENCES)[number];

export type PharmacologyIdentityClassification =
  | "official_dcb_confirmed"
  | "official_anvisa_name"
  | "official_rename_name"
  | "documentary_match"
  | "probable_match"
  | "unverified"
  | "conflicting";

export type PharmacologyQuarantineStatus =
  | "none"
  | "quarantined"
  | "resolved_confirmed"
  | "resolved_rejected";

export interface PharmacologyNameHistoryEntry {
  readonly previousName: string;
  readonly newName?: string;
  readonly changedFields?: readonly string[];
  readonly previousValues?: Record<string, string | number | boolean | null>;
  readonly newValues?: Record<string, string | number | boolean | null>;
  readonly source: string;
  readonly referenceDate?: string | null;
  readonly runId?: string | null;
  readonly recordedAt: string;
  readonly origin?: "source_raw" | "system_reconciliation" | "human_review";
  readonly reason?: string;
}

export interface PharmacologyRegulatoryHistoryEntry {
  readonly runId: string;
  readonly recordedAt: string;
  readonly sourceName?: string;
  readonly competenceLabel?: string | null;
  readonly origin?: "source_raw" | "system_reconciliation" | "human_review";
  readonly reason?: string;
  readonly changedFields: readonly string[];
  readonly previousValues: Record<string, string | number | boolean | null>;
  readonly newValues?: Record<string, string | number | boolean | null>;
}

export interface PharmacologyIngestionDiffSummary {
  readonly previousRunId: string | null;
  readonly inserted: number;
  readonly updated: number;
  readonly unchanged: number;
  readonly newlyQuarantined: number;
  readonly missingFromLatest: number;
}

export interface PharmacologySourceProvenance {
  readonly sourceName: string;
  readonly sourceUrl: string;
  readonly collectedAt: string;
  readonly competenceOrVersion: string | null;
  readonly fileSha256?: string | null;
  readonly extractionMethod: string;
  readonly documentLocator?: string | null;
  readonly notes?: string | null;
}

export interface PharmacologyIngestionInconsistency {
  readonly code: string;
  readonly severity: "info" | "warning" | "error";
  readonly message: string;
  readonly sampleRowRef?: string;
}

// ============================================================================
// 1. Auditoria e Idempotencia de Ingestao Farmacologica Oficial
// ============================================================================

export const pharmacologyIngestionRuns = pgTable(
  "pharmacology_ingestion_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceKey: text("source_key").notNull(),
    sourceName: text("source_name").notNull(),
    sourceUrl: text("source_url").notNull(),
    competenceLabel: text("competence_label"),
    fileName: text("file_name"),
    fileSha256: text("file_sha256"),
    fileEncoding: text("file_encoding"),
    fileDelimiter: text("file_delimiter"),
    expectedColumns: jsonb("expected_columns")
      .$type<readonly string[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    status: text("status").notNull().default("running"),
    rowsRead: integer("rows_read").notNull().default(0),
    rowsNormalized: integer("rows_normalized").notNull().default(0),
    confirmedCount: integer("confirmed_count").notNull().default(0),
    probableCount: integer("probable_count").notNull().default(0),
    conflictingCount: integer("conflicting_count").notNull().default(0),
    rejectedCount: integer("rejected_count").notNull().default(0),
    duplicatesSkipped: integer("duplicates_skipped").notNull().default(0),
    inconsistencies: jsonb("inconsistencies")
      .$type<readonly PharmacologyIngestionInconsistency[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    diffSummary: jsonb("diff_summary")
      .$type<PharmacologyIngestionDiffSummary | null>()
      .default(null),
    triggeredBy: text("triggered_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    startedAt: timestamp("started_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (table) => [
    index("pharma_ingestion_runs_source_started_idx").on(
      table.sourceKey,
      table.startedAt,
    ),
  ],
);

// ============================================================================
// 2. Principios Ativos / Substancias (DCB / ANVISA — separado de ficha clinica)
// ============================================================================

export const activeIngredients = pgTable(
  "active_ingredients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    normalizedName: text("normalized_name").notNull().unique(),
    displayName: text("display_name").notNull(),
    dcbName: text("dcb_name"),
    dcbCode: text("dcb_code"),
    synonyms: text("synonyms")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    therapeuticClasses: text("therapeutic_classes")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    isCombination: boolean("is_combination").notNull().default(false),
    isHighRiskMedication: boolean("is_high_risk_medication")
      .notNull()
      .default(false),
    highRiskCategory: text("high_risk_category"),
    medicationId: uuid("medication_id").references(() => medications.id, {
      onDelete: "set null",
    }),
    matchConfidence: text("match_confidence")
      .notNull()
      .default("official_id_confirmed"),
    identityClassification: text("identity_classification")
      .$type<PharmacologyIdentityClassification>()
      .notNull()
      .default("unverified"),
    identityVerificationMethod: text("identity_verification_method"),
    identitySourceVersion: text("identity_source_version"),
    identityVerifiedAt: timestamp("identity_verified_at", {
      withTimezone: true,
    }),
    nameHistory: jsonb("name_history")
      .$type<readonly PharmacologyNameHistoryEntry[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    specialtyTags: text("specialty_tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    clinicalReviewStatus: text("clinical_review_status")
      .notNull()
      .default("unreviewed_regulatory_only"),
    ingestionRunId: uuid("ingestion_run_id").references(
      () => pharmacologyIngestionRuns.id,
      { onDelete: "set null" },
    ),
    sourceProvenance: jsonb("source_provenance")
      .$type<PharmacologySourceProvenance | null>()
      .default(null),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("active_ingredients_dcb_idx").on(table.dcbName),
    index("active_ingredients_medication_idx").on(table.medicationId),
  ],
);

// ============================================================================
// 3. Produtos, Apresentacoes, Registros ANVISA, Restricoes e Teto CMED (PF/PMC/PMVG)
// ============================================================================

export const anvisaRegulatoryProducts = pgTable(
  "anvisa_regulatory_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dedupKey: text("dedup_key").notNull().unique(),
    activeIngredientId: uuid("active_ingredient_id")
      .notNull()
      .references(() => activeIngredients.id, { onDelete: "cascade" }),
    commercialName: text("commercial_name").notNull(),
    productType: text("product_type"),
    holderName: text("holder_name").notNull(),
    holderCnpj: text("holder_cnpj"),
    anvisaRegistration9: text("anvisa_registration_9"),
    anvisaRegistration13: text("anvisa_registration_13"),
    ggremCode: text("ggrem_code"),
    ean1: text("ean_1"),
    registrationStatus: text("registration_status"),
    registrationExpiresAt: text("registration_expires_at"),
    therapeuticClass: text("therapeutic_class"),
    presentationRaw: text("presentation_raw").notNull(),
    concentrationText: text("concentration_text"),
    pharmaceuticalForm: text("pharmaceutical_form"),
    routeHint: text("route_hint"),
    stripeClassification: text("stripe_classification"),
    dispensingRestriction: text("dispensing_restriction"),
    hospitalRestricted: boolean("hospital_restricted").notNull().default(false),
    useRestriction: text("use_restriction"),
    priceRegime: text("price_regime"),
    capApplicable: boolean("cap_applicable").notNull().default(false),
    confaz87: boolean("confaz_87").notNull().default(false),
    icms0: boolean("icms_0").notNull().default(false),
    commercializedRecently: boolean("commercialized_recently"),
    // Tetos regulatorios CMED rigorosamente separados (em centavos inteiros; NUNCA preco comercial)
    pfSemImpostosCents: integer("pf_sem_impostos_cents"),
    pf18Cents: integer("pf_18_cents"),
    pmcSemImpostosCents: integer("pmc_sem_impostos_cents"),
    pmc18Cents: integer("pmc_18_cents"),
    pmc20Cents: integer("pmc_20_cents"),
    pmvgSemImpostosCents: integer("pmvg_sem_impostos_cents"),
    pmvg18Cents: integer("pmvg_18_cents"),
    cmedCompetence: text("cmed_competence"),
    matchConfidence: text("match_confidence")
      .notNull()
      .default("official_id_confirmed"),
    quarantineStatus: text("quarantine_status")
      .$type<PharmacologyQuarantineStatus>()
      .notNull()
      .default("none"),
    quarantineReason: text("quarantine_reason"),
    quarantineAuditNote: text("quarantine_audit_note"),
    quarantinedAt: timestamp("quarantined_at", { withTimezone: true }),
    quarantineResolvedAt: timestamp("quarantine_resolved_at", {
      withTimezone: true,
    }),
    quarantineResolvedBy: text("quarantine_resolved_by").references(
      () => profiles.id,
      { onDelete: "set null" },
    ),
    firstSeenRunId: uuid("first_seen_run_id").references(
      () => pharmacologyIngestionRuns.id,
      { onDelete: "set null" },
    ),
    lastSeenRunId: uuid("last_seen_run_id").references(
      () => pharmacologyIngestionRuns.id,
      { onDelete: "set null" },
    ),
    regulatoryHistory: jsonb("regulatory_history")
      .$type<readonly PharmacologyRegulatoryHistoryEntry[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    ingestionRunId: uuid("ingestion_run_id").references(
      () => pharmacologyIngestionRuns.id,
      { onDelete: "set null" },
    ),
    sourceProvenance: jsonb("source_provenance")
      .$type<PharmacologySourceProvenance | null>()
      .default(null),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("anvisa_reg_products_ingredient_idx").on(table.activeIngredientId),
    index("anvisa_reg_products_reg9_idx").on(table.anvisaRegistration9),
    index("anvisa_reg_products_reg13_idx").on(table.anvisaRegistration13),
    index("anvisa_reg_products_commercial_idx").on(table.commercialName),
  ],
);

// ============================================================================
// 4. Relacao Explicita e Rastreavel: Capitulo Clinico <-> Principio Ativo
// ============================================================================

export const diseaseActiveIngredientLinks = pgTable(
  "disease_active_ingredient_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    diseaseId: uuid("disease_id")
      .notNull()
      .references(() => diseases.id, { onDelete: "cascade" }),
    therapeuticLineId: uuid("therapeutic_line_id").references(
      () => therapeuticLines.id,
      { onDelete: "set null" },
    ),
    activeIngredientId: uuid("active_ingredient_id")
      .notNull()
      .references(() => activeIngredients.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id").references(() => sources.id, {
      onDelete: "set null",
    }),
    roleSummary: text("role_summary").notNull(),
    indicationContext: text("indication_context"),
    sourceLocationNote: text("source_location_note"),
    clinicalReviewStatus: text("clinical_review_status")
      .notNull()
      .default("source_backed_draft"),
    createdBy: text("created_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("disease_active_ingredient_unique").on(
      table.diseaseId,
      table.activeIngredientId,
    ),
    index("disease_active_ingredient_disease_idx").on(table.diseaseId),
    index("disease_active_ingredient_ing_idx").on(table.activeIngredientId),
  ],
);
