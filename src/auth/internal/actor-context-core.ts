import { eq } from "drizzle-orm";
import {
  ANONYMOUS_ACTOR,
  isValidDatabaseActorRole,
  type AuthenticatedActorRole,
  type VerifiedActorContext,
} from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import {
  withAuthTransaction,
  type PgClientFactory,
} from "@/db/runtime";
import { profiles } from "@/db/schema/profiles";
import {
  AuthDatabaseUnavailableError,
  getExpectedSessionCookieNames,
  isDatabaseConnectivityError,
  tryResolveCloudflareAuthEnv,
  type ClinbaseAuthRuntimeEnv,
} from "../config";

export interface InternalSessionLookupResult {
  readonly user: {
    readonly id: string;
    readonly email?: string;
    readonly name?: string;
  };
  readonly session: {
    readonly id: string;
    readonly expiresAt?: Date | string;
  };
}

export interface InternalResolveActorContextOptions {
  readonly env?: ClinbaseAuthRuntimeEnv;
  readonly localFallbackUrl?: string;
  readonly clientFactory?: PgClientFactory;
  readonly isProduction?: boolean;
  readonly resolveSession: (
    sanitizedHeaders: Headers,
    runtimeEnv: ClinbaseAuthRuntimeEnv,
  ) => Promise<InternalSessionLookupResult | null>;
}

/**
 * Constroi um Headers enxuto contendo APENAS os cabecalhos necessarios para
 * validacao de sessao pelo Better Auth (cookie / origin / host / user-agent / cf-connecting-ip).
 * Ignora explicitamente quaisquer cabecalhos forjaveis pelo cliente (x-actor-role, x-user-role, x-actor-id).
 */
export function buildSanitizedSessionHeaders(incoming: Headers): Headers {
  const sanitized = new Headers();
  const allowedHeaderNames = [
    "cookie",
    "origin",
    "host",
    "user-agent",
    "cf-connecting-ip",
  ] as const;

  for (const name of allowedHeaderNames) {
    const value = incoming.get(name);
    if (value) {
      sanitized.set(name, value);
    }
  }

  return sanitized;
}

/**
 * Detecta especificamente a presenca do cookie de sessao efetivo configurado no Better Auth
 * (`clinbase.session_token` / `__Secure-clinbase.session_token`), ignorando cookies alheios
 * (ex.: `__cf_bm`, `cf_clearance`, preferencias de tema/UI) e cookies com valor vazio.
 */
export function hasEffectiveSessionCookie(
  incoming: Headers,
  isProduction?: boolean,
): boolean {
  const rawCookieHeader = incoming.get("cookie");
  if (!rawCookieHeader) {
    return false;
  }

  const expectedNames = new Set(getExpectedSessionCookieNames(isProduction));
  const pairs = rawCookieHeader.split(";");

  for (const pair of pairs) {
    const separatorIndex = pair.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const name = pair.slice(0, separatorIndex).trim();
    const value = pair.slice(separatorIndex + 1).trim();
    if (expectedNames.has(name) && value.length > 0) {
      return true;
    }
  }

  return false;
}

/**
 * MODULO INTERNO RESTRITO (protegido por ESLint `no-restricted-imports`).
 * Uso exclusivo de `src/auth/actor-context.ts` e testes unitarios controlados.
 * A API publica `getActorContext()` NAO expoe `resolveSession`.
 */
export async function resolveActorContextInternal(
  requestHeaders: Headers,
  options: InternalResolveActorContextOptions,
): Promise<VerifiedActorContext> {
  if (!hasEffectiveSessionCookie(requestHeaders, options.isProduction)) {
    return ANONYMOUS_ACTOR;
  }

  const sanitizedHeaders = buildSanitizedSessionHeaders(requestHeaders);
  const runtimeEnv =
    options.env ?? (await tryResolveCloudflareAuthEnv());

  const sessionResult = await options.resolveSession(
    sanitizedHeaders,
    runtimeEnv,
  );

  const subjectId = sessionResult?.user?.id?.trim();
  if (!subjectId) {
    return ANONYMOUS_ACTOR;
  }

  let profileRow: {
    id: string;
    role: string;
    anonymizedAt: Date | null;
  } | null;

  try {
    profileRow = await withAuthTransaction(
      async (tx) => {
        const rows = await tx
          .select({
            id: profiles.id,
            role: profiles.role,
            anonymizedAt: profiles.anonymizedAt,
          })
          .from(profiles)
          .where(eq(profiles.id, subjectId))
          .limit(1);

        return rows[0] ?? null;
      },
      {
        env: { HYPERDRIVE_AUTH: runtimeEnv.HYPERDRIVE_AUTH },
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
        authSubjectId: subjectId,
      },
    );
  } catch (error) {
    if (
      isDatabaseConnectivityError(error) ||
      (error instanceof Error &&
        /Missing Hyperdrive auth binding/i.test(error.message))
    ) {
      throw new AuthDatabaseUnavailableError(
        "Auth database unavailable while loading user profile.",
      );
    }
    throw error;
  }

  if (!profileRow || profileRow.anonymizedAt !== null) {
    return ANONYMOUS_ACTOR;
  }

  if (
    typeof profileRow.role !== "string" ||
    !isValidDatabaseActorRole(profileRow.role) ||
    (profileRow.role as string) === "anon"
  ) {
    return ANONYMOUS_ACTOR;
  }

  return createServerVerifiedActorContext({
    actorId: profileRow.id,
    role: profileRow.role as AuthenticatedActorRole,
  });
}
