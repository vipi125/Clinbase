import {
  ANONYMOUS_ACTOR,
  DATABASE_ACTOR_ROLES,
  hasVerifiedActorBrand,
  isValidDatabaseActorRole,
  type AnonymousActorContext,
  type AuthenticatedActorContext,
  type AuthenticatedActorRole,
  type DatabaseActorRole,
  type RuntimeActorContext,
  type SystemMonitorActorContext,
  type VerifiedActorContext,
} from "./internal/verified-actor";

export {
  ANONYMOUS_ACTOR,
  DATABASE_ACTOR_ROLES,
  isValidDatabaseActorRole,
  type AnonymousActorContext,
  type AuthenticatedActorContext,
  type AuthenticatedActorRole,
  type DatabaseActorRole,
  type RuntimeActorContext,
  type SystemMonitorActorContext,
  type VerifiedActorContext,
};

export type ActorContext = VerifiedActorContext;

/**
 * Valida a origem verificada (brand privado do modulo interno) e a integridade estrutural
 * do ActorContext antes de injetar app.actor_id e app.actor_role via set_config(..., true).
 *
 * IMPORTANTE: `createServerVerifiedActorContext` NAO e exportada por este modulo nem por
 * `src/db/index.ts`; seu uso e restrito a `src/auth/**` (`getActorContext()` no Bloco 1.2.3).
 */
export function assertValidActorContext(
  actor: unknown,
): asserts actor is RuntimeActorContext {
  if (!actor || typeof actor !== "object") {
    throw new Error("ActorContext must be a verified non-null object.");
  }

  if (!hasVerifiedActorBrand(actor)) {
    throw new Error(
      "Unverified ActorContext rejected: use ANONYMOUS_ACTOR or server-side getActorContext().",
    );
  }

  const candidate = actor as Partial<RuntimeActorContext>;

  if (candidate.kind === "system_monitor") {
    if (candidate.role !== "system_monitor" || candidate.actorId !== null) {
      throw new Error(
        "SystemMonitor ActorContext must have role='system_monitor' and actorId=null.",
      );
    }
    return;
  }

  if (
    typeof candidate.role !== "string" ||
    !isValidDatabaseActorRole(candidate.role)
  ) {
    throw new Error(`Invalid database actor role: ${String(candidate.role)}`);
  }

  if (candidate.kind === "anonymous") {
    if (candidate.role !== "anon" || candidate.actorId !== null) {
      throw new Error(
        "Anonymous ActorContext must have role='anon' and actorId=null.",
      );
    }
    return;
  }

  if (candidate.kind !== "authenticated") {
    throw new Error(`Invalid ActorContext kind: ${String(candidate.kind)}`);
  }

  if ((candidate.role as string) === "anon") {
    throw new Error("Authenticated ActorContext cannot have role='anon'.");
  }

  if (
    typeof candidate.actorId !== "string" ||
    candidate.actorId.trim().length === 0
  ) {
    throw new Error("Authenticated ActorContext requires a non-empty actorId.");
  }
}
