import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import {
  formatSafeTargetSummary,
  loadLocalCliEnv,
  resolveSafeCliTarget,
} from "./env-guard.mjs";

loadLocalCliEnv();

// Taxonomia puramente estrutural (zero conteudo clinico ficticio).
// Paridade 1:1 com INITIAL_SPECIALTIES em src/domain/navigation.ts validada por teste automatizado.
export const STRUCTURAL_SPECIALTIES = [
  { slug: "cardiologia", name: "Cardiologia", isPilot: true, sortOrder: 1 },
  { slug: "clinica-medica", name: "Clínica Médica", isPilot: true, sortOrder: 2 },
  { slug: "emergencia", name: "Emergência", isPilot: true, sortOrder: 3 },
  { slug: "urologia", name: "Urologia", isPilot: true, sortOrder: 4 },
  { slug: "terapia-intensiva", name: "Terapia Intensiva", isPilot: false, sortOrder: 5 },
  { slug: "ginecologia-e-obstetricia", name: "Ginecologia e Obstetrícia", isPilot: false, sortOrder: 6 },
  { slug: "pediatria", name: "Pediatria", isPilot: false, sortOrder: 7 },
  { slug: "oftalmologia", name: "Oftalmologia", isPilot: false, sortOrder: 8 },
  { slug: "cirurgia", name: "Cirurgia", isPilot: false, sortOrder: 9 },
  { slug: "reumatologia", name: "Reumatologia", isPilot: false, sortOrder: 10 },
  { slug: "pneumologia", name: "Pneumologia", isPilot: false, sortOrder: 11 },
  { slug: "neurologia", name: "Neurologia", isPilot: false, sortOrder: 12 },
  { slug: "infectologia", name: "Infectologia", isPilot: false, sortOrder: 13 },
  { slug: "gastroenterologia", name: "Gastroenterologia", isPilot: false, sortOrder: 14 },
  { slug: "nefrologia", name: "Nefrologia", isPilot: false, sortOrder: 15 },
  { slug: "endocrinologia", name: "Endocrinologia", isPilot: false, sortOrder: 16 },
  { slug: "dermatologia", name: "Dermatologia", isPilot: false, sortOrder: 17 },
  { slug: "hematologia", name: "Hematologia", isPilot: false, sortOrder: 18 },
  { slug: "oncologia", name: "Oncologia", isPilot: false, sortOrder: 19 },
  { slug: "anestesiologia", name: "Anestesiologia", isPilot: false, sortOrder: 20 },
  { slug: "neurocirurgia", name: "Neurocirurgia", isPilot: false, sortOrder: 21 },
  { slug: "psiquiatria", name: "Psiquiatria", isPilot: false, sortOrder: 22 },
  { slug: "ortopedia", name: "Ortopedia", isPilot: false, sortOrder: 23 },
  { slug: "otorrinolaringologia", name: "Otorrinolaringologia", isPilot: false, sortOrder: 24 },
  { slug: "radiologia", name: "Radiologia e Diagnóstico por Imagem", isPilot: false, sortOrder: 25 },
  { slug: "patologia", name: "Patologia", isPilot: false, sortOrder: 26 },
  { slug: "medicina-de-familia-e-comunidade", name: "Medicina de Família e Comunidade", isPilot: false, sortOrder: 27 },
  { slug: "geriatria", name: "Geriatria", isPilot: false, sortOrder: 28 },
  { slug: "medicina-preventiva", name: "Medicina Preventiva", isPilot: false, sortOrder: 29 },
];

async function runSeed() {
  let target;
  try {
    target = resolveSafeCliTarget(process.argv[2], process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  console.log(
    `[CLINBASE DB SEED] Alvo verificado (sem credenciais): ${formatSafeTargetSummary(target)}`,
  );

  const client = new Client({ connectionString: target.directDatabaseUrl });

  try {
    await client.connect();
    await client.query("BEGIN");

    // Ativa exclusivamente a politica specialties_migrator_structural_seed (TO CURRENT_USER = clinbase_migrator)
    // na transacao local, sem assumir role 'admin' e sem expor nenhum mecanismo a clinbase_app.
    await client.query(
      "SELECT pg_catalog.set_config('app.migration_seed', 'specialties', true)",
    );

    for (const row of STRUCTURAL_SPECIALTIES) {
      await client.query(
        `INSERT INTO public.specialties (slug, name, is_pilot, sort_order, is_active)
         VALUES ($1, $2, $3, $4, true)
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name,
           is_pilot = EXCLUDED.is_pilot,
           sort_order = EXCLUDED.sort_order,
           is_active = true,
           updated_at = pg_catalog.now()`,
        [row.slug, row.name, row.isPilot, row.sortOrder],
      );
    }

    await client.query("COMMIT");
    console.log(
      `[CLINBASE DB SEED] Seed estrutural concluido em '${target.environment}': ${STRUCTURAL_SPECIALTIES.length} especialidades sincronizadas (zero conteudo clinico).`,
    );
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserva o erro original.
    }
    throw error;
  } finally {
    try {
      await client.end();
    } catch {
      // Evita mascarar erro original.
    }
  }
}

const isDirectExecution =
  Boolean(process.argv[1]) &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  await runSeed();
}
