import process from "node:process";
import { config as loadEnv } from "dotenv";

const ALLOWED_NON_PROD_ENVS = new Set(["dev", "staging"]);
const OFFLINE_DRIZZLE_COMMANDS = new Set(["generate", "check"]);
const PRODUCTION_MARKER_PATTERN = /(^|[._-])(prod|production)([._-]|$)/i;

export function loadLocalCliEnv() {
  loadEnv({ path: ".env.local" });
  loadEnv({ path: ".env" });
}

/**
 * Valida formato, protocolo, endpoint nao-poolado e ausencia de marcadores de producao
 * para ambientes nao-produtivos (inclusive quando targetEnv nao foi informado).
 * Nunca inclui senha ou query params nas mensagens ou no resumo retornado.
 */
export function validateDirectDatabaseUrl(
  rawUrl,
  targetEnv,
  sourceEnvVar = "DIRECT_DATABASE_URL",
) {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    throw new Error(
      `Erro: ${sourceEnvVar} esta vazia para o alvo '${targetEnv || "(nao definido)"}'.`,
    );
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      `Erro: ${sourceEnvVar} nao possui formato de URI PostgreSQL valido.`,
    );
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(
      `Erro: ${sourceEnvVar} deve usar protocolo postgres:// ou postgresql://.`,
    );
  }

  const host = parsed.hostname;
  const port = parsed.port || "5432";
  const database = parsed.pathname.replace(/^\//, "");
  const username = decodeURIComponent(parsed.username || "(nao informado)");

  if (!host || !database) {
    throw new Error(
      `Erro: ${sourceEnvVar} deve conter host e nome do banco explicitamente.`,
    );
  }

  if (host.includes("-pooler.")) {
    throw new Error(
      `BLOQUEADO: migracoes exigem o endpoint direto (nao-poolado) do Neon; host poolado detectado ('${host}').`,
    );
  }

  if (
    targetEnv !== "production" &&
    (PRODUCTION_MARKER_PATTERN.test(host) ||
      PRODUCTION_MARKER_PATTERN.test(database))
  ) {
    throw new Error(
      `BLOQUEADO: destino '${host}/${database}' contem marcador de producao, mas o ambiente alvo e '${targetEnv || "(nao definido)"}'.`,
    );
  }

  return { host, port, database, username };
}

/**
 * Resolve e valida o destino de migracao/seed para ambientes nao-produtivos (dev/staging).
 */
export function resolveSafeCliTarget(requestedArg, env = process.env) {
  const requested = requestedArg?.trim();
  const configured = env.CLINBASE_DB_ENV?.trim();

  if (requested && configured && requested !== configured) {
    throw new Error(
      `BLOQUEADO (divergencia de ambiente): script solicitado para '${requested}', mas CLINBASE_DB_ENV='${configured}'. Alinhe ambos antes de continuar.`,
    );
  }

  const targetEnv = requested || configured;

  if (!targetEnv) {
    throw new Error(
      "Erro: informe o ambiente alvo ('dev' ou 'staging') via argumento do script ou CLINBASE_DB_ENV.",
    );
  }

  if (targetEnv === "production") {
    throw new Error(
      "BLOQUEADO: operacoes em producao nao podem ser executadas localmente. Utilize o pipeline CI/CD com aprovacao manual formal.",
    );
  }

  if (!ALLOWED_NON_PROD_ENVS.has(targetEnv)) {
    throw new Error(
      `Erro: ambiente invalido '${targetEnv}'. Permitidos em scripts locais: dev, staging.`,
    );
  }

  const specificVar =
    targetEnv === "dev"
      ? "DIRECT_DATABASE_URL_DEV"
      : "DIRECT_DATABASE_URL_STAGING";

  let directDatabaseUrl = env[specificVar]?.trim();
  let sourceEnvVar = specificVar;

  if (!directDatabaseUrl && env.DIRECT_DATABASE_URL?.trim()) {
    if (configured !== targetEnv) {
      throw new Error(
        `BLOQUEADO (alvo ambiguo): para usar DIRECT_DATABASE_URL generica, defina CLINBASE_DB_ENV='${targetEnv}' ou use a variavel dedicada ${specificVar}.`,
      );
    }
    directDatabaseUrl = env.DIRECT_DATABASE_URL.trim();
    sourceEnvVar = "DIRECT_DATABASE_URL";
  }

  if (!directDatabaseUrl) {
    throw new Error(
      `Erro: defina ${specificVar} (ou DIRECT_DATABASE_URL com CLINBASE_DB_ENV='${targetEnv}') usando a role clinbase_migrator.`,
    );
  }

  const targetSummary = validateDirectDatabaseUrl(
    directDatabaseUrl,
    targetEnv,
    sourceEnvVar,
  );

  return {
    environment: targetEnv,
    directDatabaseUrl,
    sourceEnvVar,
    targetSummary,
  };
}

/**
 * Resolve e valida a URL usada por drizzle.config.ts, inclusive em chamadas diretas a
 * `npx drizzle-kit migrate` / `push` / `pull` / `studio`.
 * - Comandos offline (`generate`, `check`): permitem URL vazia localmente, mas ainda
 *   validam qualquer DIRECT_DATABASE_URL* presente contra pooler e marcadores de producao.
 * - Comandos que conectam/alteram o banco: exigem CLINBASE_DB_ENV explicita e bloqueiam
 *   producao sem aprovacao formal de CI/CD.
 */
export function resolveDrizzleKitDatabaseUrl(
  env = process.env,
  argv = process.argv,
) {
  const configuredEnv = env.CLINBASE_DB_ENV?.trim();
  const isApprovedProduction =
    configuredEnv === "production" &&
    env.CLINBASE_ALLOW_PRODUCTION_MIGRATION === "true" &&
    env.CLINBASE_PRODUCTION_MIGRATION_APPROVAL ===
      "APPROVED_PRODUCTION_MIGRATION";

  if (configuredEnv === "production" && !isApprovedProduction) {
    throw new Error(
      "BLOQUEADO em drizzle.config.ts: operacoes em producao exigem pipeline CI/CD com aprovacao manual formal.",
    );
  }

  const args = Array.isArray(argv) ? argv.slice(2) : [];
  const drizzleCommand = args.find((arg) => !arg.startsWith("-"));
  const isOfflineCommand =
    typeof drizzleCommand === "string" &&
    OFFLINE_DRIZZLE_COMMANDS.has(drizzleCommand);

  if (isOfflineCommand) {
    const candidatePairs = [
      ["DIRECT_DATABASE_URL_DEV", env.DIRECT_DATABASE_URL_DEV?.trim()],
      ["DIRECT_DATABASE_URL_STAGING", env.DIRECT_DATABASE_URL_STAGING?.trim()],
      ["DIRECT_DATABASE_URL", env.DIRECT_DATABASE_URL?.trim()],
    ];

    for (const [varName, candidateUrl] of candidatePairs) {
      if (candidateUrl) {
        const effectiveEnv =
          varName === "DIRECT_DATABASE_URL_DEV"
            ? "dev"
            : varName === "DIRECT_DATABASE_URL_STAGING"
              ? "staging"
              : isApprovedProduction
                ? "production"
                : configuredEnv || "";
        validateDirectDatabaseUrl(candidateUrl, effectiveEnv, varName);
      }
    }

    return "";
  }

  if (!configuredEnv) {
    throw new Error(
      "BLOQUEADO em drizzle.config.ts: defina CLINBASE_DB_ENV ('dev' ou 'staging') explicitamente antes de executar comandos Drizzle que conectam ao banco.",
    );
  }

  if (isApprovedProduction) {
    const prodUrl = env.DIRECT_DATABASE_URL?.trim();
    if (!prodUrl) {
      throw new Error(
        "Erro em drizzle.config.ts: DIRECT_DATABASE_URL ausente para migracao aprovada de producao.",
      );
    }
    validateDirectDatabaseUrl(prodUrl, "production", "DIRECT_DATABASE_URL");
    return prodUrl;
  }

  const target = resolveSafeCliTarget(configuredEnv, env);
  return target.directDatabaseUrl;
}

export function formatSafeTargetSummary(target) {
  const { host, port, database, username } = target.targetSummary;
  return `ambiente=${target.environment} | origem=${target.sourceEnvVar} | host=${host}:${port} | banco=${database} | usuario=${username}`;
}
