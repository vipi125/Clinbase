import { and, asc, desc, eq, ilike, inArray, or } from "drizzle-orm";
import type { AuthenticatedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { specialties } from "@/db/schema/clinical";
import { auditLogs } from "@/db/schema/governance";
import {
  sourceOrganizations,
  sourceOrganizationSpecialties,
  sourceVerificationLogs,
} from "@/db/schema/scientific";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  resolveAdminRuntimeEnv,
  REVIEWER_ROLES,
} from "@/services/admin/guard";
import type {
  SourceOrganizationKind,
  SourceScope,
  SourceVerificationStatus,
} from "./constants";
import {
  validateSafeExternalHttpUrl,
  verifyExternalDocumentUrl,
} from "./discovery-service";
import {
  createSourceOrganizationSchema,
  updateSourceOrganizationSchema,
} from "./schemas";

export interface AdminSourceOrganizationItem {
  readonly id: string;
  readonly slug: string;
  readonly acronym: string | null;
  readonly name: string;
  readonly kind: SourceOrganizationKind;
  readonly scope: SourceScope;
  readonly countryCode: string | null;
  readonly officialUrl: string | null;
  readonly guidelinesUrl: string | null;
  readonly issn: string | null;
  readonly description: string | null;
  readonly verificationStatus: SourceVerificationStatus;
  readonly lastVerifiedAt: string | null;
  readonly httpStatusCode: number | null;
  readonly isActive: boolean;
  readonly specialtyIds: readonly string[];
  readonly specialtyNames: readonly string[];
  readonly updatedAt: string;
}

export interface SpecialtyCoverageSummaryItem {
  readonly specialtyId: string;
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly activeOrganizationCount: number;
  readonly verifiedOrganizationCount: number;
  readonly nationalCount: number;
  readonly internationalCount: number;
}

export interface AdminOrganizationRegistryStats {
  readonly totalOrganizations: number;
  readonly activeOrganizations: number;
  readonly inactiveOrganizations: number;
  readonly verifiedOrganizations: number;
  readonly pendingOrInReviewOrganizations: number;
  readonly failedOrganizations: number;
  readonly undercoveredSpecialties: readonly SpecialtyCoverageSummaryItem[];
}

export interface VerificationLogHistoryItem {
  readonly id: string;
  readonly previousStatus: SourceVerificationStatus | null;
  readonly newStatus: SourceVerificationStatus;
  readonly httpStatusCode: number | null;
  readonly verificationMethod: string;
  readonly notes: string | null;
  readonly verifiedBy: string | null;
  readonly verifiedAt: string;
}

function assertEditorial(actor: AuthenticatedActorContext): void {
  if (!EDITORIAL_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN",
      "Permissão editorial insuficiente para acessar o catálogo científico.",
    );
  }
}

function assertReviewer(actor: AuthenticatedActorContext): void {
  if (!REVIEWER_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN_REVIEWER_ONLY",
      "Apenas revisores clínicos ou administradores podem editar, desativar ou alterar o status documental de organizações.",
    );
  }
}

function slugifyOrganization(raw: string): string {
  const base = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return base || `org-${Date.now()}`;
}

export async function listAdminSourceOrganizations(
  actor: AuthenticatedActorContext,
  filters: {
    readonly query?: string;
    readonly specialtyId?: string;
    readonly kind?: SourceOrganizationKind;
    readonly scope?: SourceScope;
    readonly countryCode?: string;
    readonly verificationStatus?: SourceVerificationStatus;
    readonly includeInactive?: boolean;
  } = {},
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly specialties: readonly { id: string; slug: string; name: string }[];
  readonly organizations: readonly AdminSourceOrganizationItem[];
  readonly stats: AdminOrganizationRegistryStats;
  readonly coverageBySpecialty: readonly SpecialtyCoverageSummaryItem[];
}> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const spRows = await tx
        .select({
          id: specialties.id,
          slug: specialties.slug,
          name: specialties.name,
        })
        .from(specialties)
        .where(eq(specialties.isActive, true))
        .orderBy(asc(specialties.sortOrder), asc(specialties.name));

      // Consulta completa de indicadores reais (sem percentuais inventados)
      const allOrgsForStats = await tx
        .select({
          id: sourceOrganizations.id,
          isActive: sourceOrganizations.isActive,
          verificationStatus: sourceOrganizations.verificationStatus,
          scope: sourceOrganizations.scope,
        })
        .from(sourceOrganizations);

      const allLinksForStats = await tx
        .select({
          organizationId: sourceOrganizationSpecialties.organizationId,
          specialtyId: sourceOrganizationSpecialties.specialtyId,
        })
        .from(sourceOrganizationSpecialties);

      const orgStatsById = new Map(allOrgsForStats.map((o) => [o.id, o]));
      const coverageMap = new Map<
        string,
        {
          active: number;
          verified: number;
          national: number;
          international: number;
        }
      >();
      for (const sp of spRows) {
        coverageMap.set(sp.id, {
          active: 0,
          verified: 0,
          national: 0,
          international: 0,
        });
      }
      for (const link of allLinksForStats) {
        const org = orgStatsById.get(link.organizationId);
        const bucket = coverageMap.get(link.specialtyId);
        if (!org || !org.isActive || !bucket) continue;
        bucket.active += 1;
        if (org.verificationStatus === "verified") bucket.verified += 1;
        if (org.scope === "national_br") bucket.national += 1;
        else bucket.international += 1;
      }

      const coverageBySpecialty: SpecialtyCoverageSummaryItem[] = spRows.map(
        (sp) => {
          const b = coverageMap.get(sp.id)!;
          return {
            specialtyId: sp.id,
            specialtySlug: sp.slug,
            specialtyName: sp.name,
            activeOrganizationCount: b.active,
            verifiedOrganizationCount: b.verified,
            nationalCount: b.national,
            internationalCount: b.international,
          };
        },
      );

      let activeOrganizations = 0;
      let inactiveOrganizations = 0;
      let verifiedOrganizations = 0;
      let pendingOrInReviewOrganizations = 0;
      let failedOrganizations = 0;

      for (const o of allOrgsForStats) {
        if (o.isActive) activeOrganizations += 1;
        else inactiveOrganizations += 1;
        if (o.verificationStatus === "verified") verifiedOrganizations += 1;
        else if (
          o.verificationStatus === "pending_verification" ||
          o.verificationStatus === "in_review" ||
          o.verificationStatus === "incomplete_metadata"
        ) {
          pendingOrInReviewOrganizations += 1;
        } else if (o.verificationStatus === "verification_failed") {
          failedOrganizations += 1;
        }
      }

      // Filtros da listagem administrativa
      let orgIdsBySpecialty: string[] | null = null;
      if (filters.specialtyId) {
        orgIdsBySpecialty = allLinksForStats
          .filter((l) => l.specialtyId === filters.specialtyId)
          .map((l) => l.organizationId);
      }

      const conditions = [];
      if (!filters.includeInactive) {
        conditions.push(eq(sourceOrganizations.isActive, true));
      }
      if (filters.kind) {
        conditions.push(eq(sourceOrganizations.kind, filters.kind));
      }
      if (filters.scope) {
        conditions.push(eq(sourceOrganizations.scope, filters.scope));
      }
      if (filters.countryCode && filters.countryCode.trim().length === 2) {
        conditions.push(
          eq(
            sourceOrganizations.countryCode,
            filters.countryCode.trim().toUpperCase(),
          ),
        );
      }
      if (filters.verificationStatus) {
        conditions.push(
          eq(sourceOrganizations.verificationStatus, filters.verificationStatus),
        );
      }
      if (filters.query && filters.query.trim()) {
        const pattern = `%${filters.query.trim()}%`;
        conditions.push(
          or(
            ilike(sourceOrganizations.name, pattern),
            ilike(sourceOrganizations.acronym, pattern),
            ilike(sourceOrganizations.description, pattern),
            ilike(sourceOrganizations.issn, pattern),
          )!,
        );
      }

      const orgRows =
        orgIdsBySpecialty !== null && orgIdsBySpecialty.length === 0
          ? []
          : await tx
              .select()
              .from(sourceOrganizations)
              .where(
                and(
                  ...conditions,
                  ...(orgIdsBySpecialty
                    ? [inArray(sourceOrganizations.id, orgIdsBySpecialty)]
                    : []),
                ),
              )
              .orderBy(
                desc(sourceOrganizations.isActive),
                asc(sourceOrganizations.kind),
                asc(sourceOrganizations.name),
              )
              .limit(250);

      const spNameById = new Map(spRows.map((s) => [s.id, s.name]));
      const linksByOrg = new Map<
        string,
        { ids: string[]; names: string[] }
      >();
      for (const link of allLinksForStats) {
        const spName = spNameById.get(link.specialtyId);
        if (!spName) continue;
        const curr = linksByOrg.get(link.organizationId) ?? {
          ids: [],
          names: [],
        };
        curr.ids.push(link.specialtyId);
        curr.names.push(spName);
        linksByOrg.set(link.organizationId, curr);
      }

      return {
        specialties: spRows,
        organizations: orgRows.map((o) => {
          const spInfo = linksByOrg.get(o.id) ?? { ids: [], names: [] };
          return {
            id: o.id,
            slug: o.slug,
            acronym: o.acronym ?? null,
            name: o.name,
            kind: o.kind as SourceOrganizationKind,
            scope: o.scope as SourceScope,
            countryCode: o.countryCode ? o.countryCode.trim() : null,
            officialUrl: o.officialUrl ?? null,
            guidelinesUrl: o.guidelinesUrl ?? null,
            issn: o.issn ?? null,
            description: o.description ?? null,
            verificationStatus: o.verificationStatus as SourceVerificationStatus,
            lastVerifiedAt: o.lastVerifiedAt
              ? o.lastVerifiedAt.toISOString()
              : null,
            httpStatusCode: o.httpStatusCode ?? null,
            isActive: o.isActive,
            specialtyIds: spInfo.ids,
            specialtyNames: spInfo.names.sort((a, b) =>
              a.localeCompare(b, "pt-BR"),
            ),
            updatedAt: o.updatedAt.toISOString(),
          };
        }),
        stats: {
          totalOrganizations: allOrgsForStats.length,
          activeOrganizations,
          inactiveOrganizations,
          verifiedOrganizations,
          pendingOrInReviewOrganizations,
          failedOrganizations,
          undercoveredSpecialties: coverageBySpecialty.filter(
            (s) => s.activeOrganizationCount < 3,
          ),
        },
        coverageBySpecialty,
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

/**
 * Cadastra uma nova organizacao, periodico ou base cientifica.
 * SEMPRE inicia como `pending_verification` (nunca declarada verificada antes de checagem real).
 */
export async function createAdminSourceOrganization(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string; readonly slug: string }> {
  assertEditorial(actor);
  const parsed = createSourceOrganizationSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para organização científica.",
    );
  }
  const input = parsed.data;

  if (input.officialUrl && !validateSafeExternalHttpUrl(input.officialUrl)) {
    throw new AdminServiceError(
      400,
      "INVALID_OFFICIAL_URL",
      "A URL oficial deve ser um endereço público HTTP/HTTPS válido.",
    );
  }
  if (input.guidelinesUrl && !validateSafeExternalHttpUrl(input.guidelinesUrl)) {
    throw new AdminServiceError(
      400,
      "INVALID_GUIDELINES_URL",
      "A URL oficial de diretrizes deve ser um endereço público HTTP/HTTPS válido.",
    );
  }

  const slug = input.slug ?? slugifyOrganization(input.acronym || input.name);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(sourceOrganizations)
        .values({
          slug,
          acronym: input.acronym ?? null,
          name: input.name,
          kind: input.kind,
          scope: input.scope,
          countryCode: input.countryCode ?? null,
          officialUrl: input.officialUrl ?? null,
          guidelinesUrl: input.guidelinesUrl ?? null,
          issn: input.issn ?? null,
          description: input.description ?? null,
          verificationStatus: "pending_verification",
          isActive: true,
        })
        .returning({ id: sourceOrganizations.id, slug: sourceOrganizations.slug });

      if (!created) {
        throw new AdminServiceError(
          500,
          "ORG_CREATE_FAILED",
          "Não foi possível cadastrar a organização científica.",
        );
      }

      if (input.specialtyIds.length > 0 && REVIEWER_ROLES.includes(actor.role)) {
        const uniqueIds = Array.from(new Set(input.specialtyIds));
        await tx
          .insert(sourceOrganizationSpecialties)
          .values(
            uniqueIds.map((specialtyId) => ({
              organizationId: created.id,
              specialtyId,
            })),
          )
          .onConflictDoNothing();
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "organization.created",
        entityType: "source_organization",
        entityId: created.id,
        metadata: {
          slug: created.slug,
          kind: input.kind,
          scope: input.scope,
          specialtyCount: input.specialtyIds.length,
        },
      });

      return created;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

/**
 * Atualiza metadados, especialidades vinculadas ou estado ativo/inativo de uma organizacao.
 * Desativacao preserva integralmente o historico em `source_verification_logs` e `audit_logs`.
 */
export async function updateAdminSourceOrganization(
  actor: AuthenticatedActorContext,
  organizationId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string; readonly isActive: boolean }> {
  assertReviewer(actor);
  const parsed = updateSourceOrganizationSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para atualização.",
    );
  }
  const input = parsed.data;

  if (input.officialUrl && !validateSafeExternalHttpUrl(input.officialUrl)) {
    throw new AdminServiceError(
      400,
      "INVALID_OFFICIAL_URL",
      "A URL oficial deve ser um endereço público HTTP/HTTPS válido.",
    );
  }
  if (input.guidelinesUrl && !validateSafeExternalHttpUrl(input.guidelinesUrl)) {
    throw new AdminServiceError(
      400,
      "INVALID_GUIDELINES_URL",
      "A URL oficial de diretrizes deve ser um endereço público HTTP/HTTPS válido.",
    );
  }

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const patch: Partial<typeof sourceOrganizations.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (input.acronym !== undefined) patch.acronym = input.acronym;
      if (input.name !== undefined) patch.name = input.name;
      if (input.kind !== undefined) patch.kind = input.kind;
      if (input.scope !== undefined) patch.scope = input.scope;
      if (input.countryCode !== undefined) patch.countryCode = input.countryCode;
      if (input.officialUrl !== undefined) patch.officialUrl = input.officialUrl;
      if (input.guidelinesUrl !== undefined)
        patch.guidelinesUrl = input.guidelinesUrl;
      if (input.issn !== undefined) patch.issn = input.issn;
      if (input.description !== undefined) patch.description = input.description;
      if (input.isActive !== undefined) patch.isActive = input.isActive;

      const [updated] = await tx
        .update(sourceOrganizations)
        .set(patch)
        .where(eq(sourceOrganizations.id, organizationId))
        .returning({
          id: sourceOrganizations.id,
          isActive: sourceOrganizations.isActive,
        });

      if (!updated) {
        throw new AdminServiceError(
          404,
          "ORGANIZATION_NOT_FOUND",
          "Organização científica não encontrada.",
        );
      }

      if (input.specialtyIds !== undefined) {
        await tx
          .delete(sourceOrganizationSpecialties)
          .where(
            eq(sourceOrganizationSpecialties.organizationId, organizationId),
          );
        const uniqueIds = Array.from(new Set(input.specialtyIds));
        if (uniqueIds.length > 0) {
          await tx.insert(sourceOrganizationSpecialties).values(
            uniqueIds.map((specialtyId) => ({
              organizationId,
              specialtyId,
            })),
          );
        }
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action:
          input.isActive === false
            ? "organization.deactivated"
            : input.isActive === true
              ? "organization.reactivated"
              : "organization.updated",
        entityType: "source_organization",
        entityId: organizationId,
        metadata: { updatedFields: Object.keys(input) },
      });

      return updated;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

/**
 * Executa verificacao documental HTTP real da URL institucional (e diretrizes, se configurada),
 * grava registro imutavel append-only em `source_verification_logs` e atualiza status/data no banco.
 */
export async function verifyAdminSourceOrganization(
  actor: AuthenticatedActorContext,
  organizationId: string,
  options: RuntimeConnectionOptions & { fetchImpl?: typeof fetch } = {},
): Promise<{
  readonly verificationStatus: SourceVerificationStatus;
  readonly httpStatusCode: number | null;
  readonly lastVerifiedAt: string;
  readonly notes: string;
}> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  const org = await withActorTransaction(
    actor,
    async (tx) => {
      const [row] = await tx
        .select()
        .from(sourceOrganizations)
        .where(eq(sourceOrganizations.id, organizationId))
        .limit(1);
      return row ?? null;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  if (!org) {
    throw new AdminServiceError(
      404,
      "ORGANIZATION_NOT_FOUND",
      "Organização científica não encontrada.",
    );
  }

  let nextStatus: SourceVerificationStatus = "incomplete_metadata";
  let httpStatusCode: number | null = null;
  let notes = "Organização sem URL oficial cadastrada para verificação.";

  if (org.officialUrl) {
    const probe = await verifyExternalDocumentUrl(
      org.officialUrl,
      options.fetchImpl,
    );
    nextStatus = probe.status;
    httpStatusCode = probe.httpStatusCode;
    notes = probe.notes;

    if (org.guidelinesUrl) {
      const guideProbe = await verifyExternalDocumentUrl(
        org.guidelinesUrl,
        options.fetchImpl,
      );
      notes += ` | URL de diretrizes: ${guideProbe.status}${guideProbe.httpStatusCode ? ` (HTTP ${guideProbe.httpStatusCode})` : ""}.`;
    }
  }

  const now = new Date();

  await withActorTransaction(
    actor,
    async (tx) => {
      await tx.insert(sourceVerificationLogs).values({
        organizationId,
        previousStatus: org.verificationStatus,
        newStatus: nextStatus,
        httpStatusCode,
        verificationMethod: "http_probe",
        notes,
        verifiedBy: actor.actorId,
        verifiedAt: now,
      });

      if (REVIEWER_ROLES.includes(actor.role)) {
        await tx
          .update(sourceOrganizations)
          .set({
            verificationStatus: nextStatus,
            httpStatusCode,
            lastVerifiedAt: now,
            updatedAt: now,
          })
          .where(eq(sourceOrganizations.id, organizationId));
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "organization.document_verified",
        entityType: "source_organization",
        entityId: organizationId,
        metadata: { nextStatus, httpStatusCode },
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  return {
    verificationStatus: nextStatus,
    httpStatusCode,
    lastVerifiedAt: now.toISOString(),
    notes,
  };
}

/**
 * Consulta o historico documental imutavel (`source_verification_logs`) de uma organizacao ou fonte.
 */
export async function listVerificationHistory(
  actor: AuthenticatedActorContext,
  target: { readonly organizationId?: string; readonly sourceId?: string },
  options: RuntimeConnectionOptions = {},
): Promise<readonly VerificationLogHistoryItem[]> {
  assertEditorial(actor);
  if (!target.organizationId && !target.sourceId) {
    throw new AdminServiceError(
      400,
      "MISSING_TARGET",
      "Informe organizationId ou sourceId para consultar o histórico documental.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const condition = target.organizationId
        ? eq(sourceVerificationLogs.organizationId, target.organizationId)
        : eq(sourceVerificationLogs.sourceId, target.sourceId!);

      const rows = await tx
        .select()
        .from(sourceVerificationLogs)
        .where(condition)
        .orderBy(desc(sourceVerificationLogs.verifiedAt))
        .limit(50);

      return rows.map((row) => ({
        id: row.id,
        previousStatus:
          (row.previousStatus as SourceVerificationStatus | null) ?? null,
        newStatus: row.newStatus as SourceVerificationStatus,
        httpStatusCode: row.httpStatusCode ?? null,
        verificationMethod: row.verificationMethod,
        notes: row.notes ?? null,
        verifiedBy: row.verifiedBy ?? null,
        verifiedAt: row.verifiedAt.toISOString(),
      }));
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}
