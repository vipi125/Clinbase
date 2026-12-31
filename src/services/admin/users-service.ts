import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { ProfessionalCategory } from "@/auth";
import type {
  AuthenticatedActorContext,
  AuthenticatedActorRole,
} from "@/db/actor";
import {
  withActorTransaction,
  withAuthTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { authSessions, authUsers } from "@/db/schema/auth";
import { specialties } from "@/db/schema/clinical";
import { auditLogs } from "@/db/schema/governance";
import { profiles, profileSpecialtyInterests } from "@/db/schema/profiles";
import {
  AdminServiceError,
  resolveAdminRuntimeEnv,
} from "./guard";
import { updateUserRoleSchema } from "./schemas";

export interface AdminUsersSummaryStats {
  readonly totalUsers: number;
  readonly verifiedEmails: number;
  readonly pendingEmails: number;
  readonly recentSignups7d: number;
  readonly byRole: Readonly<Record<AuthenticatedActorRole, number>>;
}

export interface AdminUserListItem {
  readonly id: string;
  readonly fullName: string;
  readonly displayName: string | null;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly role: AuthenticatedActorRole;
  readonly professionalCategory: ProfessionalCategory | null;
  readonly stateUf: string | null;
  readonly cityName: string | null;
  readonly specialtyInterests: readonly string[];
  readonly createdAt: string;
  readonly lastAccessAt: string | null;
  readonly anonymizedAt: string | null;
}

export interface AdminUsersListResult {
  readonly stats: AdminUsersSummaryStats;
  readonly users: readonly AdminUserListItem[];
}

export interface AdminUserDetailData {
  readonly user: {
    readonly id: string;
    readonly fullName: string;
    readonly displayName: string | null;
    readonly email: string | null;
    readonly emailVerified: boolean;
    readonly role: AuthenticatedActorRole;
    readonly countryCode: string;
    readonly preferredLanguage: string;
    readonly professionalCategory: ProfessionalCategory | null;
    readonly educationInstitution: string | null;
    readonly courseName: string | null;
    readonly educationStage: string | null;
    readonly residencyInstitution: string | null;
    readonly primarySpecialtyName: string | null;
    readonly crmUf: string | null;
    readonly crmNumber: string | null;
    readonly postalCode: string | null;
    readonly stateUf: string | null;
    readonly cityName: string | null;
    readonly neighborhood: string | null;
    readonly interestedModules: readonly string[];
    readonly specialtyInterests: readonly string[];
    readonly onboardingCompletedAt: string | null;
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly lastAccessAt: string | null;
    readonly anonymizedAt: string | null;
  };
  readonly recentAudit: readonly {
    readonly id: string;
    readonly action: string;
    readonly actorId: string | null;
    readonly createdAt: string;
    readonly metadata: Record<string, unknown>;
  }[];
}

export interface ListAdminUsersFilters {
  readonly query?: string;
  readonly role?: AuthenticatedActorRole;
  readonly professionalCategory?: string;
  readonly emailVerified?: "verified" | "pending";
  readonly stateUf?: string;
}

function assertAdminOnly(actor: AuthenticatedActorContext): void {
  if (actor.role !== "admin") {
    throw new AdminServiceError(
      403,
      "ADMIN_ONLY",
      "O painel administrativo de usuários é restrito exclusivamente a administradores.",
    );
  }
}

/**
 * Lista usuarios da CLINBASE exclusivamente para `admin`:
 * - Perfis e interesses lidos via `withActorTransaction(admin)` (`clinbase_app` + `FORCE RLS`).
 * - Metadados minimos nao-sensiveis (`email`, `email_verified`, `MAX(session.created_at)`)
 *   lidos via `withAuthTransaction()` (`clinbase_auth`) — JAMAIS acessando `auth_accounts`,
 *   `password_hash`, `auth_verifications` ou `auth_sessions.token`.
 */
export async function listAdminUsers(
  actor: AuthenticatedActorContext,
  filters: ListAdminUsersFilters = {},
  options: RuntimeConnectionOptions = {},
): Promise<AdminUsersListResult> {
  assertAdminOnly(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  const { profileRows, interestsByProfile } = await withActorTransaction(
    actor,
    async (tx) => {
      const pRows = await tx
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          displayName: profiles.displayName,
          role: profiles.role,
          professionalCategory: profiles.professionalCategory,
          stateUf: profiles.stateUf,
          cityName: profiles.cityName,
          createdAt: profiles.createdAt,
          anonymizedAt: profiles.anonymizedAt,
        })
        .from(profiles)
        .orderBy(desc(profiles.createdAt))
        .limit(500);

      const profileIds = pRows.map((p) => p.id);
      const interestRows =
        profileIds.length > 0
          ? await tx
              .select({
                profileId: profileSpecialtyInterests.profileId,
                specialtyName: specialties.name,
              })
              .from(profileSpecialtyInterests)
              .innerJoin(
                specialties,
                eq(profileSpecialtyInterests.specialtyId, specialties.id),
              )
              .where(inArray(profileSpecialtyInterests.profileId, profileIds))
              .orderBy(asc(specialties.name))
          : [];

      const byProfile = new Map<string, string[]>();
      for (const row of interestRows) {
        const list = byProfile.get(row.profileId) ?? [];
        list.push(row.specialtyName);
        byProfile.set(row.profileId, list);
      }

      return { profileRows: pRows, interestsByProfile: byProfile };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  // Busca somente campos estritamente necessarios de auth (zero senhas, zero tokens)
  const profileIds = profileRows.map((p) => p.id);
  const authMap = new Map<
    string,
    { email: string; emailVerified: boolean; lastAccessAt: string | null }
  >();

  if (profileIds.length > 0) {
    await withAuthTransaction(
      async (authTx) => {
        const authUserRows = await authTx
          .select({
            id: authUsers.id,
            email: authUsers.email,
            emailVerified: authUsers.emailVerified,
          })
          .from(authUsers)
          .where(inArray(authUsers.id, profileIds));

        const sessionRows = await authTx
          .select({
            userId: authSessions.userId,
            lastAccessAt: sql<Date | null>`max(${authSessions.createdAt})`,
          })
          .from(authSessions)
          .where(inArray(authSessions.userId, profileIds))
          .groupBy(authSessions.userId);

        const lastAccessMap = new Map<string, string | null>();
        for (const s of sessionRows) {
          const dt =
            s.lastAccessAt instanceof Date
              ? s.lastAccessAt
              : s.lastAccessAt
                ? new Date(s.lastAccessAt)
                : null;
          lastAccessMap.set(
            s.userId,
            dt && !Number.isNaN(dt.getTime()) ? dt.toISOString() : null,
          );
        }

        for (const u of authUserRows) {
          authMap.set(u.id, {
            email: u.email,
            emailVerified: Boolean(u.emailVerified),
            lastAccessAt: lastAccessMap.get(u.id) ?? null,
          });
        }
      },
      {
        env: runtimeEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );
  }

  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const byRole: Record<AuthenticatedActorRole, number> = {
    reader: 0,
    editor: 0,
    clinical_reviewer: 0,
    admin: 0,
  };

  let verifiedEmails = 0;
  let pendingEmails = 0;
  let recentSignups7d = 0;

  const allUsers: AdminUserListItem[] = profileRows.map((p) => {
    const authInfo = authMap.get(p.id);
    const verified = authInfo?.emailVerified ?? false;
    if (verified) verifiedEmails += 1;
    else pendingEmails += 1;

    if (p.createdAt.getTime() >= sevenDaysAgoMs) {
      recentSignups7d += 1;
    }

    const role = p.role as AuthenticatedActorRole;
    if (role in byRole) {
      byRole[role] += 1;
    }

    return {
      id: p.id,
      fullName: p.fullName,
      displayName: p.displayName ?? null,
      email: authInfo?.email ?? null,
      emailVerified: verified,
      role,
      professionalCategory:
        (p.professionalCategory as ProfessionalCategory | null) ?? null,
      stateUf: p.stateUf ?? null,
      cityName: p.cityName ?? null,
      specialtyInterests: interestsByProfile.get(p.id) ?? [],
      createdAt: p.createdAt.toISOString(),
      lastAccessAt: authInfo?.lastAccessAt ?? null,
      anonymizedAt: p.anonymizedAt ? p.anonymizedAt.toISOString() : null,
    };
  });

  const normalizedQuery = filters.query?.trim().toLowerCase() ?? "";
  const normalizedUf = filters.stateUf?.trim().toUpperCase() ?? "";

  const filteredUsers = allUsers.filter((u) => {
    if (filters.role && u.role !== filters.role) return false;
    if (
      filters.professionalCategory &&
      u.professionalCategory !== filters.professionalCategory
    ) {
      return false;
    }
    if (filters.emailVerified === "verified" && !u.emailVerified) return false;
    if (filters.emailVerified === "pending" && u.emailVerified) return false;
    if (normalizedUf && (u.stateUf ?? "").toUpperCase() !== normalizedUf) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = [
        u.fullName,
        u.displayName ?? "",
        u.email ?? "",
        u.cityName ?? "",
        u.stateUf ?? "",
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });

  return {
    stats: {
      totalUsers: allUsers.length,
      verifiedEmails,
      pendingEmails,
      recentSignups7d,
      byRole,
    },
    users: filteredUsers,
  };
}

export async function getAdminUserDetail(
  actor: AuthenticatedActorContext,
  userId: string,
  options: RuntimeConnectionOptions = {},
): Promise<AdminUserDetailData | null> {
  assertAdminOnly(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  const profileData = await withActorTransaction(
    actor,
    async (tx) => {
      const [row] = await tx
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
          displayName: profiles.displayName,
          countryCode: profiles.countryCode,
          preferredLanguage: profiles.preferredLanguage,
          role: profiles.role,
          professionalCategory: profiles.professionalCategory,
          educationInstitution: profiles.educationInstitution,
          courseName: profiles.courseName,
          educationStage: profiles.educationStage,
          residencyInstitution: profiles.residencyInstitution,
          primarySpecialtyId: profiles.primarySpecialtyId,
          crmUf: profiles.crmUf,
          crmNumber: profiles.crmNumber,
          postalCode: profiles.postalCode,
          stateUf: profiles.stateUf,
          cityName: profiles.cityName,
          neighborhood: profiles.neighborhood,
          interestedModules: profiles.interestedModules,
          onboardingCompletedAt: profiles.onboardingCompletedAt,
          createdAt: profiles.createdAt,
          updatedAt: profiles.updatedAt,
          anonymizedAt: profiles.anonymizedAt,
        })
        .from(profiles)
        .where(eq(profiles.id, userId))
        .limit(1);

      if (!row) return null;

      let primarySpecialtyName: string | null = null;
      if (row.primarySpecialtyId) {
        const [sp] = await tx
          .select({ name: specialties.name })
          .from(specialties)
          .where(eq(specialties.id, row.primarySpecialtyId))
          .limit(1);
        primarySpecialtyName = sp?.name ?? null;
      }

      const interestRows = await tx
        .select({ name: specialties.name })
        .from(profileSpecialtyInterests)
        .innerJoin(
          specialties,
          eq(profileSpecialtyInterests.specialtyId, specialties.id),
        )
        .where(eq(profileSpecialtyInterests.profileId, userId))
        .orderBy(asc(specialties.name));

      const recentAuditRows = await tx
        .select({
          id: auditLogs.id,
          action: auditLogs.action,
          actorId: auditLogs.actorId,
          createdAt: auditLogs.createdAt,
          metadata: auditLogs.metadata,
        })
        .from(auditLogs)
        .where(
          and(eq(auditLogs.entityType, "profile"), eq(auditLogs.entityId, userId)),
        )
        .orderBy(desc(auditLogs.createdAt))
        .limit(15);

      return {
        row,
        primarySpecialtyName,
        specialtyInterests: interestRows.map((i) => i.name),
        recentAudit: recentAuditRows.map((a) => ({
          id: a.id,
          action: a.action,
          actorId: a.actorId ?? null,
          createdAt: a.createdAt.toISOString(),
          metadata: a.metadata ?? {},
        })),
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  if (!profileData) return null;

  let email: string | null = null;
  let emailVerified = false;
  let lastAccessAt: string | null = null;

  await withAuthTransaction(
    async (authTx) => {
      const [authUser] = await authTx
        .select({
          email: authUsers.email,
          emailVerified: authUsers.emailVerified,
        })
        .from(authUsers)
        .where(eq(authUsers.id, userId))
        .limit(1);

      if (authUser) {
        email = authUser.email;
        emailVerified = Boolean(authUser.emailVerified);
      }

      const [sessionRow] = await authTx
        .select({
          lastAccessAt: sql<Date | null>`max(${authSessions.createdAt})`,
        })
        .from(authSessions)
        .where(eq(authSessions.userId, userId));

      const dt =
        sessionRow?.lastAccessAt instanceof Date
          ? sessionRow.lastAccessAt
          : sessionRow?.lastAccessAt
            ? new Date(sessionRow.lastAccessAt)
            : null;
      lastAccessAt = dt && !Number.isNaN(dt.getTime()) ? dt.toISOString() : null;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  const r = profileData.row;
  return {
    user: {
      id: r.id,
      fullName: r.fullName,
      displayName: r.displayName ?? null,
      email,
      emailVerified,
      role: r.role as AuthenticatedActorRole,
      countryCode: r.countryCode,
      preferredLanguage: r.preferredLanguage,
      professionalCategory:
        (r.professionalCategory as ProfessionalCategory | null) ?? null,
      educationInstitution: r.educationInstitution ?? null,
      courseName: r.courseName ?? null,
      educationStage: r.educationStage ?? null,
      residencyInstitution: r.residencyInstitution ?? null,
      primarySpecialtyName: profileData.primarySpecialtyName,
      crmUf: r.crmUf ?? null,
      crmNumber: r.crmNumber ?? null,
      postalCode: r.postalCode ?? null,
      stateUf: r.stateUf ?? null,
      cityName: r.cityName ?? null,
      neighborhood: r.neighborhood ?? null,
      interestedModules: Array.isArray(r.interestedModules)
        ? r.interestedModules
        : [],
      specialtyInterests: profileData.specialtyInterests,
      onboardingCompletedAt: r.onboardingCompletedAt
        ? r.onboardingCompletedAt.toISOString()
        : null,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
      lastAccessAt,
      anonymizedAt: r.anonymizedAt ? r.anonymizedAt.toISOString() : null,
    },
    recentAudit: profileData.recentAudit,
  };
}

/**
 * Altera o papel (`profiles.role`) de um usuario exclusivamente como `admin`.
 * Protegido em dupla camada: RBAC server-side + trigger `trg_profiles_verify_last_admin_after_update`
 * (impede rebaixamento do ultimo administrador ativo) + registro imutavel em `audit_logs`.
 */
export async function updateAdminUserRole(
  actor: AuthenticatedActorContext,
  targetUserId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly userId: string;
  readonly previousRole: AuthenticatedActorRole;
  readonly newRole: AuthenticatedActorRole;
}> {
  assertAdminOnly(actor);
  const parsed = updateUserRoleSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para alteração de papel.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [existing] = await tx
        .select({
          id: profiles.id,
          role: profiles.role,
          anonymizedAt: profiles.anonymizedAt,
        })
        .from(profiles)
        .where(eq(profiles.id, targetUserId))
        .limit(1);

      if (!existing) {
        throw new AdminServiceError(404, "USER_NOT_FOUND", "Usuário não encontrado.");
      }

      if (existing.anonymizedAt) {
        throw new AdminServiceError(
          409,
          "USER_ANONYMIZED",
          "Não é possível alterar o papel de uma conta anonimizada.",
        );
      }

      const previousRole = existing.role as AuthenticatedActorRole;
      const newRole = parsed.data.role;

      if (previousRole === newRole) {
        return { userId: targetUserId, previousRole, newRole };
      }

      await tx
        .update(profiles)
        .set({ role: newRole })
        .where(eq(profiles.id, targetUserId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "user.role_updated",
        entityType: "profile",
        entityId: targetUserId,
        metadata: {
          previousRole,
          newRole,
          justification: parsed.data.justification,
        },
      });

      return { userId: targetUserId, previousRole, newRole };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}
