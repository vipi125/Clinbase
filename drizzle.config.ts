import { defineConfig } from "drizzle-kit";
import {
  loadLocalCliEnv,
  resolveDrizzleKitDatabaseUrl,
} from "./scripts/db/env-guard.mjs";

// Carrega variaveis locais somente para o CLI de migracoes (nunca empacotado no Cloudflare Worker).
loadLocalCliEnv();

const resolvedDirectUrl = resolveDrizzleKitDatabaseUrl(
  process.env,
  process.argv,
);

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle/migrations",
  schemaFilter: ["auth", "public"],
  strict: true,
  verbose: true,
  migrations: {
    prefix: "index",
    table: "__drizzle_migrations",
    schema: "drizzle",
  },
  dbCredentials: {
    // Exclusivo para CLI/CI de migracoes (role clinbase_migrator). Nunca usar no Worker.
    url: resolvedDirectUrl,
  },
});
