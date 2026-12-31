import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import {
  assertValidActorContext,
  type VerifiedActorContext,
} from "./actor";
import * as schema from "./schema";

export type ClinbaseDb = NodePgDatabase<typeof schema>;
export type ClinbaseTx = Parameters<Parameters<ClinbaseDb["transaction"]>[0]>[0];

export interface HyperdriveBindingLike {
  readonly connectionString: string;
}

export interface CloudflareRuntimeDbEnv {
  readonly HYPERDRIVE?: HyperdriveBindingLike;
  readonly HYPERDRIVE_AUTH?: HyperdriveBindingLike;
}

export interface PgQueryConfigLike {
  readonly text: string;
  readonly values?: readonly unknown[];
}

export interface PgClientLike {
  connect(): Promise<unknown>;
  query(
    queryTextOrConfig: string | PgQueryConfigLike,
    values?: readonly unknown[],
  ): Promise<{ rows: unknown[] }>;
  end(): Promise<void>;
}

export type PgClientFactory = (connectionString: string) => PgClientLike;

export interface RuntimeConnectionOptions {
  readonly env?: CloudflareRuntimeDbEnv;
  readonly localFallbackUrl?: string;
  readonly clientFactory?: PgClientFactory;
}

export interface AuthTransactionOptions extends RuntimeConnectionOptions {
  /**
   * Identificador do usuario-alvo no fluxo de autenticacao (ex.: signUp ou bootstrap de sessao).
   * Injetado via set_config('app.auth_subject_id', $1, true) na mesma transacao para restringir
   * o acesso de clinbase_auth em public.profiles estritamente ao proprio titular.
   */
  readonly authSubjectId?: string;
}

const defaultClientFactory: PgClientFactory = (connectionString) =>
  new Client({ connectionString }) as unknown as PgClientLike;

function isProductionRuntime(): boolean {
  return (
    typeof process !== "undefined" && process.env.NODE_ENV === "production"
  );
}

async function safeEndClient(client: PgClientLike): Promise<void> {
  try {
    await client.end();
  } catch {
    // Evita mascarar erro original de connect() ou da transacao.
  }
}

/**
 * Resolve a string de conexao para o runtime clinico/aplicacao (role clinbase_app).
 * - Em Cloudflare Workers / producao: le EXCLUSIVAMENTE do binding HYPERDRIVE (caching.disabled = true).
 * - Em desenvolvimento local (NODE_ENV !== 'production'): aceita localFallbackUrl ou LOCAL_APP_DATABASE_URL.
 * - NUNCA le DIRECT_DATABASE_URL.
 */
export function resolveAppConnectionString(
  options: RuntimeConnectionOptions = {},
): string {
  const fromHyperdrive = options.env?.HYPERDRIVE?.connectionString?.trim();
  if (fromHyperdrive) {
    return fromHyperdrive;
  }

  if (options.localFallbackUrl?.trim()) {
    if (isProductionRuntime()) {
      throw new Error(
        "Forbidden: localFallbackUrl cannot be used in production runtime. Use the HYPERDRIVE binding.",
      );
    }
    return options.localFallbackUrl.trim();
  }

  const fromLocalEnv =
    typeof process !== "undefined"
      ? process.env.LOCAL_APP_DATABASE_URL?.trim()
      : undefined;

  if (fromLocalEnv && !isProductionRuntime()) {
    return fromLocalEnv;
  }

  throw new Error(
    "Missing Hyperdrive binding (HYPERDRIVE) or non-production LOCAL_APP_DATABASE_URL. Runtime never uses DIRECT_DATABASE_URL.",
  );
}

/**
 * Resolve a string de conexao dedicada ao dominio auth (role clinbase_auth).
 * Mantem privilegios de autenticacao separados das tabelas clinicas e nunca usa DIRECT_DATABASE_URL.
 */
export function resolveAuthConnectionString(
  options: RuntimeConnectionOptions = {},
): string {
  const fromHyperdriveAuth =
    options.env?.HYPERDRIVE_AUTH?.connectionString?.trim();
  if (fromHyperdriveAuth) {
    return fromHyperdriveAuth;
  }

  if (options.localFallbackUrl?.trim()) {
    if (isProductionRuntime()) {
      throw new Error(
        "Forbidden: localFallbackUrl cannot be used in production runtime. Use the HYPERDRIVE_AUTH binding.",
      );
    }
    return options.localFallbackUrl.trim();
  }

  const fromLocalEnv =
    typeof process !== "undefined"
      ? process.env.LOCAL_AUTH_DATABASE_URL?.trim()
      : undefined;

  if (fromLocalEnv && !isProductionRuntime()) {
    return fromLocalEnv;
  }

  throw new Error(
    "Missing Hyperdrive auth binding (HYPERDRIVE_AUTH) or non-production LOCAL_AUTH_DATABASE_URL. Runtime never uses DIRECT_DATABASE_URL.",
  );
}

/**
 * Executa consultas/mutacoes nas tabelas clinicas e de usuario sob FORCE ROW LEVEL SECURITY:
 * 1. Valida VerifiedActorContext antes de abrir conexao.
 * 2. Instancia um pg.Client por requisicao (zero singleton global em workerd).
 * 3. Abre transacao gerenciada pelo Drizzle (`db.transaction`), garantindo suporte nativo a
 *    SAVEPOINT em chamadas aninhadas `tx.transaction(...)` sem encerrar a transacao externa.
 * 4. Executa `set_config('app.actor_id', $1, true)` e `set_config('app.actor_role', $2, true)`
 *    de forma parametrizada na MESMA transacao (3o parametro true = SET LOCAL).
 * 5. Fecha o client em `finally` mesmo se `client.connect()` falhar.
 */
export async function withActorTransaction<T>(
  actor: VerifiedActorContext,
  callback: (tx: ClinbaseTx) => Promise<T>,
  options: RuntimeConnectionOptions = {},
): Promise<T> {
  assertValidActorContext(actor);

  const connectionString = resolveAppConnectionString(options);
  const createClient = options.clientFactory ?? defaultClientFactory;
  const client = createClient(connectionString);

  try {
    await client.connect();
    const db = drizzle(client as unknown as Client, { schema });

    return await db.transaction(async (tx) => {
      const actorIdParam = actor.actorId ?? "";
      const actorRoleParam = actor.role;

      await tx.execute(
        sql`SELECT pg_catalog.set_config('app.actor_id', ${actorIdParam}, true)`,
      );
      await tx.execute(
        sql`SELECT pg_catalog.set_config('app.actor_role', ${actorRoleParam}, true)`,
      );

      return await callback(tx);
    });
  } finally {
    await safeEndClient(client);
  }
}

/**
 * Executa operacoes atomicas dedicadas ao dominio auth (ex.: signUp, sessoes, reset de senha, LGPD)
 * em transacao gerenciada pelo Drizzle usando a conexao isolada da role clinbase_auth.
 * Quando `authSubjectId` e informado, define `app.auth_subject_id` via SET LOCAL na mesma transacao.
 */
export async function withAuthTransaction<T>(
  callback: (tx: ClinbaseTx) => Promise<T>,
  options: AuthTransactionOptions = {},
): Promise<T> {
  const connectionString = resolveAuthConnectionString(options);
  const createClient = options.clientFactory ?? defaultClientFactory;
  const client = createClient(connectionString);

  try {
    await client.connect();
    const db = drizzle(client as unknown as Client, { schema });

    return await db.transaction(async (tx) => {
      const authSubjectId = options.authSubjectId?.trim();
      if (authSubjectId) {
        await tx.execute(
          sql`SELECT pg_catalog.set_config('app.auth_subject_id', ${authSubjectId}, true)`,
        );
      }

      return await callback(tx);
    });
  } finally {
    await safeEndClient(client);
  }
}
