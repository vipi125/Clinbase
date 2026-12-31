import { and, asc, eq, inArray } from "drizzle-orm";
import {
  isDatabaseConnectivityError,
  tryResolveCloudflareAuthEnv,
  updateOwnProfileInputSchema,
  type InterestedModule,
  type ProfessionalCategory,
  type UpdateOwnProfileInput,
} from "@/auth";
import type { AuthenticatedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  withAuthTransaction,
  type CloudflareRuntimeDbEnv,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { authUsers } from "@/db/schema/auth";
import { specialties } from "@/db/schema/clinical";
import { profiles, profileSpecialtyInterests } from "@/db/schema/profiles";
import { tryResolveCloudflareAppEnv } from "@/services/library";

export interface ProfileSpecialtyOption {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly isInitialValidationArea: boolean;
}

export interface AccountProfileCompletion {
  readonly percentage: number;
  readonly completedGroups: number;
  readonly totalGroups: number;
  readonly groups: {
    readonly personal: boolean;
    readonly location: boolean;
    readonly professional: boolean;
    readonly interests: boolean;
  };
}

export interface AccountProfileData {
  readonly id: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly role: AuthenticatedActorContext["role"];
  readonly fullName: string;
  readonly displayName: string | null;
  readonly countryCode: string;
  readonly preferredLanguage: string;
  readonly postalCode: string | null;
  readonly stateUf: string | null;
  readonly cityName: string | null;
  readonly neighborhood: string | null;
  readonly ibgeCityCode: string | null;
  readonly professionalCategory: ProfessionalCategory | null;
  readonly educationInstitution: string | null;
  readonly courseName: string | null;
  readonly educationStage: string | null;
  readonly residencyInstitution: string | null;
  readonly primarySpecialtyId: string | null;
  readonly crmUf: string | null;
  readonly crmNumber: string | null;
  readonly interestSpecialtyIds: readonly string[];
  readonly interestedModules: readonly InterestedModule[];
  readonly themePreference: "system" | "light" | "dark";
  readonly onboardingCompletedAt: string | null;
  readonly completion: AccountProfileCompletion;
}

export interface AccountProfilePayload {
  readonly profile: AccountProfileData;
  readonly specialties: readonly ProfileSpecialtyOption[];
}

export class ProfileValidationError extends Error {
  readonly issues: readonly { readonly path: string; readonly message: string }[];

  constructor(
    message: string,
    issues: readonly { readonly path: string; readonly message: string }[] = [],
  ) {
    super(message);
    this.name = "ProfileValidationError";
    this.issues = issues;
  }
}

export class ProfileDatabaseUnavailableError extends Error {
  constructor(message = "Profile database is temporarily unavailable.") {
    super(message);
    this.name = "ProfileDatabaseUnavailableError";
  }
}

function isUnavailableError(error: unknown): boolean {
  if (
    error instanceof ProfileDatabaseUnavailableError ||
    isDatabaseConnectivityError(error)
  ) {
    return true;
  }
  if (
    error instanceof Error &&
    /Missing Hyperdrive (auth )?binding/i.test(error.message)
  ) {
    return true;
  }
  return false;
}

export function computeProfileCompletion(input: {
  readonly fullName: string;
  readonly countryCode: string;
  readonly postalCode: string | null;
  readonly stateUf: string | null;
  readonly cityName: string | null;
  readonly professionalCategory: ProfessionalCategory | null;
  readonly interestSpecialtyIds: readonly string[];
  readonly interestedModules: readonly InterestedModule[];
}): AccountProfileCompletion {
  const personal = Boolean(
    input.fullName.trim().length >= 2 && input.countryCode.trim().length === 2,
  );
  const location = Boolean(
    input.postalCode || (input.stateUf && input.cityName),
  );
  const professional = Boolean(input.professionalCategory);
  const interests =
    input.interestSpecialtyIds.length > 0 || input.interestedModules.length > 0;

  const flags = [personal, location, professional, interests];
  const completedGroups = flags.filter(Boolean).length;
  const totalGroups = flags.length;
  const percentage = Math.round((completedGroups / totalGroups) * 100);

  return {
    percentage,
    completedGroups,
    totalGroups,
    groups: { personal, location, professional, interests },
  };
}

interface ProfileServiceOptions extends RuntimeConnectionOptions {
  readonly authEnv?: CloudflareRuntimeDbEnv;
  readonly authLocalFallbackUrl?: string;
}

async function resolveCombinedEnv(options: ProfileServiceOptions) {
  const appEnv = options.env ?? (await tryResolveCloudflareAppEnv());
  const authEnv = options.authEnv ?? (await tryResolveCloudflareAuthEnv());
  return {
    appEnv,
    authEnv: { HYPERDRIVE_AUTH: authEnv.HYPERDRIVE_AUTH },
  };
}

export async function getOwnAccountProfile(
  actor: AuthenticatedActorContext,
  options: ProfileServiceOptions = {},
): Promise<AccountProfilePayload | null> {
  const { appEnv, authEnv } = await resolveCombinedEnv(options);

  try {
    const appData = await withActorTransaction(
      actor,
      async (tx) => {
        const profileRows = await tx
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
            ibgeCityCode: profiles.ibgeCityCode,
            interestedModules: profiles.interestedModules,
            onboardingCompletedAt: profiles.onboardingCompletedAt,
            themePreference: profiles.themePreference,
          })
          .from(profiles)
          .where(eq(profiles.id, actor.actorId))
          .limit(1);

        const row = profileRows[0];
        if (!row) {
          return null;
        }

        const interestRows = await tx
          .select({ specialtyId: profileSpecialtyInterests.specialtyId })
          .from(profileSpecialtyInterests)
          .where(eq(profileSpecialtyInterests.profileId, actor.actorId));

        const specialtyRows = await tx
          .select({
            id: specialties.id,
            slug: specialties.slug,
            name: specialties.name,
            isPilot: specialties.isPilot,
          })
          .from(specialties)
          .where(eq(specialties.isActive, true))
          .orderBy(asc(specialties.sortOrder), asc(specialties.name));

        return {
          row,
          interestSpecialtyIds: interestRows.map((item) => item.specialtyId),
          specialties: specialtyRows.map((sp) => ({
            id: sp.id,
            slug: sp.slug,
            name: sp.name,
            isInitialValidationArea: sp.isPilot,
          })),
        };
      },
      {
        env: appEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );

    if (!appData) {
      return null;
    }

    // Le e-mail e status de verificacao exclusivamente do titular autenticado
    let authInfo: { email: string | null; emailVerified: boolean } = {
      email: null,
      emailVerified: false,
    };
    try {
      const authRow = await withAuthTransaction(
        async (tx) => {
          const rows = await tx
            .select({
              email: authUsers.email,
              emailVerified: authUsers.emailVerified,
            })
            .from(authUsers)
            .where(eq(authUsers.id, actor.actorId))
            .limit(1);
          return rows[0] ?? null;
        },
        {
          env: authEnv,
          localFallbackUrl: options.authLocalFallbackUrl,
          clientFactory: options.clientFactory,
          authSubjectId: actor.actorId,
        },
      );
      if (authRow) {
        authInfo = {
          email: authRow.email,
          emailVerified: Boolean(authRow.emailVerified),
        };
      }
    } catch {
      // Nao derruba leitura do perfil caso consulta secundaria falhe em ambiente de teste
    }

    const { row, interestSpecialtyIds, specialties: specialtyOptions } = appData;
    const interestedModules = (row.interestedModules ?? []) as InterestedModule[];
    const countryCode = (row.countryCode ?? "BR").trim();
    const stateUf = row.stateUf ? row.stateUf.trim() : null;
    const crmUf = row.crmUf ? row.crmUf.trim() : null;

    const completion = computeProfileCompletion({
      fullName: row.fullName,
      countryCode,
      postalCode: row.postalCode ?? null,
      stateUf,
      cityName: row.cityName ?? null,
      professionalCategory: row.professionalCategory ?? null,
      interestSpecialtyIds,
      interestedModules,
    });

    return {
      profile: {
        id: row.id,
        email: authInfo.email,
        emailVerified: authInfo.emailVerified,
        role: actor.role,
        fullName: row.fullName,
        displayName: row.displayName ?? null,
        countryCode,
        preferredLanguage: row.preferredLanguage ?? "pt-BR",
        postalCode: row.postalCode ?? null,
        stateUf,
        cityName: row.cityName ?? null,
        neighborhood: row.neighborhood ?? null,
        ibgeCityCode: row.ibgeCityCode ?? null,
        professionalCategory: row.professionalCategory ?? null,
        educationInstitution: row.educationInstitution ?? null,
        courseName: row.courseName ?? null,
        educationStage: row.educationStage ?? null,
        residencyInstitution: row.residencyInstitution ?? null,
        primarySpecialtyId: row.primarySpecialtyId ?? null,
        crmUf,
        crmNumber: row.crmNumber ?? null,
        interestSpecialtyIds,
        interestedModules,
        themePreference: row.themePreference,
        onboardingCompletedAt: row.onboardingCompletedAt
          ? row.onboardingCompletedAt.toISOString()
          : null,
        completion,
      },
      specialties: specialtyOptions,
    };
  } catch (error) {
    if (isUnavailableError(error)) {
      throw new ProfileDatabaseUnavailableError();
    }
    throw error;
  }
}

export async function updateOwnAccountProfile(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: ProfileServiceOptions = {},
): Promise<AccountProfilePayload> {
  const parsed = updateOwnProfileInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ProfileValidationError(
      "Dados de perfil inválidos.",
      parsed.error.issues.map((issue) => ({
        path: issue.path.join(".") || "body",
        message: issue.message,
      })),
    );
  }

  const input: UpdateOwnProfileInput = parsed.data;
  const { appEnv } = await resolveCombinedEnv(options);

  try {
    await withActorTransaction(
      actor,
      async (tx) => {
        // 1. Validar integridade referencial das especialidades informadas
        const specialtyIdsToCheck = new Set<string>();
        if (input.primarySpecialtyId) {
          specialtyIdsToCheck.add(input.primarySpecialtyId);
        }
        if (input.interestSpecialtyIds) {
          for (const id of input.interestSpecialtyIds) {
            specialtyIdsToCheck.add(id);
          }
        }

        if (specialtyIdsToCheck.size > 0) {
          const validRows = await tx
            .select({ id: specialties.id })
            .from(specialties)
            .where(
              and(
                inArray(specialties.id, Array.from(specialtyIdsToCheck)),
                eq(specialties.isActive, true),
              ),
            );
          const validSet = new Set(validRows.map((r) => r.id));
          for (const requestedId of specialtyIdsToCheck) {
            if (!validSet.has(requestedId)) {
              throw new ProfileValidationError(
                "Uma ou mais especialidades selecionadas não existem ou estão inativas.",
                [
                  {
                    path:
                      requestedId === input.primarySpecialtyId
                        ? "primarySpecialtyId"
                        : "interestSpecialtyIds",
                    message: "Especialidade não encontrada na base ativa.",
                  },
                ],
              );
            }
          }
        }

        // 2. Montar atualizacao parcial segura apenas dos campos enviados
        const updateSet: Record<string, unknown> = {};
        if (input.fullName !== undefined) updateSet.fullName = input.fullName;
        if (input.displayName !== undefined)
          updateSet.displayName = input.displayName;
        if (input.countryCode !== undefined)
          updateSet.countryCode = input.countryCode;
        if (input.preferredLanguage !== undefined)
          updateSet.preferredLanguage = input.preferredLanguage;
        if (input.postalCode !== undefined)
          updateSet.postalCode = input.postalCode;
        if (input.stateUf !== undefined) updateSet.stateUf = input.stateUf;
        if (input.cityName !== undefined) updateSet.cityName = input.cityName;
        if (input.neighborhood !== undefined)
          updateSet.neighborhood = input.neighborhood;
        if (input.ibgeCityCode !== undefined)
          updateSet.ibgeCityCode = input.ibgeCityCode;
        if (input.professionalCategory !== undefined) {
          updateSet.professionalCategory = input.professionalCategory;
          // Se trocou para categoria nao-medica e nao enviou CRM, limpa CRM antigo automaticamente
          if (
            input.professionalCategory &&
            !["physician", "resident", "specialist_physician"].includes(
              input.professionalCategory,
            )
          ) {
            updateSet.crmUf = null;
            updateSet.crmNumber = null;
          }
        }
        if (input.educationInstitution !== undefined)
          updateSet.educationInstitution = input.educationInstitution;
        if (input.courseName !== undefined)
          updateSet.courseName = input.courseName;
        if (input.educationStage !== undefined)
          updateSet.educationStage = input.educationStage;
        if (input.residencyInstitution !== undefined)
          updateSet.residencyInstitution = input.residencyInstitution;
        if (input.primarySpecialtyId !== undefined)
          updateSet.primarySpecialtyId = input.primarySpecialtyId;
        if (input.crmUf !== undefined) updateSet.crmUf = input.crmUf;
        if (input.crmNumber !== undefined) updateSet.crmNumber = input.crmNumber;
        if (input.specialtyInterest !== undefined)
          updateSet.specialtyInterest = input.specialtyInterest;
        if (input.interestedModules !== undefined)
          updateSet.interestedModules = input.interestedModules;
        if (input.themePreference !== undefined)
          updateSet.themePreference = input.themePreference;
        if (input.completeOnboarding === true) {
          updateSet.onboardingCompletedAt = new Date();
        }

        if (Object.keys(updateSet).length > 0) {
          await tx
            .update(profiles)
            .set(updateSet)
            .where(eq(profiles.id, actor.actorId));
        }

        // 3. Sincronizar tabela associativa de interesses em especialidades na mesma transacao
        if (input.interestSpecialtyIds !== undefined) {
          await tx
            .delete(profileSpecialtyInterests)
            .where(eq(profileSpecialtyInterests.profileId, actor.actorId));

          if (input.interestSpecialtyIds.length > 0) {
            await tx.insert(profileSpecialtyInterests).values(
              input.interestSpecialtyIds.map((specialtyId) => ({
                profileId: actor.actorId,
                specialtyId,
              })),
            );
          }
        }
      },
      {
        env: appEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );
  } catch (error) {
    if (error instanceof ProfileValidationError) {
      throw error;
    }
    if (isUnavailableError(error)) {
      throw new ProfileDatabaseUnavailableError();
    }
    throw error;
  }

  const updated = await getOwnAccountProfile(actor, options);
  if (!updated) {
    throw new ProfileDatabaseUnavailableError("Updated profile could not be loaded.");
  }
  return updated;
}
