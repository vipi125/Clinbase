import { getCloudflareContext } from "@opennextjs/cloudflare";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import {
  resolveAuthConnectionString,
  type ClinbaseDb,
  type HyperdriveBindingLike,
  type PgClientFactory,
  type PgClientLike,
} from "@/db/runtime";
import * as schema from "@/db/schema";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "@/db/schema/auth";
import {
  createDefaultAuthEmailTransport,
  resolveEmailTransportStatus,
  type AuthEmailTransport,
} from "./email-transport";

const MIN_AUTH_SECRET_LENGTH = 32;
const LOCAL_DEV_FALLBACK_SECRET =
  "clinbase-local-dev-only-secret-change-in-production-32bytes";

export const AUTH_COOKIE_PREFIX = "clinbase";
export const AUTH_SESSION_COOKIE_BASE_NAME = `${AUTH_COOKIE_PREFIX}.session_token`;
export const AUTH_SECURE_SESSION_COOKIE_NAME = `__Secure-${AUTH_SESSION_COOKIE_BASE_NAME}`;

/**
 * Retorna os nomes efetivos do cookie de sessao do Better Auth conforme `cookiePrefix`
 * e `useSecureCookies` (espelhando `createCookieGetter` em `better-auth/cookies`).
 * - Em producao (`useSecureCookies: true`): exige exclusivamente `__Secure-clinbase.session_token`.
 * - Fora de producao (`useSecureCookies: false`): aceita `clinbase.session_token`
 *   (e `__Secure-clinbase.session_token` caso executado atras de proxy HTTPS local).
 */
export function getExpectedSessionCookieNames(
  isProduction?: boolean,
): readonly string[] {
  if (isProductionRuntime(isProduction)) {
    return [AUTH_SECURE_SESSION_COOKIE_NAME];
  }
  return [AUTH_SESSION_COOKIE_BASE_NAME, AUTH_SECURE_SESSION_COOKIE_NAME];
}

export interface ClinbaseAuthRuntimeEnv {
  readonly HYPERDRIVE_AUTH?: HyperdriveBindingLike;
  readonly BETTER_AUTH_SECRET?: string;
  readonly BETTER_AUTH_URL?: string;
  readonly NEXT_PUBLIC_APP_URL?: string;
  readonly RESEND_API_KEY?: string;
  readonly EMAIL_FROM?: string;
}

export interface CreateClinbaseAuthOptions {
  readonly secret?: string;
  readonly baseURL?: string;
  readonly isProduction?: boolean;
  readonly env?: ClinbaseAuthRuntimeEnv;
  readonly emailTransport?: AuthEmailTransport;
  readonly enableNextCookiesPlugin?: boolean;
}

export interface RunWithAuthInstanceOptions extends CreateClinbaseAuthOptions {
  readonly env?: ClinbaseAuthRuntimeEnv;
  readonly localFallbackUrl?: string;
  readonly clientFactory?: PgClientFactory;
}

export class AuthDatabaseUnavailableError extends Error {
  constructor(
    message = "Auth database binding (HYPERDRIVE_AUTH) or non-production LOCAL_AUTH_DATABASE_URL is not configured.",
  ) {
    super(message);
    this.name = "AuthDatabaseUnavailableError";
  }
}

const DB_NETWORK_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ERR_SOCKET_CLOSED",
  "CONNECTION_ENDED",
]);

const DB_UNAVAILABLE_SQLSTATES = new Set([
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now
  "53300", // too_many_connections
]);

const DB_CONNECTIVITY_MESSAGE_PATTERNS = [
  /connect\s+ECONNREFUSED/i,
  /Connection terminated unexpectedly/i,
  /Client has encountered a connection error/i,
  /timeout expired/i,
  /the database system is starting up/i,
  /the database system is shutting down/i,
];

/**
 * Identifica erros de conectividade ou indisponibilidade do PostgreSQL/Hyperdrive
 * (incluindo AggregateError dual-stack e causas encadeadas por Drizzle/Better Auth),
 * sem nunca confundir erros de negocio ou de validacao com falha de banco.
 */
export function isDatabaseConnectivityError(
  error: unknown,
  depth = 0,
): boolean {
  if (!error || depth > 4) {
    return false;
  }

  if (error instanceof AuthDatabaseUnavailableError) {
    return true;
  }

  if (typeof error === "object") {
    const candidate = error as {
      code?: unknown;
      errno?: unknown;
      message?: unknown;
      cause?: unknown;
      errors?: unknown;
    };

    if (typeof candidate.code === "string") {
      if (
        DB_NETWORK_ERROR_CODES.has(candidate.code) ||
        DB_UNAVAILABLE_SQLSTATES.has(candidate.code) ||
        /^08[0-9A-Z]{3}$/.test(candidate.code)
      ) {
        return true;
      }
    }

    if (typeof candidate.message === "string") {
      if (
        DB_CONNECTIVITY_MESSAGE_PATTERNS.some((pattern) =>
          pattern.test(candidate.message as string),
        )
      ) {
        return true;
      }
    }

    if (Array.isArray(candidate.errors)) {
      if (
        candidate.errors.some((nested) =>
          isDatabaseConnectivityError(nested, depth + 1),
        )
      ) {
        return true;
      }
    }

    if (candidate.cause && candidate.cause !== error) {
      if (isDatabaseConnectivityError(candidate.cause, depth + 1)) {
        return true;
      }
    }
  }

  return false;
}

export class AuthConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthConfigurationError";
  }
}

const defaultAuthClientFactory: PgClientFactory = (connectionString) =>
  new Client({ connectionString }) as unknown as PgClientLike;

function isProductionRuntime(explicit?: boolean): boolean {
  if (typeof explicit === "boolean") {
    return explicit;
  }
  return typeof process !== "undefined" && process.env.NODE_ENV === "production";
}

async function safeEndClient(client: PgClientLike): Promise<void> {
  try {
    await client.end();
  } catch {
    // Nao mascarar o erro principal da requisicao ou de connect().
  }
}

/**
 * Le bindings Cloudflare do contexto atual de execucao OpenNext (por requisicao).
 * Retorna objeto vazio fora do runtime OpenNext/Cloudflare (ex.: Vitest / Node local).
 */
export async function tryResolveCloudflareAuthEnv(): Promise<ClinbaseAuthRuntimeEnv> {
  try {
    const context = await getCloudflareContext({ async: true });
    const rawEnv = context?.env as
      | Partial<ClinbaseAuthRuntimeEnv>
      | undefined;

    if (!rawEnv) {
      return {};
    }

    return {
      HYPERDRIVE_AUTH: rawEnv.HYPERDRIVE_AUTH,
      BETTER_AUTH_SECRET:
        typeof rawEnv.BETTER_AUTH_SECRET === "string"
          ? rawEnv.BETTER_AUTH_SECRET
          : undefined,
      BETTER_AUTH_URL:
        typeof rawEnv.BETTER_AUTH_URL === "string"
          ? rawEnv.BETTER_AUTH_URL
          : undefined,
      NEXT_PUBLIC_APP_URL:
        typeof rawEnv.NEXT_PUBLIC_APP_URL === "string"
          ? rawEnv.NEXT_PUBLIC_APP_URL
          : undefined,
      RESEND_API_KEY:
        typeof rawEnv.RESEND_API_KEY === "string"
          ? rawEnv.RESEND_API_KEY
          : undefined,
      EMAIL_FROM:
        typeof rawEnv.EMAIL_FROM === "string"
          ? rawEnv.EMAIL_FROM
          : undefined,
    };
  } catch {
    return {};
  }
}

export function resolveAuthSecret(options?: {
  readonly secret?: string;
  readonly env?: ClinbaseAuthRuntimeEnv;
  readonly isProduction?: boolean;
}): string {
  const isProd = isProductionRuntime(options?.isProduction);
  const candidate =
    options?.secret?.trim() ||
    options?.env?.BETTER_AUTH_SECRET?.trim() ||
    (typeof process !== "undefined"
      ? process.env.BETTER_AUTH_SECRET?.trim()
      : undefined);

  if (candidate) {
    if (candidate.length < MIN_AUTH_SECRET_LENGTH) {
      throw new AuthConfigurationError(
        `BETTER_AUTH_SECRET must be at least ${MIN_AUTH_SECRET_LENGTH} characters long.`,
      );
    }
    return candidate;
  }

  if (isProd) {
    throw new AuthConfigurationError(
      "Missing BETTER_AUTH_SECRET in production runtime. Configure it as a Cloudflare Worker secret.",
    );
  }

  return LOCAL_DEV_FALLBACK_SECRET;
}

export function resolveAuthBaseUrl(options?: {
  readonly baseURL?: string;
  readonly env?: ClinbaseAuthRuntimeEnv;
  readonly isProduction?: boolean;
}): string {
  const isProd = isProductionRuntime(options?.isProduction);
  const processAuthUrl =
    typeof process !== "undefined"
      ? process.env.BETTER_AUTH_URL?.trim()
      : undefined;
  const processPublicUrl =
    typeof process !== "undefined"
      ? process.env.NEXT_PUBLIC_APP_URL?.trim()
      : undefined;

  // Em `next dev` (NODE_ENV !== 'production'), `initOpenNextCloudflareForDev()` carrega `.dev.vars`
  // (porta 8787 do `workerd preview`) em `options.env`, enquanto `.env.local` define a porta 3000
  // em `process.env`. Priorizar `process.env` fora de producao mantem ambas as portas isoladas;
  // em `workerd` (preview/staging/producao, NODE_ENV === 'production'), `options.env` tem precedencia.
  const candidate = isProd
    ? options?.baseURL?.trim() ||
      options?.env?.BETTER_AUTH_URL?.trim() ||
      processAuthUrl ||
      options?.env?.NEXT_PUBLIC_APP_URL?.trim() ||
      processPublicUrl
    : options?.baseURL?.trim() ||
      processAuthUrl ||
      options?.env?.BETTER_AUTH_URL?.trim() ||
      processPublicUrl ||
      options?.env?.NEXT_PUBLIC_APP_URL?.trim();

  if (candidate) {
    return candidate.replace(/\/+$/, "");
  }

  if (isProd) {
    throw new AuthConfigurationError(
      "Missing BETTER_AUTH_URL in production runtime.",
    );
  }

  return "http://localhost:3000";
}

/**
 * Cria uma instancia per-request do Better Auth ligada ao Drizzle (role clinbase_auth).
 *
 * Decisoes arquiteturais obrigatorias (Bloco 1.2.3A):
 * - `drizzleAdapter(..., { provider: "pg", transaction: true, schemaName: "auth" })`:
 *   garante execucao transacional multi-tabela via `db.transaction`.
 * - Criacao atomica de `public.profiles` garantida pelo trigger PostgreSQL
 *   `trg_auth_users_create_initial_profile` (migracao 0003, SECURITY INVOKER, role='reader'),
 *   SEM usar `databaseHooks.user.create.after`.
 * - Algoritmo de senha: usa o scrypt padrao do Better Auth (`@better-auth/utils/password`).
 * - IP real do cliente: leitura de `cf-connecting-ip` (Cloudflare Workers).
 */
export function createClinbaseAuth(
  db: ClinbaseDb,
  options: CreateClinbaseAuthOptions = {},
) {
  const isProd = isProductionRuntime(options.isProduction);
  const secret = resolveAuthSecret({
    secret: options.secret,
    isProduction: isProd,
  });
  const baseURL = resolveAuthBaseUrl({
    baseURL: options.baseURL,
    isProduction: isProd,
  });
  const emailStatus = resolveEmailTransportStatus({
    isProduction: isProd,
    env: options.env,
  });
  const emailTransport =
    options.emailTransport ??
    createDefaultAuthEmailTransport({
      isProduction: isProd,
      env: options.env,
    });

  const enableNextCookies = options.enableNextCookiesPlugin ?? true;

  return betterAuth({
    appName: "CLINBASE",
    baseURL,
    basePath: "/api/auth",
    secret,
    database: drizzleAdapter(db, {
      provider: "pg",
      transaction: true,
      schemaName: "auth",
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    account: {
      fields: {
        password: "passwordHash",
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, url, token }) {
        await emailTransport.sendPasswordResetEmail({
          to: user.email,
          userName: user.name,
          resetUrl: url,
          token,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: emailStatus.providerConfigured || !isProd,
      autoSignInAfterVerification: true,
      async sendVerificationEmail({ user, url, token }) {
        if (!emailTransport.sendVerificationEmail) {
          return;
        }
        await emailTransport.sendVerificationEmail({
          to: user.email,
          userName: user.name,
          verificationUrl: url,
          token,
        });
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 dias
      updateAge: 60 * 60 * 24, // renova apos 24h de atividade
    },
    advanced: {
      cookiePrefix: AUTH_COOKIE_PREFIX,
      useSecureCookies: isProd,
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip"],
      },
    },
    plugins: enableNextCookies ? [nextCookies()] : [],
  });
}

export type ClinbaseAuth = ReturnType<typeof createClinbaseAuth>;

/**
 * Resolve a configuracao de conexao do dominio auth (HYPERDRIVE_AUTH ou LOCAL_AUTH_DATABASE_URL).
 * Nunca le DIRECT_DATABASE_URL. Retorna null quando nao configurado (ex.: preview local sem Neon).
 */
export function tryResolveAuthConnectionString(options: {
  readonly env?: ClinbaseAuthRuntimeEnv;
  readonly localFallbackUrl?: string;
}): string | null {
  try {
    return resolveAuthConnectionString({
      env: options.env
        ? { HYPERDRIVE_AUTH: options.env.HYPERDRIVE_AUTH }
        : undefined,
      localFallbackUrl: options.localFallbackUrl,
    });
  } catch {
    return null;
  }
}

/**
 * Executa uma operacao Better Auth com ciclo de vida estritamente per-request:
 * 1. Resolve bindings do Cloudflare Context (ou opcoes explicitas de teste).
 * 2. Abre um `pg.Client` efemero conectado a `HYPERDRIVE_AUTH` (role `clinbase_auth`).
 * 3. Instancia Drizzle + Better Auth (`transaction: true`), sem singleton global preso a TCP.
 * 4. Fecha o `pg.Client` em `finally`, mesmo em falhas de connect() ou da operacao.
 */
export async function runWithAuthInstance<T>(
  callback: (auth: ClinbaseAuth) => Promise<T>,
  options: RunWithAuthInstanceOptions = {},
): Promise<T> {
  const runtimeEnv =
    options.env ?? (await tryResolveCloudflareAuthEnv());

  let connectionString: string;
  try {
    connectionString = resolveAuthConnectionString({
      env: { HYPERDRIVE_AUTH: runtimeEnv.HYPERDRIVE_AUTH },
      localFallbackUrl: options.localFallbackUrl,
    });
  } catch {
    throw new AuthDatabaseUnavailableError();
  }

  const createClient = options.clientFactory ?? defaultAuthClientFactory;
  const client = createClient(connectionString);

  try {
    try {
      await client.connect();
    } catch {
      throw new AuthDatabaseUnavailableError(
        "Auth database connection failed.",
      );
    }

    const db = drizzle(client as unknown as Client, { schema });
    const isProd = isProductionRuntime(options.isProduction);

    const auth = createClinbaseAuth(db, {
      secret: resolveAuthSecret({
        secret: options.secret,
        env: runtimeEnv,
        isProduction: isProd,
      }),
      baseURL: resolveAuthBaseUrl({
        baseURL: options.baseURL,
        env: runtimeEnv,
        isProduction: isProd,
      }),
      isProduction: isProd,
      env: runtimeEnv,
      emailTransport: options.emailTransport,
      enableNextCookiesPlugin: options.enableNextCookiesPlugin,
    });

    try {
      return await callback(auth);
    } catch (error) {
      if (isDatabaseConnectivityError(error)) {
        throw new AuthDatabaseUnavailableError(
          "Auth database connection interrupted.",
        );
      }
      throw error;
    }
  } finally {
    await safeEndClient(client);
  }
}

/**
 * Instancia Better Auth exclusivamente para endpoints de diagnostico stateless (ex.: GET /api/auth/ok)
 * quando o banco ainda nao esta conectado em preview local. Qualquer tentativa de query ao banco
 * falha imediatamente com AuthDatabaseUnavailableError (fail-closed; jamais simula autenticacao).
 */
export function createFailClosedStatelessAuth(
  options: Omit<RunWithAuthInstanceOptions, "localFallbackUrl" | "clientFactory"> = {},
): ClinbaseAuth {
  const failClosedClient: PgClientLike = {
    async connect() {
      throw new AuthDatabaseUnavailableError();
    },
    async query() {
      throw new AuthDatabaseUnavailableError();
    },
    async end() {
      return;
    },
  };

  const db = drizzle(failClosedClient as unknown as Client, { schema });
  const isProd = isProductionRuntime(options.isProduction);

  return createClinbaseAuth(db, {
    secret: resolveAuthSecret({
      secret: options.secret,
      env: options.env,
      isProduction: isProd,
    }),
    baseURL: resolveAuthBaseUrl({
      baseURL: options.baseURL,
      env: options.env,
      isProduction: isProd,
    }),
    isProduction: isProd,
    emailTransport: options.emailTransport,
    enableNextCookiesPlugin: options.enableNextCookiesPlugin,
  });
}
