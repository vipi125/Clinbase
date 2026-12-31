import { headers as nextHeaders } from "next/headers";
import type {
  AuthenticatedActorContext,
  AuthenticatedActorRole,
  VerifiedActorContext,
} from "@/db/actor";
import type { PgClientFactory } from "@/db/runtime";
import {
  runWithAuthInstance,
  type ClinbaseAuthRuntimeEnv,
} from "./config";
import {
  resolveActorContextInternal,
  type InternalSessionLookupResult,
} from "./internal/actor-context-core";

export class AuthorizationError extends Error {
  readonly status: 401 | 403;
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";

  constructor(
    status: 401 | 403,
    code: "UNAUTHENTICATED" | "FORBIDDEN",
    message: string,
  ) {
    super(message);
    this.name = "AuthorizationError";
    this.status = status;
    this.code = code;
  }
}

export interface GetActorContextOptions {
  readonly env?: ClinbaseAuthRuntimeEnv;
  readonly localFallbackUrl?: string;
  readonly clientFactory?: PgClientFactory;
}

/**
 * Unico ponto confiavel no servidor para resolver o ActorContext da CLINBASE:
 * 1. Sem cookie de sessao efetivo (`clinbase.session_token` / `__Secure-clinbase.session_token`)
 *    -> retorna ANONYMOUS_ACTOR imediatamente sem abrir conexao ao DB (ignora `__cf_bm`,
 *    `cf_clearance` e cookies de UI).
 * 2. Valida o token de sessao no servidor via Better Auth (`auth.api.getSession`), nunca
 *    confiando em headers, query params ou campos enviados pelo cliente.
 * 3. Consulta `public.profiles (id, role, anonymized_at)` dentro de `withAuthTransaction`
 *    com `SET LOCAL app.auth_subject_id = session.user.id` (role `clinbase_auth` + FORCE RLS).
 * 4. Falha fechado (retorna ANONYMOUS_ACTOR) se o perfil nao existir, estiver anonimizado
 *    (`anonymizedAt !== null`) ou possuir role invalida.
 * 5. Somente apos ambas as verificacoes constroi `VerifiedActorContext` autenticado.
 */
export async function getActorContext(
  requestHeaders: Headers,
  options: GetActorContextOptions = {},
): Promise<VerifiedActorContext> {
  return resolveActorContextInternal(requestHeaders, {
    env: options.env,
    localFallbackUrl: options.localFallbackUrl,
    clientFactory: options.clientFactory,
    resolveSession: async (sanitizedHeaders, runtimeEnv) =>
      runWithAuthInstance(
        async (auth) =>
          (await auth.api.getSession({
            headers: sanitizedHeaders,
          })) as InternalSessionLookupResult | null,
        {
          env: runtimeEnv,
          localFallbackUrl: options.localFallbackUrl,
          clientFactory: options.clientFactory,
          enableNextCookiesPlugin: false,
        },
      ),
  });
}

/**
 * Resolve o ActorContext a partir dos headers da requisicao atual no App Router (Server Components / Server Actions).
 */
export async function getServerActorContext(
  options: GetActorContextOptions = {},
): Promise<VerifiedActorContext> {
  const incomingHeaders = await nextHeaders();
  return getActorContext(incomingHeaders, options);
}

/**
 * Garante que o ator esta autenticado; caso contrario lanca AuthorizationError (401).
 */
export async function requireAuthenticatedActor(
  actorOrHeaders: VerifiedActorContext | Headers,
  options: GetActorContextOptions = {},
): Promise<AuthenticatedActorContext> {
  const actor =
    actorOrHeaders instanceof Headers
      ? await getActorContext(actorOrHeaders, options)
      : actorOrHeaders;

  if (actor.kind !== "authenticated") {
    throw new AuthorizationError(
      401,
      "UNAUTHENTICATED",
      "Autenticação obrigatória para acessar este recurso.",
    );
  }

  return actor;
}

/**
 * Garante que o ator esta autenticado e possui uma das roles permitidas (RBAC server-side).
 * Retorna 401 se anonimo ou 403 se autenticado sem permissao suficiente.
 */
export async function requireActorRole(
  allowedRoles: readonly AuthenticatedActorRole[],
  actorOrHeaders: VerifiedActorContext | Headers,
  options: GetActorContextOptions = {},
): Promise<AuthenticatedActorContext> {
  const actor = await requireAuthenticatedActor(actorOrHeaders, options);

  if (!allowedRoles.includes(actor.role)) {
    throw new AuthorizationError(
      403,
      "FORBIDDEN",
      "Permissão insuficiente para executar esta operação.",
    );
  }

  return actor;
}
