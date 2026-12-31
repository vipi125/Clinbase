import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import {
  formatSafeTargetSummary,
  loadLocalCliEnv,
  resolveSafeCliTarget,
} from "./env-guard.mjs";

loadLocalCliEnv();

const migrationsDir = path.resolve(process.cwd(), "drizzle", "migrations");
const journalPath = path.join(migrationsDir, "meta", "_journal.json");

if (!fs.existsSync(journalPath)) {
  console.error("Nenhum journal de migracoes encontrado em:", journalPath);
  process.exit(1);
}

const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
const entries = Array.isArray(journal.entries) ? journal.entries : [];

console.log("=== CLINBASE — Inspecao de Migracoes Drizzle (Somente Leitura) ===");
console.log(`Dialeto: ${journal.dialect ?? "desconhecido"}`);
console.log(`Total de migracoes registradas: ${entries.length}`);

let hasMissingFile = false;
for (const entry of entries) {
  const sqlFile = path.join(migrationsDir, `${entry.tag}.sql`);
  const exists = fs.existsSync(sqlFile);
  const sizeBytes = exists ? fs.statSync(sqlFile).size : 0;
  console.log(
    `  [${String(entry.idx).padStart(2, "0")}] ${entry.tag}.sql — ${exists ? `${sizeBytes} bytes` : "AUSENTE"}`,
  );
  if (!exists) {
    hasMissingFile = true;
  }
}

const configuredEnv = process.env.CLINBASE_DB_ENV?.trim() || "(nao definido)";
console.log(`Ambiente configurado (CLINBASE_DB_ENV): ${configuredEnv}`);

if (process.env.CLINBASE_DB_ENV?.trim() || process.argv[2]) {
  try {
    const resolved = resolveSafeCliTarget(process.argv[2], process.env);
    console.log(`Destino validado: ${formatSafeTargetSummary(resolved)}`);
  } catch (error) {
    console.log(
      `Status do destino CLI: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
} else {
  console.log(
    "Destino CLI: nenhuma credencial configurada localmente (esperado no Bloco 1.2.2).",
  );
}

if (hasMissingFile) {
  console.error("Erro: arquivo SQL de migracao ausente no disco.");
  process.exit(1);
}
