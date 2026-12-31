import path from "node:path";
import process from "node:process";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import {
  formatSafeTargetSummary,
  loadLocalCliEnv,
  resolveSafeCliTarget,
} from "./env-guard.mjs";

loadLocalCliEnv();

let target;
try {
  target = resolveSafeCliTarget(process.argv[2], process.env);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const migrationsFolder = path.resolve(process.cwd(), "drizzle", "migrations");
const client = new Client({ connectionString: target.directDatabaseUrl });

console.log(
  `[CLINBASE DB MIGRATE] Alvo verificado (sem credenciais): ${formatSafeTargetSummary(target)}`,
);

try {
  await client.connect();
  const db = drizzle(client);
  await migrate(db, {
    migrationsFolder,
    migrationsSchema: "drizzle",
    migrationsTable: "__drizzle_migrations",
  });
  console.log(
    `[CLINBASE DB MIGRATE] Migracoes aplicadas com sucesso em '${target.environment}'.`,
  );
} finally {
  try {
    await client.end();
  } catch {
    // Evita mascarar erro original de conexao/migracao.
  }
}
