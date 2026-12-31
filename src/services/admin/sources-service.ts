import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import type { AuthenticatedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { diseases } from "@/db/schema/clinical";
import { auditLogs, contentSources, sources } from "@/db/schema/governance";
import type { ClinicalSourceType } from "@/services/library";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  resolveAdminRuntimeEnv,
} from "./guard";
import {
  attachDiseaseSourceSchema,
  upsertSourceSchema,
  type UpsertSourceInput,
} from "./schemas";

export interface AdminSourceItem {
  readonly id: string;
  readonly institution: string;
  readonly title: string;
  readonly authors: string | null;
  readonly doi: string | null;
  readonly sourceType: ClinicalSourceType;
  readonly publicationYear: number;
  readonly versionLabel: string | null;
  readonly url: string | null;
  readonly licenseOrCopyrightNote: string | null;
  readonly accessedAt: string;
  readonly createdAt: string;
}

function assertEditorialActor(actor: AuthenticatedActorContext): void {
  if (!EDITORIAL_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN",
      "Permissão editorial insuficiente para gerenciar fontes científicas.",
    );
  }
}

function assertSufficientSourceIdentification(input: UpsertSourceInput): void {
  // SOURCE_POLICY.md: nao permitir referencias sem identificacao verificavel
  const hasVerifiableLocator = Boolean(
    input.url || input.doi || input.versionLabel || input.authors,
  );
  if (!hasVerifiableLocator) {
    throw new AdminServiceError(
      400,
      "INSUFFICIENT_SOURCE_IDENTIFICATION",
      "Informe ao menos URL oficial, DOI, edição/versão ou autores para garantir a rastreabilidade da referência.",
    );
  }
}

export async function listAdminSources(
  actor: AuthenticatedActorContext,
  filters: { query?: string; sourceType?: ClinicalSourceType } = {},
  options: RuntimeConnectionOptions = {},
): Promise<readonly AdminSourceItem[]> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const conditions = [];
      if (filters.sourceType) {
        conditions.push(eq(sources.sourceType, filters.sourceType));
      }
      if (filters.query && filters.query.trim().length > 0) {
        const pattern = `%${filters.query.trim()}%`;
        conditions.push(
          or(
            ilike(sources.title, pattern),
            ilike(sources.institution, pattern),
            ilike(sources.authors, pattern),
            ilike(sources.doi, pattern),
          ),
        );
      }

      const rows = await tx
        .select({
          id: sources.id,
          institution: sources.institution,
          title: sources.title,
          authors: sources.authors,
          doi: sources.doi,
          sourceType: sources.sourceType,
          publicationYear: sources.publicationYear,
          versionLabel: sources.versionLabel,
          url: sources.url,
          licenseOrCopyrightNote: sources.licenseOrCopyrightNote,
          accessedAt: sources.accessedAt,
          createdAt: sources.createdAt,
        })
        .from(sources)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(sources.publicationYear), asc(sources.title))
        .limit(200);

      return rows.map((row) => ({
        id: row.id,
        institution: row.institution,
        title: row.title,
        authors: row.authors ?? null,
        doi: row.doi ?? null,
        sourceType: row.sourceType as ClinicalSourceType,
        publicationYear: row.publicationYear,
        versionLabel: row.versionLabel ?? null,
        url: row.url ?? null,
        licenseOrCopyrightNote: row.licenseOrCopyrightNote ?? null,
        accessedAt: row.accessedAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
      }));
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function createAdminSource(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<AdminSourceItem> {
  assertEditorialActor(actor);
  const parsed = upsertSourceSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para a fonte.",
    );
  }
  const input = parsed.data;
  assertSufficientSourceIdentification(input);

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(sources)
        .values({
          institution: input.institution,
          title: input.title,
          authors: input.authors ?? null,
          doi: input.doi ?? null,
          sourceType: input.sourceType,
          publicationYear: input.publicationYear,
          versionLabel: input.versionLabel ?? null,
          url: input.url ?? null,
          licenseOrCopyrightNote: input.licenseOrCopyrightNote ?? null,
          accessedAt: new Date(input.accessedAt),
        })
        .returning();

      if (!created) {
        throw new AdminServiceError(
          500,
          "SOURCE_CREATE_FAILED",
          "Não foi possível cadastrar a referência científica.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "source.created",
        entityType: "source",
        entityId: created.id,
        metadata: {
          title: created.title,
          institution: created.institution,
          sourceType: created.sourceType,
        },
      });

      return {
        id: created.id,
        institution: created.institution,
        title: created.title,
        authors: created.authors ?? null,
        doi: created.doi ?? null,
        sourceType: created.sourceType as ClinicalSourceType,
        publicationYear: created.publicationYear,
        versionLabel: created.versionLabel ?? null,
        url: created.url ?? null,
        licenseOrCopyrightNote: created.licenseOrCopyrightNote ?? null,
        accessedAt: created.accessedAt.toISOString(),
        createdAt: created.createdAt.toISOString(),
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function updateAdminSource(
  actor: AuthenticatedActorContext,
  sourceId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorialActor(actor);
  const parsed = upsertSourceSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para a fonte.",
    );
  }
  const input = parsed.data;
  assertSufficientSourceIdentification(input);

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const updated = await tx
        .update(sources)
        .set({
          institution: input.institution,
          title: input.title,
          authors: input.authors ?? null,
          doi: input.doi ?? null,
          sourceType: input.sourceType,
          publicationYear: input.publicationYear,
          versionLabel: input.versionLabel ?? null,
          url: input.url ?? null,
          licenseOrCopyrightNote: input.licenseOrCopyrightNote ?? null,
          accessedAt: new Date(input.accessedAt),
          updatedAt: new Date(),
        })
        .where(eq(sources.id, sourceId))
        .returning({ id: sources.id });

      if (updated.length === 0) {
        throw new AdminServiceError(
          403,
          "SOURCE_UPDATE_FORBIDDEN_OR_NOT_FOUND",
          "Fonte não encontrada ou bloqueada para edição por estar vinculada a conteúdo publicado.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "source.updated",
        entityType: "source",
        entityId: sourceId,
        metadata: { title: input.title },
      });

      return { id: sourceId };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function attachSourceToDisease(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly linkId: string }> {
  assertEditorialActor(actor);
  const parsed = attachDiseaseSourceSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Referência inválida.",
    );
  }
  const input = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(contentSources)
        .values({
          entityType: "disease",
          entityId: diseaseId,
          sourceId: input.sourceId,
          citationDetail: input.citationDetail ?? null,
        })
        .returning({ id: contentSources.id });

      if (!created) {
        throw new AdminServiceError(
          500,
          "SOURCE_LINK_FAILED",
          "Não foi possível vincular a fonte ao capítulo.",
        );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.source_attached",
        entityType: "disease",
        entityId: diseaseId,
        metadata: {
          sourceId: input.sourceId,
          linkId: created.id,
        },
      });

      return { linkId: created.id };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function detachSourceFromDisease(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  linkId: string,
  options: RuntimeConnectionOptions = {},
): Promise<void> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  await withActorTransaction(
    actor,
    async (tx) => {
      const deleted = await tx
        .delete(contentSources)
        .where(
          and(
            eq(contentSources.id, linkId),
            eq(contentSources.entityType, "disease"),
            eq(contentSources.entityId, diseaseId),
          ),
        )
        .returning({ id: contentSources.id, sourceId: contentSources.sourceId });

      if (deleted.length === 0) {
        throw new AdminServiceError(
          404,
          "SOURCE_LINK_NOT_FOUND",
          "Vínculo de referência não encontrado neste capítulo.",
        );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.source_detached",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { linkId, sourceId: deleted[0]?.sourceId },
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}
