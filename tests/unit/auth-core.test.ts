import { afterEach, describe, expect, it, vi } from "vitest";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Client } from "pg";
import * as authPublicBarrel from "@/auth";
import {
  AUTH_SECURE_SESSION_COOKIE_NAME,
  AUTH_SESSION_COOKIE_BASE_NAME,
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
  AuthEmailTransportNotConfiguredError,
  AuthorizationError,
  createClinbaseAuth,
  createDefaultAuthEmailTransport,
  createFailClosedStatelessAuth,
  forgotPasswordInputSchema,
  getActorContext,
  getExpectedSessionCookieNames,
  requireActorRole,
  requireAuthenticatedActor,
  resetPasswordInputSchema,
  resolveAuthBaseUrl,
  resolveAuthSecret,
  runWithAuthInstance,
  signInInputSchema,
  signUpInputSchema,
  updateOwnProfileInputSchema,
  type LocalEmailDeliverySink,
} from "@/auth";
import {
  hasEffectiveSessionCookie,
  resolveActorContextInternal,
} from "@/auth/internal/actor-context-core";
import {
  GET as authGetHandler,
  POST as authPostHandler,
} from "@/app/api/auth/[...all]/route";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import type {
  PgClientFactory,
  PgClientLike,
  PgQueryConfigLike,
} from "@/db/runtime";
import * as schema from "@/db/schema";

interface RecordedSqlQuery {
  text: string;
  values: readonly unknown[];
}

interface FakeProfileRow {
  readonly id: string;
  readonly role: string;
  readonly anonymized_at: Date | null;
}

function createFakeAuthPgClient(options?: {
  profileRows?: FakeProfileRow[];
  failOnConnect?: boolean;
}) {
  const queries: RecordedSqlQuery[] = [];
  let connected = false;
  let ended = false;

  const client: PgClientLike = {
    async connect() {
      if (options?.failOnConnect) {
        throw Object.assign(
          new Error("Simulated HYPERDRIVE_AUTH connect failure"),
          { code: "ECONNREFUSED" },
        );
      }
      connected = true;
    },
    async query(
      queryTextOrConfig: string | (PgQueryConfigLike & { rowMode?: string }),
      values?: readonly unknown[],
    ) {
      const text =
        typeof queryTextOrConfig === "string"
          ? queryTextOrConfig
          : queryTextOrConfig.text;
      const params =
        values ??
        (typeof queryTextOrConfig === "string"
          ? []
          : (queryTextOrConfig.values ?? []));
      const isArrayRowMode =
        typeof queryTextOrConfig !== "string" &&
        queryTextOrConfig.rowMode === "array";

      queries.push({ text, values: params });

      if (/from\s+"profiles"/i.test(text)) {
        const rows = options?.profileRows ?? [];
        if (isArrayRowMode) {
          return {
            rows: rows.map((r) => [r.id, r.role, r.anonymized_at]),
          };
        }
        return { rows };
      }
      return { rows: [] };
    },
    async end() {
      ended = true;
    },
  };

  return {
    client,
    queries,
    getState: () => ({ connected, ended }),
  };
}

describe("CLINBASE Etapa 1.2.3A — Nucleo Better Auth, ActorContext e Seguranca", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("instancia Better Auth com drizzleAdapter(transaction: true), mapeamento passwordHash, cookies efetivos reais e zero databaseHooks", async () => {
    const fake = createFakeAuthPgClient();
    const db = drizzle(fake.client as unknown as Client, { schema });

    const devAuth = createClinbaseAuth(db, {
      secret: "0123456789abcdef0123456789abcdef",
      baseURL: "http://localhost:3000",
      isProduction: false,
      enableNextCookiesPlugin: false,
    });
    const prodAuth = createClinbaseAuth(db, {
      secret: "0123456789abcdef0123456789abcdef",
      baseURL: "https://clinbase.med.br",
      isProduction: true,
      enableNextCookiesPlugin: false,
    });

    const devCtx = await devAuth.$context;
    const prodCtx = await prodAuth.$context;

    expect(devCtx.options.appName).toBe("CLINBASE");
    expect(devCtx.options.account?.fields?.password).toBe("passwordHash");
    expect(devCtx.options.emailAndPassword?.enabled).toBe(true);
    expect(devCtx.options.emailAndPassword?.minPasswordLength).toBe(8);
    expect(devCtx.options.emailAndPassword?.revokeSessionsOnPasswordReset).toBe(
      true,
    );
    expect(devCtx.options.advanced?.ipAddress?.ipAddressHeaders).toEqual([
      "cf-connecting-ip",
    ]);

    // Confirma que os nomes de cookie usados na deteccao coincidem exatamente com os do Better Auth
    expect(devCtx.authCookies.sessionToken.name).toBe(
      AUTH_SESSION_COOKIE_BASE_NAME,
    );
    expect(prodCtx.authCookies.sessionToken.name).toBe(
      AUTH_SECURE_SESSION_COOKIE_NAME,
    );
    expect(getExpectedSessionCookieNames(false)).toContain(
      devCtx.authCookies.sessionToken.name,
    );
    expect(getExpectedSessionCookieNames(true)).toEqual([
      prodCtx.authCookies.sessionToken.name,
    ]);

    // Atomicidade e garantida pelo trigger SQL 0003 — proibido usar databaseHooks.user.create.after
    const rawOptions = devCtx.options as Record<string, unknown>;
    expect(rawOptions.databaseHooks).toBeUndefined();
    // Hash de senha usa o scrypt padrao do Better Auth (sem override customizado)
    expect(
      (devCtx.options.emailAndPassword as Record<string, unknown> | undefined)
        ?.password,
    ).toBeUndefined();
    expect(typeof devCtx.adapter.transaction).toBe("function");

    // Endpoint /api/auth/ok responde 200 sem precisar de banco
    const okRes = await devAuth.handler(
      new Request("http://localhost:3000/api/auth/ok"),
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toEqual({ ok: true });
  });

  it("valida o scrypt padrao do Better Auth (hashPassword / verifyPassword)", async () => {
    const hash = await hashPassword("SenhaClinica@2026");
    expect(hash).toMatch(/^[0-9a-f]+:[0-9a-f]+$/i);

    await expect(
      verifyPassword({ hash, password: "SenhaClinica@2026" }),
    ).resolves.toBe(true);
    await expect(
      verifyPassword({ hash, password: "SenhaErrada@2026" }),
    ).resolves.toBe(false);
  });

  it("runWithAuthInstance abre client efemero por requisicao, exige HYPERDRIVE_AUTH e sempre encerra em finally", async () => {
    const created: ReturnType<typeof createFakeAuthPgClient>[] = [];
    const clientFactory: PgClientFactory = () => {
      const f = createFakeAuthPgClient();
      created.push(f);
      return f.client;
    };

    const result = await runWithAuthInstance(
      async (auth) => {
        const res = await auth.handler(
          new Request("http://localhost:3000/api/auth/ok"),
        );
        return res.status;
      },
      {
        env: {
          HYPERDRIVE_AUTH: {
            connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
          },
          BETTER_AUTH_SECRET: "0123456789abcdef0123456789abcdef",
          BETTER_AUTH_URL: "http://localhost:3000",
        },
        clientFactory,
        enableNextCookiesPlugin: false,
      },
    );

    expect(result).toBe(200);
    expect(created).toHaveLength(1);
    expect(created[0]?.getState()).toEqual({ connected: true, ended: true });

    // Falha de connect() e encapsulada em AuthDatabaseUnavailableError (sem vazar URL/host)
    // e ainda chama client.end() no finally
    const failing = createFakeAuthPgClient({ failOnConnect: true });
    let connectErr: unknown;
    try {
      await runWithAuthInstance(async () => "unreachable", {
        env: {
          HYPERDRIVE_AUTH: {
            connectionString: "postgresql://clinbase_auth:secret@127.0.0.1:1/db",
          },
        },
        clientFactory: () => failing.client,
        enableNextCookiesPlugin: false,
      });
    } catch (err) {
      connectErr = err;
    }
    expect(connectErr).toBeInstanceOf(AuthDatabaseUnavailableError);
    expect((connectErr as Error).message).not.toContain("secret");
    expect((connectErr as Error).message).not.toContain("127.0.0.1");
    expect(failing.getState().ended).toBe(true);

    // Erro de conectividade TCP (ECONNREFUSED) durante operacao no callback tambem vira AuthDatabaseUnavailableError
    const dropClient = createFakeAuthPgClient();
    await expect(
      runWithAuthInstance(
        async () => {
          const err = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
            code: "ECONNREFUSED",
          });
          throw new AggregateError([err], "Connection failed");
        },
        {
          env: {
            HYPERDRIVE_AUTH: {
              connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
            },
          },
          clientFactory: () => dropClient.client,
          enableNextCookiesPlugin: false,
        },
      ),
    ).rejects.toBeInstanceOf(AuthDatabaseUnavailableError);
    expect(dropClient.getState().ended).toBe(true);

    // Sem HYPERDRIVE_AUTH nem LOCAL_AUTH_DATABASE_URL, falha fechado com AuthDatabaseUnavailableError
    await expect(
      runWithAuthInstance(async () => "unreachable", {
        env: {},
        enableNextCookiesPlugin: false,
      }),
    ).rejects.toBeInstanceOf(AuthDatabaseUnavailableError);
  });

  it("exige BETTER_AUTH_SECRET forte (>=32 chars) e BETTER_AUTH_URL em producao", () => {
    expect(() =>
      resolveAuthSecret({ env: {}, isProduction: true }),
    ).toThrow(AuthConfigurationError);

    expect(() =>
      resolveAuthSecret({ secret: "short-secret", isProduction: false }),
    ).toThrow(AuthConfigurationError);

    expect(() =>
      resolveAuthBaseUrl({ env: {}, isProduction: true }),
    ).toThrow(AuthConfigurationError);

    expect(
      resolveAuthSecret({
        secret: "a-very-strong-32-character-secret-key",
        isProduction: true,
      }),
    ).toBe("a-very-strong-32-character-secret-key");

    // Separacao entre next dev (.env.local :3000) e workerd preview (.dev.vars :8787)
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    expect(
      resolveAuthBaseUrl({
        env: { BETTER_AUTH_URL: "http://localhost:8787" },
        isProduction: false,
      }),
    ).toBe("http://localhost:3000");
    expect(
      resolveAuthBaseUrl({
        env: { BETTER_AUTH_URL: "http://localhost:8787" },
        isProduction: true,
      }),
    ).toBe("http://localhost:8787");
  });

  it("ignora cookies de borda/UI (__cf_bm, cf_clearance, tema) e cookie vazio sem abrir conexao com o banco", async () => {
    const clientFactory = vi.fn();

    const nonSessionHeadersList = [
      // Sem cookie nenhum, apenas headers maliciosos
      new Headers({
        "x-actor-role": "admin",
        "x-user-role": "admin",
        "x-actor-id": "forged-admin-id",
      }),
      // Cookies tipicos de borda Cloudflare e preferencias de UI
      new Headers({
        cookie:
          "__cf_bm=abc123; cf_clearance=xyz789; theme=dark; clinbase_ui_sidebar=collapsed",
        "x-actor-role": "admin",
      }),
      // Cookie com nome semelhante mas diferente do cookie efetivo
      new Headers({
        cookie: "other_clinbase.session_token=abc; clinbase.session_token_fake=xyz",
      }),
      // Cookie de sessao presente mas com valor vazio
      new Headers({
        cookie: "__cf_bm=abc; clinbase.session_token=   ",
      }),
    ];

    for (const headers of nonSessionHeadersList) {
      const actor = await getActorContext(headers, {
        env: {
          HYPERDRIVE_AUTH: {
            connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
          },
        },
        clientFactory,
      });
      expect(actor).toBe(ANONYMOUS_ACTOR);
    }

    // Em producao (useSecureCookies: true), cookie sem prefixo __Secure- tambem nao abre conexao
    vi.stubEnv("NODE_ENV", "production");
    expect(
      hasEffectiveSessionCookie(
        new Headers({ cookie: "clinbase.session_token=downgrade_attempt" }),
        true,
      ),
    ).toBe(false);
    expect(
      hasEffectiveSessionCookie(
        new Headers({
          cookie: "__cf_bm=1; __Secure-clinbase.session_token=valid_prod_token",
        }),
        true,
      ),
    ).toBe(true);

    const prodDowngradeActor = await getActorContext(
      new Headers({ cookie: "clinbase.session_token=downgrade_attempt" }),
      {
        env: {
          HYPERDRIVE_AUTH: {
            connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
          },
        },
        clientFactory,
      },
    );
    expect(prodDowngradeActor).toBe(ANONYMOUS_ACTOR);
    expect(clientFactory).not.toHaveBeenCalled();
  });

  it("nao expoe bypasses internos de sessao ou criacao de ActorContext no barrel publico src/auth", () => {
    const publicExports = authPublicBarrel as Record<string, unknown>;
    expect(publicExports.resolveActorContextInternal).toBeUndefined();
    expect(publicExports.createServerVerifiedActorContext).toBeUndefined();
    expect(publicExports.hasEffectiveSessionCookie).toBeUndefined();
    expect(typeof publicExports.getActorContext).toBe("function");
  });

  it("resolveActorContextInternal valida sessao no servidor, consulta public.profiles com SET LOCAL app.auth_subject_id e ignora tentativas de forjar role", async () => {
    const fake = createFakeAuthPgClient({
      profileRows: [
        {
          id: "usr_editor_01",
          role: "editor",
          anonymized_at: null,
        },
      ],
    });

    const receivedHeaders: Headers[] = [];
    const headers = new Headers({
      cookie: "__cf_bm=edge; clinbase.session_token=valid_server_token",
      "x-actor-role": "admin",
      "x-user-role": "admin",
      "x-actor-id": "usr_admin_forged",
      "cf-connecting-ip": "203.0.113.42",
    });

    const actor = await resolveActorContextInternal(headers, {
      env: {
        HYPERDRIVE_AUTH: {
          connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
        },
      },
      isProduction: false,
      clientFactory: () => fake.client,
      resolveSession: async (sanitized) => {
        receivedHeaders.push(sanitized);
        return {
          user: { id: "usr_editor_01", email: "editor@clinbase.med.br" },
          session: { id: "sess_01" },
        };
      },
    });

    // Headers forjados foram descartados antes mesmo de chegar ao Better Auth
    expect(receivedHeaders).toHaveLength(1);
    const forwardedHeaders = receivedHeaders[0];
    expect(forwardedHeaders?.get("cookie")).toBe(
      "__cf_bm=edge; clinbase.session_token=valid_server_token",
    );
    expect(forwardedHeaders?.get("cf-connecting-ip")).toBe("203.0.113.42");
    expect(forwardedHeaders?.get("x-actor-role")).toBeNull();
    expect(forwardedHeaders?.get("x-user-role")).toBeNull();
    expect(forwardedHeaders?.get("x-actor-id")).toBeNull();

    // Consulta de perfil ocorreu dentro de transacao com SET LOCAL app.auth_subject_id = usr_editor_01
    expect(fake.queries[0]?.text.toLowerCase()).toBe("begin");
    expect(fake.queries[1]?.text).toContain(
      "pg_catalog.set_config('app.auth_subject_id'",
    );
    expect(fake.queries[1]?.values).toEqual(["usr_editor_01"]);
    expect(fake.queries[fake.queries.length - 1]?.text.toLowerCase()).toBe(
      "commit",
    );
    expect(fake.getState()).toEqual({ connected: true, ended: true });

    // Role vem exclusivamente de public.profiles (editor), nunca do header malicioso (admin)
    expect(actor.kind).toBe("authenticated");
    expect(actor.actorId).toBe("usr_editor_01");
    expect(actor.role).toBe("editor");
  });

  it("falha fechado (ANONYMOUS_ACTOR) para conta anonimizada, perfil inexistente ou sessao invalida/expirada", async () => {
    const cookieHeaders = new Headers({
      cookie: "clinbase.session_token=some_token",
    });

    // 1. Sessao invalida/expirada
    const expiredActor = await resolveActorContextInternal(cookieHeaders, {
      isProduction: false,
      resolveSession: async () => null,
    });
    expect(expiredActor).toBe(ANONYMOUS_ACTOR);

    // 2. Perfil inexistente
    const missingProfileClient = createFakeAuthPgClient({ profileRows: [] });
    const missingActor = await resolveActorContextInternal(cookieHeaders, {
      env: {
        HYPERDRIVE_AUTH: {
          connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
        },
      },
      isProduction: false,
      clientFactory: () => missingProfileClient.client,
      resolveSession: async () => ({
        user: { id: "usr_missing" },
        session: { id: "sess_missing" },
      }),
    });
    expect(missingActor).toBe(ANONYMOUS_ACTOR);

    // 3. Perfil anonimizado (LGPD) -> revogacao efetiva imediata
    const anonymizedClient = createFakeAuthPgClient({
      profileRows: [
        {
          id: "usr_anon_01",
          role: "admin",
          anonymized_at: new Date("2026-12-30T00:00:00Z"),
        },
      ],
    });
    const anonymizedActor = await resolveActorContextInternal(cookieHeaders, {
      env: {
        HYPERDRIVE_AUTH: {
          connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
        },
      },
      isProduction: false,
      clientFactory: () => anonymizedClient.client,
      resolveSession: async () => ({
        user: { id: "usr_anon_01" },
        session: { id: "sess_anon_01" },
      }),
    });
    expect(anonymizedActor).toBe(ANONYMOUS_ACTOR);

    // 4. Falha de conexao ao consultar public.profiles -> propaga AuthDatabaseUnavailableError (fail-closed 503)
    const unreachableProfileClient = createFakeAuthPgClient({
      failOnConnect: true,
    });
    await expect(
      resolveActorContextInternal(cookieHeaders, {
        env: {
          HYPERDRIVE_AUTH: {
            connectionString: "postgresql://clinbase_auth:x@127.0.0.1:1/db",
          },
        },
        isProduction: false,
        clientFactory: () => unreachableProfileClient.client,
        resolveSession: async () => ({
          user: { id: "usr_conn_fail" },
          session: { id: "sess_conn_fail" },
        }),
      }),
    ).rejects.toBeInstanceOf(AuthDatabaseUnavailableError);
    expect(unreachableProfileClient.getState().ended).toBe(true);
  });

  it("requireAuthenticatedActor e requireActorRole aplicam 401 e 403 corretamente", async () => {
    await expect(
      requireAuthenticatedActor(ANONYMOUS_ACTOR),
    ).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
    });

    const fake = createFakeAuthPgClient({
      profileRows: [{ id: "usr_reader_01", role: "reader", anonymized_at: null }],
    });
    const reader = await resolveActorContextInternal(
      new Headers({ cookie: "clinbase.session_token=reader_token" }),
      {
        env: {
          HYPERDRIVE_AUTH: {
            connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/db",
          },
        },
        isProduction: false,
        clientFactory: () => fake.client,
        resolveSession: async () => ({
          user: { id: "usr_reader_01" },
          session: { id: "sess_reader" },
        }),
      },
    );

    await expect(requireAuthenticatedActor(reader)).resolves.toBe(reader);
    await expect(
      requireActorRole(["reader", "editor"], reader),
    ).resolves.toBe(reader);

    let caughtError: unknown;
    try {
      await requireActorRole(["clinical_reviewer", "admin"], reader);
    } catch (err) {
      caughtError = err;
    }
    expect(caughtError).toBeInstanceOf(AuthorizationError);
    expect(caughtError).toMatchObject({ status: 403, code: "FORBIDDEN" });
  });

  it("schemas Zod aplicam allow-list estrita e bloqueiam mass assignment de role/anonymizedAt", () => {
    expect(
      signUpInputSchema.safeParse({
        name: "Dra. Ana Paula",
        email: "ANA@CLINBASE.MED.BR",
        password: "PasswordSegura!2026",
      }).success,
    ).toBe(true);

    // Mass assignment no signUp bloqueado
    expect(
      signUpInputSchema.safeParse({
        name: "Dra. Ana Paula",
        email: "ana@clinbase.med.br",
        password: "PasswordSegura!2026",
        role: "admin",
      }).success,
    ).toBe(false);

    // Mass assignment no updateOwnProfile bloqueado
    expect(
      updateOwnProfileInputSchema.safeParse({
        fullName: "Dr. Carlos",
        professionalCategory: "resident",
        stateUf: "sp",
        ibgeCityCode: "3550308",
        themePreference: "dark",
      }),
    ).toMatchObject({
      success: true,
      data: { stateUf: "SP" },
    });

    expect(
      updateOwnProfileInputSchema.safeParse({
        fullName: "Dr. Carlos",
        role: "admin",
      }).success,
    ).toBe(false);

    expect(
      updateOwnProfileInputSchema.safeParse({
        anonymizedAt: null,
      }).success,
    ).toBe(false);

    expect(
      signInInputSchema.safeParse({
        email: "ana@clinbase.med.br",
        password: "PasswordSegura!2026",
      }).success,
    ).toBe(true);

    expect(
      forgotPasswordInputSchema.safeParse({
        email: "ana@clinbase.med.br",
      }).success,
    ).toBe(true);

    expect(
      resetPasswordInputSchema.safeParse({
        token: "1234567890abcdef",
        newPassword: "NovaPassword!2026",
      }).success,
    ).toBe(true);
  });

  it("transporte de e-mail falha fechado em producao sem vazar tokens e suporta sink local em dev", async () => {
    const prodTransport = createDefaultAuthEmailTransport({
      isProduction: true,
    });
    await expect(
      prodTransport.sendPasswordResetEmail({
        to: "medico@clinbase.med.br",
        userName: "Dr. Joao",
        resetUrl: "https://clinbase.med.br/reset?token=secret",
        token: "secret",
      }),
    ).rejects.toBeInstanceOf(AuthEmailTransportNotConfiguredError);

    const sink: LocalEmailDeliverySink = { delivered: [] };
    const devTransport = createDefaultAuthEmailTransport({
      isProduction: false,
      devSink: sink,
    });
    await devTransport.sendPasswordResetEmail({
      to: "medico@clinbase.med.br",
      userName: "Dr. Joao",
      resetUrl: "http://localhost:3000/reset?token=dev-token",
      token: "dev-token",
    });
    expect(sink.delivered).toHaveLength(1);
    expect(sink.delivered[0]?.to).toBe("medico@clinbase.med.br");
  });

  it("Route Handler /api/auth/[...all] permite /api/auth/ok sem DB apenas fora de producao e falha fechado (503 no-store) em producao", async () => {
    // Fora de producao: /api/auth/ok responde 200; rotas que tocam DB retornam 503 no-store
    const devOkResponse = await authGetHandler(
      new Request("http://localhost:3000/api/auth/ok"),
    );
    expect(devOkResponse.status).toBe(200);
    await expect(devOkResponse.json()).resolves.toEqual({ ok: true });

    const sessionResponse = await authGetHandler(
      new Request("http://localhost:3000/api/auth/get-session"),
    );
    expect(sessionResponse.status).toBe(503);
    expect(sessionResponse.headers.get("cache-control")).toBe("no-store");
    await expect(sessionResponse.json()).resolves.toMatchObject({
      error: "AUTH_DATABASE_UNAVAILABLE",
    });

    const signInResponse = await authPostHandler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "teste@clinbase.med.br",
          password: "PasswordSegura!2026",
        }),
      }),
    );
    expect(signInResponse.status).toBe(503);
    expect(signInResponse.headers.get("cache-control")).toBe("no-store");

    // Em producao sem HYPERDRIVE_AUTH (mesmo com segredos configurados):
    // /api/auth/ok NAO pode retornar falso positivo 200 — deve falhar fechado com 503 no-store
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_SECRET", "0123456789abcdef0123456789abcdef");
    vi.stubEnv("BETTER_AUTH_URL", "https://clinbase.med.br");

    const prodOkWithoutDb = await authGetHandler(
      new Request("https://clinbase.med.br/api/auth/ok"),
    );
    expect(prodOkWithoutDb.status).toBe(503);
    expect(prodOkWithoutDb.headers.get("cache-control")).toBe("no-store");
    await expect(prodOkWithoutDb.json()).resolves.toMatchObject({
      error: "AUTH_DATABASE_UNAVAILABLE",
    });

    // Instancia fail-closed stateless continua rejeitando queries
    const stateless = createFailClosedStatelessAuth({
      isProduction: false,
      enableNextCookiesPlugin: false,
    });
    const statelessOk = await stateless.handler(
      new Request("http://localhost:3000/api/auth/ok"),
    );
    expect(statelessOk.status).toBe(200);
  });

  it("Route Handler /api/auth/[...all] retorna 503 no-store (e nao 500) quando o PostgreSQL recusa conexao TCP", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv(
      "LOCAL_AUTH_DATABASE_URL",
      "postgresql://clinbase_auth:secret@127.0.0.1:1/clinbase_dev",
    );

    const sessionRes = await authGetHandler(
      new Request("http://localhost:3000/api/auth/get-session"),
    );
    expect(sessionRes.status).toBe(503);
    expect(sessionRes.headers.get("cache-control")).toBe("no-store");
    const sessionBody = (await sessionRes.json()) as {
      error: string;
      message: string;
    };
    expect(sessionBody.error).toBe("AUTH_DATABASE_UNAVAILABLE");
    expect(sessionBody.message).not.toContain("127.0.0.1");
    expect(sessionBody.message).not.toContain("secret");

    const signInRes = await authPostHandler(
      new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          email: "teste@clinbase.med.br",
          password: "PasswordSegura!2026",
        }),
      }),
    );
    expect(signInRes.status).toBe(503);
    expect(signInRes.headers.get("cache-control")).toBe("no-store");
  });
});
