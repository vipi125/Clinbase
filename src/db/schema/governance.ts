import {
  type AnyPgColumn,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import {
  contentSourceEntityTypeEnum,
  evidenceCategoryEnum,
  sourceScopeEnum,
  sourceTypeEnum,
  sourceVerificationStatusEnum,
  userContentEntityTypeEnum,
  versionedEntityTypeEnum,
} from "./enums";
import { profiles } from "./profiles";

export interface SourceEvidenceAppraisal {
  readonly studyType?: string | null;
  readonly methodologicalDesign?: string | null;
  readonly population?: string | null;
  readonly intervention?: string | null;
  readonly comparator?: string | null;
  readonly outcomes?: string | null;
  readonly limitations?: string | null;
  readonly conflictsOfInterest?: string | null;
  readonly funding?: string | null;
  readonly evidenceGrade?: string | null;
  readonly recommendationStrength?: string | null;
  readonly appraisalFramework?:
    | "GRADE"
    | "AGREE_II"
    | "RoB_2"
    | "ROBINS_I"
    | "AMSTAR_2"
    | "QUADAS_2"
    | "OTHER"
    | null;
  readonly originalSocietyScale?: string | null;
}

export interface PublishedSnapshotPayload {
  schemaVersion: number;
  entityType:
    | "disease"
    | "medication"
    | "prescription_template"
    | "medical_document_guide";
  entityId: string;
  capturedAt: string;
  data: Record<string, unknown>;
  resolvedReferences: {
    medicationVersionIds?: string[];
    presentationIds?: string[];
    dosageIds?: string[];
    dispensingRuleIds?: string[];
    prescriptionVersionIds?: string[];
    sourceIds: string[];
  };
}

export const sources = pgTable("sources", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id"),
  institution: text("institution").notNull(),
  title: text("title").notNull(),
  authors: text("authors"),
  doi: text("doi"),
  pmid: text("pmid"),
  pmcid: text("pmcid"),
  nctId: text("nct_id"),
  issn: text("issn"),
  isbn: text("isbn"),
  scope: sourceScopeEnum("scope").notNull().default("international"),
  sourceType: sourceTypeEnum("source_type").notNull(),
  evidenceCategory: evidenceCategoryEnum("evidence_category"),
  journalOrPublisher: text("journal_or_publisher"),
  volume: text("volume"),
  issue: text("issue"),
  pages: text("pages"),
  publicationYear: integer("publication_year").notNull(),
  publishedDate: date("published_date"),
  lastUpdatedDate: date("last_updated_date"),
  versionLabel: text("version_label"),
  url: text("url"),
  licenseOrCopyrightNote: text("license_or_copyright_note"),
  accessedAt: timestamp("accessed_at", { withTimezone: true }).notNull(),
  verificationStatus: sourceVerificationStatusEnum("verification_status")
    .notNull()
    .default("pending_verification"),
  lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
  lastVerifiedBy: text("last_verified_by").references(() => profiles.id, {
    onDelete: "restrict",
  }),
  supersededBySourceId: uuid("superseded_by_source_id").references(
    (): AnyPgColumn => sources.id,
    { onDelete: "set null" },
  ),
  retractionNote: text("retraction_note"),
  evidenceAppraisal: jsonb("evidence_appraisal").$type<SourceEvidenceAppraisal>(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const contentSources = pgTable(
  "content_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: contentSourceEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "restrict" }),
    citationDetail: text("citation_detail"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("content_sources_entity_source_citation_uq")
      .on(table.entityType, table.entityId, table.sourceId, table.citationDetail)
      .nullsNotDistinct(),
    index("content_sources_entity_idx").on(table.entityType, table.entityId),
  ],
);

/**
 * Snapshots JSONB imutaveis de conteudo clinico publicado e rollback formal.
 * Protegida por REVOKE UPDATE, DELETE (clinbase_app) + trigger BEFORE UPDATE OR DELETE.
 */
export const contentVersions = pgTable(
  "content_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    entityType: versionedEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    versionNumber: integer("version_number").notNull(),
    snapshotSchemaVersion: integer("snapshot_schema_version")
      .notNull()
      .default(1),
    publishedSnapshot: jsonb("published_snapshot")
      .$type<PublishedSnapshotPayload>()
      .notNull(),
    changeSummary: text("change_summary").notNull(),
    restoredFromVersionId: uuid("restored_from_version_id").references(
      (): AnyPgColumn => contentVersions.id,
      { onDelete: "restrict" },
    ),
    authoredBy: text("authored_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    reviewedBy: text("reviewed_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "restrict" }),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("content_versions_entity_version_uq").on(
      table.entityType,
      table.entityId,
      table.versionNumber,
    ),
    index("content_versions_entity_idx").on(table.entityType, table.entityId),
  ],
);

/**
 * Trilha append-only de auditoria administrativa e editorial.
 * Protegida por REVOKE UPDATE, DELETE (clinbase_app) + trigger BEFORE UPDATE OR DELETE.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorId: text("actor_id").references(() => profiles.id, {
      onDelete: "restrict",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("audit_logs_entity_idx").on(table.entityType, table.entityId),
    index("audit_logs_created_at_idx").on(table.createdAt),
  ],
);

export const userFavorites = pgTable(
  "user_favorites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    entityType: userContentEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique("user_favorites_user_entity_uq").on(
      table.userId,
      table.entityType,
      table.entityId,
    ),
    index("user_favorites_user_id_idx").on(table.userId),
  ],
);

export const userHistory = pgTable(
  "user_history",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    entityType: userContentEntityTypeEnum("entity_type").notNull(),
    entityId: uuid("entity_id").notNull(),
    viewedAt: timestamp("viewed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("user_history_user_viewed_idx").on(table.userId, table.viewedAt),
  ],
);
