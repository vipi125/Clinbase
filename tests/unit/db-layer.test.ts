import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { sql } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterEach, describe, expect, it } from "vitest";
import * as dbBarrel from "@/db";
import * as actorPublic from "@/db/actor";
import {
  ANONYMOUS_ACTOR,
  assertValidActorContext,
  type VerifiedActorContext,
} from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import {
  assertSafeMigrationEnvironment,
  parseAndValidateDirectDatabaseUrl,
  resolveMigrationTarget,
} from "@/db/migrator";
import {
  resolveAppConnectionString,
  resolveAuthConnectionString,
  withActorTransaction,
  withAuthTransaction,
  type PgClientLike,
  type PgQueryConfigLike,
} from "@/db/runtime";
import * as schema from "@/db/schema";
import { buildStructuralSpecialtySeedRows } from "@/db/seed/specialties";
import {
  formatSafeTargetSummary,
  resolveDrizzleKitDatabaseUrl,
  resolveSafeCliTarget,
} from "../../scripts/db/env-guard.mjs";

interface RecordedQuery {
  text: string;
  values: readonly unknown[];
}

function createFakePgClient(options: { failOnConnect?: boolean } = {}) {
  const queries: RecordedQuery[] = [];
  let connected = false;
  let ended = false;

  const client: PgClientLike = {
    async connect() {
      if (options.failOnConnect) {
        throw new Error("simulated connect failure");
      }
      connected = true;
    },
    async query(
      queryTextOrConfig: string | PgQueryConfigLike,
      values?: readonly unknown[],
    ) {
      const text =
        typeof queryTextOrConfig === "string"
          ? queryTextOrConfig
          : queryTextOrConfig.text;
      const effectiveValues =
        values ??
        (typeof queryTextOrConfig === "string"
          ? []
          : (queryTextOrConfig.values ?? []));
      queries.push({ text, values: effectiveValues });
      return { rows: [] };
    },
    async end() {
      ended = true;
    },
  };

  return {
    client,
    queries,
    get connected() {
      return connected;
    },
    get ended() {
      return ended;
    },
  };
}

const PUBLIC_TABLE_NAMES = [
  "profiles",
  "specialties",
  "diseases",
  "disease_sections",
  "medications",
  "medication_presentations",
  "medication_dosages",
  "medication_interactions",
  "medication_dispensing_rules",
  "prescription_templates",
  "prescription_items",
  "therapeutic_lines",
  "therapeutic_line_medications",
  "medication_sus_status",
  "medication_price_quotes",
  "sources",
  "content_sources",
  "content_versions",
  "editorial_impact_alerts",
  "audit_logs",
  "user_favorites",
  "user_history",
  "medical_document_guides",
  "medical_document_fields",
  "search_documents",
] as const;

describe("CLINBASE — Bloco 1.2.2 Hardened (Camada de Banco Neon + Drizzle + RLS)", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("separa corretamente o schema auth (4 tabelas) do schema public (25 tabelas)", () => {
    const authTables = [
      schema.authUsers,
      schema.authSessions,
      schema.authAccounts,
      schema.authVerifications,
    ];

    for (const table of authTables) {
      expect(getTableConfig(table).schema).toBe("auth");
    }

    const publicTables = [
      schema.profiles,
      schema.specialties,
      schema.diseases,
      schema.diseaseSections,
      schema.medications,
      schema.medicationPresentations,
      schema.medicationDosages,
      schema.medicationInteractions,
      schema.medicationDispensingRules,
      schema.prescriptionTemplates,
      schema.prescriptionItems,
      schema.therapeuticLines,
      schema.therapeuticLineMedications,
      schema.medicationSusStatus,
      schema.medicationPriceQuotes,
      schema.sources,
      schema.contentSources,
      schema.contentVersions,
      schema.editorialImpactAlerts,
      schema.auditLogs,
      schema.userFavorites,
      schema.userHistory,
      schema.medicalDocumentGuides,
      schema.medicalDocumentFields,
      schema.searchDocuments,
    ];

    expect(publicTables).toHaveLength(PUBLIC_TABLE_NAMES.length);
    for (const table of publicTables) {
      const cfg = getTableConfig(table);
      expect(cfg.schema).toBeUndefined();
      expect(PUBLIC_TABLE_NAMES).toContain(cfg.name);
    }
  });

  it("mantem paridade 1:1 do seed estrutural (29 especialidades, incluindo Oncologia, Anestesiologia e demais areas medicas) entre TS e script CLI", async () => {
    const tsRows = buildStructuralSpecialtySeedRows();
    expect(tsRows).toHaveLength(29);
    expect(tsRows.filter((r) => r.isPilot).map((r) => r.slug)).toEqual([
      "cardiologia",
      "clinica-medica",
      "emergencia",
      "urologia",
    ]);
    expect(tsRows.find((r) => r.slug === "oncologia")).toMatchObject({
      name: "Oncologia",
      isPilot: false,
    });
    expect(tsRows.find((r) => r.slug === "anestesiologia")).toMatchObject({
      name: "Anestesiologia",
      isPilot: false,
    });

    const seedScriptUrl = pathToFileURL(
      path.resolve(process.cwd(), "scripts/db/seed-specialties.mjs"),
    ).href;
    const cliModule = (await import(seedScriptUrl)) as {
      STRUCTURAL_SPECIALTIES: Array<{
        slug: string;
        name: string;
        isPilot: boolean;
        sortOrder: number;
      }>;
    };

    expect(cliModule.STRUCTURAL_SPECIALTIES).toEqual(
      tsRows.map(({ slug, name, isPilot, sortOrder }) => ({
        slug,
        name,
        isPilot,
        sortOrder,
      })),
    );
  });

  it("isola createServerVerifiedActorContext fora de src/db/index.ts e src/db/actor.ts (C1) e rejeita literais forjados", () => {
    expect("createServerVerifiedActorContext" in dbBarrel).toBe(false);
    expect("createServerVerifiedActorContext" in actorPublic).toBe(false);

    expect(() => assertValidActorContext(ANONYMOUS_ACTOR)).not.toThrow();

    const verifiedReviewer = createServerVerifiedActorContext({
      actorId: "usr_123",
      role: "clinical_reviewer",
    });
    expect(() => assertValidActorContext(verifiedReviewer)).not.toThrow();

    const forgedLiteral = {
      kind: "authenticated",
      actorId: "usr_123",
      role: "admin",
    };
    expect(() => assertValidActorContext(forgedLiteral)).toThrow(
      /Unverified ActorContext rejected/i,
    );

    expect(() =>
      createServerVerifiedActorContext({
        actorId: "   ",
        role: "reader",
      }),
    ).toThrow();

    expect(() =>
      createServerVerifiedActorContext({
        actorId: "usr_123",
        role: "superadmin" as unknown as "reader",
      }),
    ).toThrow();
  });

  it("executa withActorTransaction via Drizzle db.transaction com set_config parametrizado e SAVEPOINT em transacoes aninhadas", async () => {
    const fake = createFakePgClient();
    const actor = createServerVerifiedActorContext({
      actorId: "usr_abc",
      role: "reader",
    });

    const result = await withActorTransaction(
      actor,
      async (tx) => {
        await tx.transaction(async (nestedTx) => {
          await nestedTx.execute(sql`SELECT 1`);
        });
        return "nested-ok";
      },
      {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app@hyperdrive.local/db",
          },
        },
        clientFactory: () => fake.client,
      },
    );

    expect(result).toBe("nested-ok");
    expect(fake.connected).toBe(true);
    expect(fake.ended).toBe(true);
    expect(fake.queries).toEqual([
      { text: "begin", values: [] },
      {
        text: "SELECT pg_catalog.set_config('app.actor_id', $1, true)",
        values: ["usr_abc"],
      },
      {
        text: "SELECT pg_catalog.set_config('app.actor_role', $1, true)",
        values: ["reader"],
      },
      { text: "savepoint sp1", values: [] },
      { text: "SELECT 1", values: [] },
      { text: "release savepoint sp1", values: [] },
      { text: "commit", values: [] },
    ]);
  });

  it("executa ROLLBACK em erro do callback e encerra o client mesmo quando client.connect() falha", async () => {
    const fakeQueryErr = createFakePgClient();
    await expect(
      withActorTransaction(
        ANONYMOUS_ACTOR,
        async () => {
          throw new Error("simulated query failure");
        },
        {
          env: {
            HYPERDRIVE: {
              connectionString: "postgresql://clinbase_app@hyperdrive.local/db",
            },
          },
          clientFactory: () => fakeQueryErr.client,
        },
      ),
    ).rejects.toThrow("simulated query failure");

    expect(fakeQueryErr.ended).toBe(true);
    expect(fakeQueryErr.queries.map((q) => q.text)).toEqual([
      "begin",
      "SELECT pg_catalog.set_config('app.actor_id', $1, true)",
      "SELECT pg_catalog.set_config('app.actor_role', $1, true)",
      "rollback",
    ]);

    const fakeConnectErr = createFakePgClient({ failOnConnect: true });
    await expect(
      withActorTransaction(ANONYMOUS_ACTOR, async () => "never", {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app@hyperdrive.local/db",
          },
        },
        clientFactory: () => fakeConnectErr.client,
      }),
    ).rejects.toThrow("simulated connect failure");
    expect(fakeConnectErr.ended).toBe(true);

    const fakeNeverUsed = createFakePgClient();
    await expect(
      withActorTransaction(
        {
          kind: "authenticated",
          actorId: "u1",
          role: "admin",
        } as unknown as VerifiedActorContext,
        async () => "never",
        {
          env: {
            HYPERDRIVE: {
              connectionString: "postgresql://clinbase_app@hyperdrive.local/db",
            },
          },
          clientFactory: () => fakeNeverUsed.client,
        },
      ),
    ).rejects.toThrow(/Unverified ActorContext rejected/i);
    expect(fakeNeverUsed.connected).toBe(false);
  });

  it("executa withAuthTransaction via Drizzle com HYPERDRIVE_AUTH e app.auth_subject_id parametrizado", async () => {
    const fake = createFakePgClient();
    let receivedUrl = "";

    const value = await withAuthTransaction(async () => "auth-ok", {
      authSubjectId: "usr_signup_42",
      env: {
        HYPERDRIVE: {
          connectionString: "postgresql://clinbase_app@hyperdrive.local/db",
        },
        HYPERDRIVE_AUTH: {
          connectionString: "postgresql://clinbase_auth@hyperdrive.local/db",
        },
      },
      clientFactory: (url) => {
        receivedUrl = url;
        return fake.client;
      },
    });

    expect(value).toBe("auth-ok");
    expect(receivedUrl).toContain("clinbase_auth");
    expect(fake.ended).toBe(true);
    expect(fake.queries).toEqual([
      { text: "begin", values: [] },
      {
        text: "SELECT pg_catalog.set_config('app.auth_subject_id', $1, true)",
        values: ["usr_signup_42"],
      },
      { text: "commit", values: [] },
    ]);
  });

  it("nunca usa DIRECT_DATABASE_URL no runtime e bloqueia localFallbackUrl em producao", () => {
    process.env.DIRECT_DATABASE_URL =
      "postgresql://clinbase_migrator:secret@neon.example/clinbase";
    delete process.env.LOCAL_APP_DATABASE_URL;
    delete process.env.LOCAL_AUTH_DATABASE_URL;

    expect(() => resolveAppConnectionString({})).toThrow(
      /never uses DIRECT_DATABASE_URL/i,
    );
    expect(() => resolveAuthConnectionString({})).toThrow(
      /never uses DIRECT_DATABASE_URL/i,
    );

    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    expect(() =>
      resolveAppConnectionString({
        localFallbackUrl: "postgresql://clinbase_app@localhost/clinbase",
      }),
    ).toThrow(/localFallbackUrl cannot be used in production/i);
    expect(() =>
      resolveAuthConnectionString({
        localFallbackUrl: "postgresql://clinbase_auth@localhost/clinbase",
      }),
    ).toThrow(/localFallbackUrl cannot be used in production/i);

    const runtimeSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/db/runtime.ts"),
      "utf8",
    );
    expect(runtimeSource).not.toContain("process.env.DIRECT_DATABASE_URL");

    const barrelSource = fs.readFileSync(
      path.resolve(process.cwd(), "src/db/index.ts"),
      "utf8",
    );
    expect(barrelSource).not.toContain("migrator");
    expect(barrelSource).not.toContain("verified-actor");
  });

  it("endurece drizzle.config.ts e env-guard.mjs (E1): exige ambiente explicito em comandos de banco e valida producao/pooler mesmo sem CLINBASE_DB_ENV", () => {
    // Offline (generate/check) sem credenciais funciona localmente
    expect(
      resolveDrizzleKitDatabaseUrl({}, ["node", "drizzle-kit", "check"]),
    ).toBe("");
    expect(
      resolveDrizzleKitDatabaseUrl({}, ["node", "drizzle-kit", "generate"]),
    ).toBe("");

    // Mesmo sem CLINBASE_DB_ENV, se DIRECT_DATABASE_URL apontar para prod, falha imediatamente
    expect(() =>
      resolveDrizzleKitDatabaseUrl(
        {
          DIRECT_DATABASE_URL:
            "postgresql://clinbase_migrator:secret@ep-x.sa-east-1.aws.neon.tech/clinbase_prod",
        },
        ["node", "drizzle-kit", "check"],
      ),
    ).toThrow(/marcador de producao/i);

    // Chamada direta a drizzle-kit migrate/push sem CLINBASE_DB_ENV e bloqueada
    expect(() =>
      resolveDrizzleKitDatabaseUrl(
        {
          DIRECT_DATABASE_URL:
            "postgresql://clinbase_migrator:secret@ep-dev.sa-east-1.aws.neon.tech/clinbase_dev",
        },
        ["node", "drizzle-kit", "migrate"],
      ),
    ).toThrow(/defina CLINBASE_DB_ENV/i);

    expect(() =>
      resolveDrizzleKitDatabaseUrl(
        {
          DIRECT_DATABASE_URL:
            "postgresql://clinbase_migrator:secret@ep-dev.sa-east-1.aws.neon.tech/clinbase_dev",
        },
        ["node", "drizzle-kit", "push"],
      ),
    ).toThrow(/defina CLINBASE_DB_ENV/i);

    // Producao sem aprovacao formal bloqueada
    expect(() =>
      resolveDrizzleKitDatabaseUrl(
        {
          CLINBASE_DB_ENV: "production",
          DIRECT_DATABASE_URL:
            "postgresql://clinbase_migrator:secret@ep-p.sa-east-1.aws.neon.tech/clinbase_prod",
        },
        ["node", "drizzle-kit", "migrate"],
      ),
    ).toThrow(/aprovacao manual formal/i);

    // Dev valido com endpoint direto nao-poolado e aceito
    const devUrl =
      "postgresql://clinbase_migrator:secret@ep-dev.sa-east-1.aws.neon.tech/clinbase_dev?sslmode=require";
    expect(
      resolveDrizzleKitDatabaseUrl(
        {
          CLINBASE_DB_ENV: "dev",
          DIRECT_DATABASE_URL_DEV: devUrl,
        },
        ["node", "drizzle-kit", "migrate"],
      ),
    ).toBe(devUrl);

    // Validacao de coerencia e mascara de senha no env-guard e migrator
    expect(assertSafeMigrationEnvironment("dev")).toBe("dev");
    expect(() =>
      assertSafeMigrationEnvironment("staging", { configuredEnv: "dev" }),
    ).toThrow(/Environment mismatch/i);
    expect(() =>
      parseAndValidateDirectDatabaseUrl(
        "postgresql://clinbase_migrator:secret@ep-dev-pooler.sa-east-1.aws.neon.tech/clinbase_dev",
        "dev",
      ),
    ).toThrow(/unpooled direct endpoint/i);

    const resolved = resolveMigrationTarget(
      {
        CLINBASE_DB_ENV: "dev",
        DIRECT_DATABASE_URL_DEV: devUrl,
      },
      { requestedEnv: "dev" },
    );
    expect(resolved.targetSummary.host).toBe(
      "ep-dev.sa-east-1.aws.neon.tech",
    );

    const cliTarget = resolveSafeCliTarget("dev", {
      CLINBASE_DB_ENV: "dev",
      DIRECT_DATABASE_URL_DEV:
        "postgresql://clinbase_migrator:secret_value_123@ep-dev.sa-east-1.aws.neon.tech/clinbase_dev?sslmode=require",
    });
    const formatted = formatSafeTargetSummary(cliTarget);
    expect(formatted).toContain("ep-dev.sa-east-1.aws.neon.tech:5432");
    expect(formatted).toContain("banco=clinbase_dev");
    expect(formatted).not.toContain("secret_value_123");
    expect(formatted).not.toContain("sslmode");
  });

  it("audita estaticamente as migracoes SQL apos correcoes F1, A1, B1 e B2", () => {
    const migrationsDir = path.resolve(process.cwd(), "drizzle/migrations");
    const journal = JSON.parse(
      fs.readFileSync(path.join(migrationsDir, "meta/_journal.json"), "utf8"),
    ) as { entries: Array<{ tag: string }> };

    expect(journal.entries.map((e) => e.tag)).toEqual([
      "0000_initial_schema",
      "0001_roles_triggers_rls_and_indexes",
      "0002_align_auth_accounts_better_auth",
      "0003_auth_user_atomic_profile_trigger",
      "0004_expand_user_profile_and_interests",
      "0005_editorial_workflow_support",
      "0006_scientific_intelligence_and_sus",
      "0007_source_registry_lifecycle",
      "0008_continuous_scientific_monitoring",
      "0009_monitoring_precision_and_system_actor",
      "0010_pharmacology_official_catalog_and_ingestion",
      "0011_stage10_pharmacology_identity_quarantine_monographs",
      "0012_harden_pharmacology_child_rls",
    ]);

    const sql0 = fs.readFileSync(
      path.join(migrationsDir, "0000_initial_schema.sql"),
      "utf8",
    );
    const sql1 = fs.readFileSync(
      path.join(migrationsDir, "0001_roles_triggers_rls_and_indexes.sql"),
      "utf8",
    );
    const sql2 = fs.readFileSync(
      path.join(migrationsDir, "0002_align_auth_accounts_better_auth.sql"),
      "utf8",
    );
    const sql3 = fs.readFileSync(
      path.join(migrationsDir, "0003_auth_user_atomic_profile_trigger.sql"),
      "utf8",
    );
    const sql4 = fs.readFileSync(
      path.join(migrationsDir, "0004_expand_user_profile_and_interests.sql"),
      "utf8",
    );
    const sql5 = fs.readFileSync(
      path.join(migrationsDir, "0005_editorial_workflow_support.sql"),
      "utf8",
    );
    const sql6 = fs.readFileSync(
      path.join(migrationsDir, "0006_scientific_intelligence_and_sus.sql"),
      "utf8",
    );
    expect(sql4).toContain("ALTER TABLE public.profile_specialty_interests ENABLE ROW LEVEL SECURITY;");
    expect(sql4).toContain("ALTER TABLE public.profile_specialty_interests FORCE ROW LEVEL SECURITY;");
    expect(sql4).toContain("REVOKE ALL ON TABLE public.profile_specialty_interests FROM PUBLIC, clinbase_auth;");
    expect(sql5).toContain("CREATE TRIGGER trg_diseases_protect_review_fields");
    expect(sql5).toContain("REVOKE ALL ON FUNCTION public.protect_disease_review_fields()");
    for (const sciTable of [
      "source_organizations",
      "source_organization_specialties",
      "clinical_claims",
      "claim_source_links",
      "brazilian_applicability_assessments",
      "rename_entries",
      "guideline_algorithms",
      "source_verification_logs",
      "scientific_monitoring_events",
    ]) {
      expect(sql6).toContain(`ALTER TABLE public.${sciTable} ENABLE ROW LEVEL SECURITY;`);
      expect(sql6).toContain(`ALTER TABLE public.${sciTable} FORCE ROW LEVEL SECURITY;`);
    }
    expect(sql6).toContain("REVOKE UPDATE, DELETE ON TABLE public.source_verification_logs FROM clinbase_app;");
    expect(sql6).toContain("CREATE TRIGGER trg_source_verification_logs_immutable");
    const combinedSql = `${sql0}\n${sql1}\n${sql2}\n${sql3}\n${sql4}\n${sql5}\n${sql6}`;
    const sqlWithoutComments = combinedSql.replace(/--.*$/gm, "");

    // 0002: alinhamento de auth_accounts com campos Better Auth
    for (const col of [
      '"id_token"',
      '"access_token_expires_at"',
      '"refresh_token_expires_at"',
      '"scope"',
    ]) {
      expect(sql2).toContain(col);
    }

    // 0003: trigger atomico AFTER INSERT ON auth.auth_users sem SECURITY DEFINER
    expect(sql3).toContain("CREATE OR REPLACE FUNCTION public.create_initial_profile_for_auth_user()");
    expect(sql3).toContain("SET search_path = pg_catalog, public");
    expect(sql3).toContain("pg_catalog.set_config('app.auth_subject_id', NEW.id, true)");
    expect(sql3).toContain("VALUES (NEW.id, resolved_full_name, 'reader')");
    expect(sql3).toContain("CREATE TRIGGER trg_auth_users_create_initial_profile");
    expect(sql3).toContain("AFTER INSERT ON auth.auth_users");
    expect(sql3).toContain("REVOKE ALL ON FUNCTION public.create_initial_profile_for_auth_user()");
    expect(sql3).toContain("FROM PUBLIC, clinbase_auth, clinbase_app");

    // Zero SECURITY DEFINER, zero senhas hardcoded, zero referencias legadas, zero RAISE NOTICE silencioso
    expect(sqlWithoutComments).not.toMatch(/SECURITY\s+DEFINER/i);
    expect(sqlWithoutComments).not.toMatch(/PASSWORD\s+'/i);
    expect(combinedSql).not.toMatch(/Supabase|PostgREST|Supavisor/i);
    expect(sql1.replace(/--.*$/gm, "")).not.toMatch(/RAISE\s+NOTICE/i);

    // F1: NUNCA revogar ALL FUNCTIONS IN SCHEMA public (preserva extensoes unaccent/pg_trgm/pgcrypto)
    expect(sql1).not.toMatch(/REVOKE\s+ALL\s+ON\s+ALL\s+FUNCTIONS\s+IN\s+SCHEMA\s+public/i);
    expect(sql1).not.toMatch(/GRANT\s+EXECUTE[\s\S]{0,120}\bTO\s+PUBLIC\b/i);
    expect(sql1).toContain("REVOKE ALL ON FUNCTION");
    for (const customFnSig of [
      "public.immutable_unaccent(text)",
      "public.current_actor_role()",
      "public.current_actor_id()",
      "public.current_auth_subject_id()",
      "public.sync_search_document_vectors()",
      "public.prevent_immutable_mutation()",
      "public.lock_profiles_admin_guard()",
      "public.protect_profile_role_change()",
      "public.verify_active_admin_remains()",
      "public.protect_published_version_mutation()",
      "public.prevent_disease_hierarchy_cycle()",
    ]) {
      expect(sql1).toContain(customFnSig);
    }
    expect(sql1).toContain(
      "ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;",
    );

    // A1: advisory lock em BEFORE STATEMENT (antes de row locks) + AFTER UPDATE/DELETE com transition tables
    expect(sql1).not.toMatch(/FOR\s+UPDATE;/i);
    expect(sql1).toContain("CREATE TRIGGER trg_profiles_lock_admin_guard");
    expect(sql1).toContain(
      "BEFORE UPDATE OR DELETE ON public.profiles\nFOR EACH STATEMENT",
    );
    expect(sql1).toContain("pg_catalog.pg_advisory_xact_lock");
    expect(sql1).toContain(
      "CREATE TRIGGER trg_profiles_verify_last_admin_after_update",
    );
    expect(sql1).toContain(
      "AFTER UPDATE ON public.profiles\nREFERENCING OLD TABLE AS old_rows\nFOR EACH STATEMENT",
    );
    expect(sql1).toContain(
      "CREATE TRIGGER trg_profiles_verify_last_admin_after_delete",
    );
    expect(sql1).toContain(
      "AFTER DELETE ON public.profiles\nREFERENCING OLD TABLE AS old_rows\nFOR EACH STATEMENT",
    );
    expect(sql1).toContain(
      "CREATE POLICY profiles_migrator_admin_integrity_check",
    );

    // B1: editor bloqueado de alterar diretamente qualquer entidade raiz publicada (published_version_id IS NOT NULL)
    expect(sql1).toContain(
      "Forbidden: editors cannot directly modify published or archived clinical entities.",
    );
    for (const rootPolicy of [
      "diseases_update_editorial",
      "medications_update_editorial",
      "prescription_templates_update_editorial",
      "medical_document_guides_update_editorial",
    ]) {
      const match = sql1.match(
        new RegExp(`CREATE POLICY ${rootPolicy}[\\s\\S]*?;`),
      );
      expect(match?.[0]).toBeTruthy();
      expect(match?.[0]).toContain("published_version_id IS NULL");
      expect(match?.[0]).not.toContain("'draft', 'in_review', 'published'");
    }

    // B2: editor nao pode atualizar public.sources vinculada a conteudo publicado
    expect(sql1).toContain("CREATE POLICY sources_update_publishers");
    expect(sql1).toContain(
      "CREATE POLICY sources_update_editor_unpublished_only",
    );
    expect(sql1).not.toContain("CREATE POLICY sources_update_editorial");

    // Todas as 25 tabelas em public devem ter ENABLE + FORCE ROW LEVEL SECURITY
    for (const tableName of PUBLIC_TABLE_NAMES) {
      expect(sql1).toContain(
        `ALTER TABLE public.${tableName} ENABLE ROW LEVEL SECURITY;`,
      );
      expect(sql1).toContain(
        `ALTER TABLE public.${tableName} FORCE ROW LEVEL SECURITY;`,
      );
    }

    // TODA politica CREATE POLICY em 0001 deve explicitar TO clinbase_app, TO clinbase_auth ou TO CURRENT_USER
    const policyStatements = sql1
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter((s) => s.includes("CREATE POLICY "));

    expect(policyStatements.length).toBeGreaterThanOrEqual(70);
    for (const stmt of policyStatements) {
      expect(stmt).toMatch(/\bTO\s+(clinbase_app|clinbase_auth|CURRENT_USER)\b/);
    }
  });
});
