import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import dotenv from "dotenv";
import pg from "pg";

const root = process.cwd();
let failures = 0;

function pass(label, detail = "") {
  console.log(`[OK]   ${label}${detail ? ` — ${detail}` : ""}`);
}

function warn(label, detail = "") {
  console.log(`[WARN] ${label}${detail ? ` — ${detail}` : ""}`);
}

function fail(label, detail = "") {
  failures += 1;
  console.error(`[FAIL] ${label}${detail ? ` — ${detail}` : ""}`);
}

function parseEnvFile(relPath) {
  const fullPath = path.join(root, relPath);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  return dotenv.parse(fs.readFileSync(fullPath, "utf8"));
}

function inspectDbUrl(raw, expectedUser, expectedDb) {
  if (!raw) return { ok: false, reason: "variável ausente ou vazia" };
  try {
    const parsed = new URL(raw);
    const dbName = parsed.pathname.replace(/^\//, "");
    if (parsed.username !== expectedUser) {
      return {
        ok: false,
        reason: `role incorreta (${parsed.username}); esperado ${expectedUser}`,
      };
    }
    if (dbName !== expectedDb) {
      return {
        ok: false,
        reason: `banco incorreto (${dbName}); esperado ${expectedDb}`,
      };
    }
    if (parsed.hostname.includes("-pooler")) {
      return {
        ok: false,
        reason: "host pooler detectado; use o endpoint direto do Neon",
      };
    }
    return { ok: true, host: parsed.hostname, dbName, user: parsed.username };
  } catch {
    return { ok: false, reason: "formato de URL inválido" };
  }
}

async function main() {
  console.log("=== CLINBASE — Verificação do Ambiente de Desenvolvimento ===\n");

  // 1. Node.js
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (nodeMajor >= 20) {
    pass("Node.js", `v${process.versions.node}`);
  } else {
    fail("Node.js", `v${process.versions.node} (requer Node.js 20+ LTS)`);
  }

  // 2. Arquivos de configuracao local
  const envLocal = parseEnvFile(".env.local");
  const devVars = parseEnvFile(".dev.vars");

  if (envLocal) {
    pass(".env.local encontrado", "usado por `npm run dev` (porta 3000)");
  } else {
    fail(".env.local ausente", "crie a partir de .env.example com as credenciais dev");
  }

  if (devVars) {
    pass(".dev.vars encontrado", "usado por `npm run preview:cf` (porta 8787)");
  } else {
    warn(".dev.vars ausente", "opcional para `npm run dev`; necessário para `npm run preview:cf`");
  }

  // 3. Garantir que arquivos sensiveis continuam ignorados pelo Git
  const gitCheck = spawnSync("git", ["check-ignore", ".env.local", ".dev.vars"], {
    cwd: root,
    encoding: "utf8",
  });
  if (gitCheck.status === 0) {
    pass("Proteção Git (.gitignore)", ".env.local e .dev.vars estão ignorados");
  } else {
    warn("Proteção Git", "não foi possível confirmar git check-ignore");
  }

  // 4. Validacao semantica de variaveis (sem exibir segredos)
  if (envLocal) {
    if (envLocal.CLINBASE_DB_ENV === "dev") {
      pass("Ambiente de banco", "CLINBASE_DB_ENV=dev");
    } else {
      fail("Ambiente de banco", `CLINBASE_DB_ENV=${envLocal.CLINBASE_DB_ENV ?? "(vazio)"} (esperado dev)`);
    }

    if (envLocal.BETTER_AUTH_SECRET && envLocal.BETTER_AUTH_SECRET.length >= 32) {
      pass("BETTER_AUTH_SECRET", "configurado (>= 32 caracteres)");
    } else {
      fail("BETTER_AUTH_SECRET", "ausente ou menor que 32 caracteres");
    }

    if (envLocal.BETTER_AUTH_URL === "http://localhost:3000") {
      pass("BETTER_AUTH_URL (.env.local)", "http://localhost:3000");
    } else {
      warn(
        "BETTER_AUTH_URL (.env.local)",
        `valor atual: ${envLocal.BETTER_AUTH_URL ?? "(vazio)"} (recomendado: http://localhost:3000)`,
      );
    }

    const appMeta = inspectDbUrl(
      envLocal.LOCAL_APP_DATABASE_URL,
      "clinbase_app",
      "clinbase_dev",
    );
    if (appMeta.ok) {
      pass("LOCAL_APP_DATABASE_URL", `role=${appMeta.user}, db=${appMeta.dbName} (endpoint direto)`);
    } else {
      fail("LOCAL_APP_DATABASE_URL", appMeta.reason);
    }

    const authMeta = inspectDbUrl(
      envLocal.LOCAL_AUTH_DATABASE_URL,
      "clinbase_auth",
      "clinbase_dev",
    );
    if (authMeta.ok) {
      pass("LOCAL_AUTH_DATABASE_URL", `role=${authMeta.user}, db=${authMeta.dbName} (endpoint direto)`);
    } else {
      fail("LOCAL_AUTH_DATABASE_URL", authMeta.reason);
    }

    if (
      envLocal.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE &&
      envLocal.CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE_AUTH
    ) {
      pass("Overrides Hyperdrive em .env.local", "configurados para `next dev`");
    } else {
      fail(
        "Overrides Hyperdrive em .env.local",
        "defina CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE e _HYPERDRIVE_AUTH",
      );
    }

    // 5. Teste de conexao real com Neon clinbase_dev (clinbase_app + RLS e clinbase_auth)
    if (appMeta.ok) {
      const client = new pg.Client({
        connectionString: envLocal.LOCAL_APP_DATABASE_URL,
        connectionTimeoutMillis: 10000,
      });
      try {
        await client.connect();
        await client.query("BEGIN");
        await client.query("SELECT pg_catalog.set_config('app.actor_role', 'anon', true)");
        const res = await client.query(`
          SELECT
            current_user AS role_name,
            current_database() AS db_name,
            (SELECT count(*)::int FROM public.specialties WHERE is_active = true) AS active_specialties
        `);
        await client.query("COMMIT");
        const row = res.rows[0];
        pass(
          "Conexão Neon (clinbase_app + RLS)",
          `db=${row.db_name}, role=${row.role_name}, especialidades ativas=${row.active_specialties}`,
        );
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        fail(
          "Conexão Neon (clinbase_app)",
          err instanceof Error ? err.code || err.message : "falha ao conectar",
        );
      } finally {
        await client.end().catch(() => {});
      }
    }

    if (authMeta.ok) {
      const client = new pg.Client({
        connectionString: envLocal.LOCAL_AUTH_DATABASE_URL,
        connectionTimeoutMillis: 10000,
      });
      try {
        await client.connect();
        const res = await client.query(`
          SELECT
            current_user AS role_name,
            current_database() AS db_name,
            (SELECT count(*)::int FROM auth.auth_users) AS registered_users
        `);
        const row = res.rows[0];
        pass(
          "Conexão Neon (clinbase_auth)",
          `db=${row.db_name}, role=${row.role_name}, usuários dev=${row.registered_users}`,
        );
      } catch (err) {
        fail(
          "Conexão Neon (clinbase_auth)",
          err instanceof Error ? err.code || err.message : "falha ao conectar",
        );
      } finally {
        await client.end().catch(() => {});
      }
    }
  }

  console.log("");
  if (failures === 0) {
    console.log("Ambiente pronto. Execute `npm run dev` e abra http://localhost:3000.");
  } else {
    console.error(`Foram encontrados ${failures} problema(s). Corrija antes de iniciar.`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[FAIL] Erro inesperado na verificação:", err?.message || err);
  process.exit(1);
});
