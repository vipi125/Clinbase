import {
  type AnyPgColumn,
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
  sourceTypeEnum,
  userContentEntityTypeEnum,
  versionedEntityTypeEnum,
} from "./enums";
import { profiles } from "./profiles";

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
  institution: text("institution").notNull(),
  title: text("title").notNull(),
  sourceType: sourceTypeEnum("source_type").notNull(),
  publicationYear: integer("publication_year").notNull(),
  versionLabel: text("version_label"),
  url: text("url"),
  licenseOrCopyrightNote: text("license_or_copyright_note"),
  accessedAt: timestamp("accessed_at", { withTimezone: true }).notNull(),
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
