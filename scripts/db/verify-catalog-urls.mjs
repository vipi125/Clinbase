import process from "node:process";
import { Client } from "pg";
import {
  formatSafeTargetSummary,
  loadLocalCliEnv,
  resolveSafeCliTarget,
} from "./env-guard.mjs";

loadLocalCliEnv();

async function checkUrlStatus(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    let res = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "CLINBASE-Scientific-Verifier/1.0 (+https://clinbase.local)",
        Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
      },
    });
    if (res.status === 405 || res.status === 400) {
      res = await fetch(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "CLINBASE-Scientific-Verifier/1.0 (+https://clinbase.local)",
          Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        },
      });
    }
    return { status: res.status, error: null };
  } catch (err) {
    return {
      status: null,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function runVerification() {
  const target = resolveSafeCliTarget(process.argv[2], process.env);
  console.log(
    `[CLINBASE URL VERIFY] Alvo: ${formatSafeTargetSummary(target)}`,
  );

  const client = new Client({ connectionString: target.directDatabaseUrl });
  await client.connect();

  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_catalog.set_config('app.migration_seed', 'scientific_catalog', true)",
    );
    const { rows } = await client.query(
      `SELECT id, slug, official_url, verification_status
       FROM public.source_organizations
       WHERE is_active = true AND official_url IS NOT NULL
       ORDER BY slug`,
    );
    await client.query("COMMIT");

    const results = [];
    const concurrency = 10;
    for (let i = 0; i < rows.length; i += concurrency) {
      const batch = rows.slice(i, i + concurrency);
      const checked = await Promise.all(
        batch.map(async (row) => {
          const check = await checkUrlStatus(row.official_url);
          let nextStatus = "verification_failed";
          let note = check.error ?? `HTTP ${check.status}`;
          if (check.status && check.status >= 200 && check.status < 400) {
            nextStatus = "verified";
            note = `Verificação HTTP automatizada bem-sucedida (HTTP ${check.status}).`;
          } else if (check.status === 403 || check.status === 429) {
            nextStatus = "in_review";
            note = `Portal institucional respondeu HTTP ${check.status} (proteção anti-bot/WAF); requer confirmação manual no navegador.`;
          }
          return { ...row, httpStatus: check.status, nextStatus, note };
        }),
      );
      results.push(...checked);
    }

    await client.query("BEGIN");
    await client.query(
      "SELECT pg_catalog.set_config('app.migration_seed', 'scientific_catalog', true)",
    );

    const summary = { verified: 0, in_review: 0, verification_failed: 0 };
    for (const r of results) {
      summary[r.nextStatus] = (summary[r.nextStatus] || 0) + 1;
      await client.query(
        `UPDATE public.source_organizations
         SET verification_status = $2::public.source_verification_status,
             http_status_code = $3,
             last_verified_at = now(),
             updated_at = now()
         WHERE id = $1`,
        [r.id, r.nextStatus, r.httpStatus],
      );
      await client.query(
        `INSERT INTO public.source_verification_logs (
           organization_id, previous_status, new_status, http_status_code, verification_method, notes
         )
         VALUES ($1, $2::public.source_verification_status, $3::public.source_verification_status, $4, 'http_probe', $5)`,
        [r.id, r.verification_status, r.nextStatus, r.httpStatus, r.note],
      );
    }

    await client.query("COMMIT");
    console.log(
      `[CLINBASE URL VERIFY] Total=${results.length} | Summary=${JSON.stringify(summary)}`,
    );
    const failed = results.filter((r) => r.nextStatus === "verification_failed");
    if (failed.length > 0) {
      console.log(
        "[CLINBASE URL VERIFY] Falhas/Timeouts:",
        JSON.stringify(
          failed.map((f) => ({
            slug: f.slug,
            url: f.official_url,
            http: f.httpStatus,
            note: f.note,
          })),
        ),
      );
    }
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

await runVerification();
