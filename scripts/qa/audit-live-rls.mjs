import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import pg from "pg";

const root = process.cwd();
const requireDb = process.argv.includes("--require-db");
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

function loadAppDbUrl() {
  if (process.env.LOCAL_APP_DATABASE_URL) {
    return process.env.LOCAL_APP_DATABASE_URL;
  }
  const envPath = path.join(root, ".env.local");
  if (!fs.existsSync(envPath)) return null;
  const parsed = dotenv.parse(fs.readFileSync(envPath, "utf8"));
  return parsed.LOCAL_APP_DATABASE_URL || null;
}

function assertDevAppUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  const dbName = parsed.pathname.replace(/^\//, "");
  if (parsed.username !== "clinbase_app") {
    throw new Error(`Role não permitida (${parsed.username}); esperado clinbase_app.`);
  }
  if (dbName !== "clinbase_dev") {
    throw new Error(`Banco não permitido (${dbName}); auditoria live opera exclusivamente em clinbase_dev.`);
  }
  if (parsed.hostname.includes("-pooler")) {
    throw new Error("Endpoint pooler detectado; utilize o endpoint direto do Neon.");
  }
  return { user: parsed.username, dbName };
}

async function runReadOnlyTx(client, role, fn) {
  await client.query("BEGIN TRANSACTION READ ONLY");
  try {
    if (role !== null) {
      await client.query("SELECT pg_catalog.set_config('app.actor_role', $1, true)", [role]);
    }
    return await fn();
  } finally {
    await client.query("ROLLBACK").catch(() => {});
  }
}

async function main() {
  console.log("=== CLINBASE — Auditoria Live Read-Only (RLS, Isolamento e Integridade em clinbase_dev) ===\n");

  const dbUrl = loadAppDbUrl();
  if (!dbUrl) {
    if (requireDb) {
      fail("LOCAL_APP_DATABASE_URL ausente", "defina em .env.local para executar com --require-db");
      process.exitCode = 1;
      return;
    }
    warn("Auditoria live ignorada", "LOCAL_APP_DATABASE_URL ausente (use --require-db para tornar obrigatório)");
    return;
  }

  let meta;
  try {
    meta = assertDevAppUrl(dbUrl);
    pass("Guarda de ambiente", `role=${meta.user}, db=${meta.dbName}, modo=READ ONLY`);
  } catch (err) {
    fail("Guarda de ambiente", err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
    return;
  }

  const client = new pg.Client({
    connectionString: dbUrl,
    connectionTimeoutMillis: 10000,
  });

  try {
    await client.connect();

    // 1. Cobertura real ENABLE/FORCE RLS e zero SECURITY DEFINER no catalogo PostgreSQL
    await runReadOnlyTx(client, "anon", async () => {
      const rlsRes = await client.query(`
        SELECT
          count(*)::int AS total_tables,
          count(*) FILTER (WHERE c.relrowsecurity)::int AS enabled_rls,
          count(*) FILTER (WHERE c.relforcerowsecurity)::int AS forced_rls
        FROM pg_catalog.pg_class c
        JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
      `);
      const r = rlsRes.rows[0];
      if (r.total_tables > 0 && r.total_tables === r.enabled_rls && r.total_tables === r.forced_rls) {
        pass("Cobertura real ENABLE + FORCE RLS", `${r.forced_rls}/${r.total_tables} tabelas public`);
      } else {
        fail(
          "Cobertura real ENABLE + FORCE RLS",
          `total=${r.total_tables}, enabled=${r.enabled_rls}, forced=${r.forced_rls}`,
        );
      }

      const secDefRes = await client.query(`
        SELECT count(*)::int AS sec_def_count
        FROM pg_catalog.pg_proc p
        JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('public', 'auth') AND p.prosecdef = true
      `);
      if (secDefRes.rows[0].sec_def_count === 0) {
        pass("Zero funções SECURITY DEFINER no banco", "schemas public e auth");
      } else {
        fail("Funções SECURITY DEFINER encontradas", `quantidade=${secDefRes.rows[0].sec_def_count}`);
      }
    });

    // 2. Default-deny com role inválida
    await runReadOnlyTx(client, "invalid_role", async () => {
      const res = await client.query(`
        SELECT
          (SELECT count(*)::int FROM public.diseases) AS diseases_cnt,
          (SELECT count(*)::int FROM public.active_ingredients) AS ingredients_cnt,
          (SELECT count(*)::int FROM public.medications) AS meds_cnt
      `);
      const row = res.rows[0];
      if (row.diseases_cnt === 0 && row.ingredients_cnt === 0 && row.meds_cnt === 0) {
        pass("Default-deny (role inválida)", "0 linhas visíveis em diseases, active_ingredients e medications");
      } else {
        fail(
          "Falha no default-deny",
          `diseases=${row.diseases_cnt}, ingredients=${row.ingredients_cnt}, meds=${row.meds_cnt}`,
        );
      }
    });

    // 3. Isolamento de visitante anônimo (quarentena, rascunhos, ingestão e monitoramento)
    await runReadOnlyTx(client, "anon", async () => {
      const res = await client.query(`
        SELECT
          (SELECT count(*)::int FROM public.anvisa_regulatory_products
            WHERE quarantine_status NOT IN ('none', 'resolved_confirmed')) AS leaked_quarantine,
          (SELECT count(*)::int FROM public.medications
            WHERE editorial_status <> 'published') AS leaked_draft_meds,
          (SELECT count(*)::int FROM public.medication_dosages
            WHERE clinical_review_status <> 'clinically_reviewed') AS leaked_draft_dosages,
          (SELECT count(*)::int FROM public.medication_interactions
            WHERE editorial_status <> 'published') AS leaked_draft_interactions,
          (SELECT count(*)::int FROM public.pharmacology_ingestion_runs) AS leaked_ingestion_runs,
          (SELECT count(*)::int FROM public.scientific_monitoring_events) AS leaked_monitoring_events,
          (SELECT count(*)::int FROM public.diseases WHERE published_version_id IS NULL) AS leaked_draft_diseases
      `);
      const row = res.rows[0];
      const totalLeaks =
        row.leaked_quarantine +
        row.leaked_draft_meds +
        row.leaked_draft_dosages +
        row.leaked_draft_interactions +
        row.leaked_ingestion_runs +
        row.leaked_monitoring_events +
        row.leaked_draft_diseases;

      if (totalLeaks === 0) {
        pass(
          "Isolamento RLS para anon",
          "0 vazamentos de quarentena, rascunhos, monografias, ingestão ou monitoramento",
        );
      } else {
        fail("Vazamento RLS para anon", JSON.stringify(row));
      }
    });

    // 4. Integridade de snapshots publicados e contadores editoriais/farmacológicos (leitura admin)
    await runReadOnlyTx(client, "admin", async () => {
      const snapRes = await client.query(`
        SELECT
          d.slug,
          cv.version_number,
          octet_length(cv.published_snapshot::text)::int AS snapshot_bytes
        FROM public.diseases d
        LEFT JOIN public.content_versions cv ON cv.id = d.published_version_id
        WHERE d.published_version_id IS NOT NULL
        ORDER BY d.slug
      `);
      const brokenSnaps = snapRes.rows.filter((r) => !r.snapshot_bytes || r.snapshot_bytes <= 0);
      if (snapRes.rows.length > 0 && brokenSnaps.length === 0) {
        const summary = snapRes.rows
          .map((r) => `${r.slug} v${r.version_number} (${r.snapshot_bytes} B)`)
          .join(", ");
        pass("Integridade de snapshots publicados", summary);
      } else {
        fail("Snapshots publicados inválidos ou ausentes", JSON.stringify(snapRes.rows));
      }

      const orphanAssess = await client.query(`
        SELECT count(*)::int AS orphan_count
        FROM public.brazilian_applicability_assessments
        WHERE disease_id IS NULL
      `);
      if (orphanAssess.rows[0].orphan_count === 0) {
        pass("Avaliações brasileiras vinculadas", "0 registros sem disease_id");
      } else {
        fail("Avaliações brasileiras sem disease_id", `${orphanAssess.rows[0].orphan_count} registros`);
      }

      const countsRes = await client.query(`
        SELECT
          (SELECT count(*)::int FROM public.specialties WHERE is_active = true) AS specialties,
          (SELECT count(*)::int FROM public.diseases) AS diseases,
          (SELECT count(*)::int FROM public.active_ingredients) AS ingredients,
          (SELECT count(*)::int FROM public.anvisa_regulatory_products) AS presentations,
          (SELECT count(*)::int FROM public.anvisa_regulatory_products
            WHERE quarantine_status = 'quarantined') AS quarantined,
          (SELECT count(*)::int FROM public.medications) AS monographs
      `);
      const c = countsRes.rows[0];
      pass(
        "Resumo estrutural clinbase_dev",
        `especialidades=${c.specialties}, capítulos=${c.diseases}, ingredientes=${c.ingredients}, apresentações=${c.presentations}, quarentena=${c.quarantined}, monografias=${c.monographs}`,
      );
    });
  } catch (err) {
    fail("Conexão/execução em clinbase_dev", err instanceof Error ? err.message : String(err));
  } finally {
    await client.end().catch(() => {});
  }

  console.log("");
  if (failures === 0) {
    console.log("Auditoria live read-only aprovada (0 falhas).");
  } else {
    console.error(`Auditoria live read-only reprovada com ${failures} falha(s).`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("[FAIL] Erro inesperado na auditoria live:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
