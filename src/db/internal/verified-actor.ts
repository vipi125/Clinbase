export const DATABASE_ACTOR_ROLES = [
  "anon",
  "reader",
  "editor",
  "clinical_reviewer",
  "admin",
] as const;

export type DatabaseActorRole = (typeof DATABASE_ACTOR_ROLES)[number];

export type AuthenticatedActorRole = Exclude<DatabaseActorRole, "anon">;

/**
 * Symbol privado interno (nao exportado) usado como barreira de engenharia contra
 * construcao acidental de ActorContext autenticado fora de `getActorContext()`.
 *
 * NOTA DE SEGURANCA: este Symbol + restricao ESLint NAO substituem autenticacao real.
 * A confiabilidade do ator continua dependendo integralmente de `getActorContext()`
 * validar a sessao Better Auth e consultar `public.profiles.role` no PostgreSQL (Bloco 1.2.3).
 */
const VERIFIED_ACTOR_BRAND: unique symbol = Symbol(
  "clinbase.verifiedActorContext",
);

export interface AnonymousActorContext {
  readonly [VERIFIED_ACTOR_BRAND]: true;
  readonly kind: "anonymous";
  readonly actorId: null;
  readonly role: "anon";
}

export interface AuthenticatedActorContext {
  readonly [VERIFIED_ACTOR_BRAND]: true;
  readonly kind: "authenticated";
  readonly actorId: string;
  readonly role: AuthenticatedActorRole;
}

export interface SystemMonitorActorContext {
  readonly [VERIFIED_ACTOR_BRAND]: true;
  readonly kind: "system_monitor";
  readonly actorId: null;
  readonly role: "system_monitor";
}

export type VerifiedActorContext =
  | AnonymousActorContext
  | AuthenticatedActorContext;

export type RuntimeActorContext =
  | VerifiedActorContext
  | SystemMonitorActorContext;

export const ANONYMOUS_ACTOR: AnonymousActorContext = Object.freeze({
  [VERIFIED_ACTOR_BRAND]: true as const,
  kind: "anonymous" as const,
  actorId: null,
  role: "anon" as const,
});

/**
 * Ator de sistema dedicado para execucao agendada de monitoramento cientifico
 * (Cloudflare Cron Triggers). Nunca reutiliza identidade humana; submetido a
 * politicas RLS estritas de leitura de catalogo + escrita restrita em runs/events.
 */
export function createSystemMonitorActorContext(): SystemMonitorActorContext {
  return Object.freeze({
    [VERIFIED_ACTOR_BRAND]: true as const,
    kind: "system_monitor" as const,
    actorId: null,
    role: "system_monitor" as const,
  });
}

export function isValidDatabaseActorRole(
  value: string,
): value is DatabaseActorRole {
  return (DATABASE_ACTOR_ROLES as readonly string[]).includes(value);
}

export function hasVerifiedActorBrand(value: unknown): boolean {
  if (!value || typeof value !== "object") {
    return false;
  }
  return (
    (value as { [VERIFIED_ACTOR_BRAND]?: unknown })[VERIFIED_ACTOR_BRAND] ===
    true
  );
}

/**
 * MODULO INTERNO RESTRITO (protegido por ESLint `no-restricted-imports`).
 * Uso exclusivo do resolvedor de sessao no servidor (`src/auth/**` — `getActorContext()`
 * no Bloco 1.2.3) apos validar cookie Better Auth no PostgreSQL e ler `public.profiles.role`.
 * PROIBIDO importar em Route Handlers, Server Actions ou servicos comuns.
 */
export function createServerVerifiedActorContext(input: {
  readonly actorId: string;
  readonly role: AuthenticatedActorRole;
}): AuthenticatedActorContext {
  const actorId = input.actorId?.trim();
  if (!actorId) {
    throw new Error(
      "Server-verified ActorContext requires a non-empty actorId.",
    );
  }

  if (
    !isValidDatabaseActorRole(input.role) ||
    (input.role as string) === "anon"
  ) {
    throw new Error(
      `Invalid authenticated database actor role: ${String(input.role)}`,
    );
  }

  return Object.freeze({
    [VERIFIED_ACTOR_BRAND]: true as const,
    kind: "authenticated" as const,
    actorId,
    role: input.role,
  });
}
