export const DATABASE_ENVIRONMENTS = ["dev", "staging", "production"] as const;

export type DatabaseEnvironment = (typeof DATABASE_ENVIRONMENTS)[number];

export interface SafeDatabaseTargetSummary {
  readonly host: string;
  readonly port: string;
  readonly database: string;
  readonly username: string;
}

export interface MigrationTargetConfig {
  readonly environment: DatabaseEnvironment;
  readonly directDatabaseUrl: string;
  readonly sourceEnvVar:
    | "DIRECT_DATABASE_URL_DEV"
    | "DIRECT_DATABASE_URL_STAGING"
    | "DIRECT_DATABASE_URL";
  readonly targetSummary: SafeDatabaseTargetSummary;
}

const PRODUCTION_MARKER_PATTERN = /(^|[._-])(prod|production)([._-]|$)/i;

export function isValidDatabaseEnvironment(
  value: string | undefined,
): value is DatabaseEnvironment {
  return (
    typeof value === "string" &&
    (DATABASE_ENVIRONMENTS as readonly string[]).includes(value)
  );
}

/**
 * Extrai metadados seguros (host, porta, banco e usuario) sem jamais expor senha ou query string.
 * Tambem rejeita endpoints poolados do Neon (-pooler.) para operacoes de migracao DDL.
 */
export function parseAndValidateDirectDatabaseUrl(
  rawUrl: string,
  environment: DatabaseEnvironment,
): SafeDatabaseTargetSummary {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error(
      `Missing direct database URI for '${environment}' migration target (role clinbase_migrator).`,
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Invalid PostgreSQL connection URI format.");
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    throw new Error(
      "Direct database URI must use postgres:// or postgresql:// protocol.",
    );
  }

  const host = parsed.hostname;
  const database = parsed.pathname.replace(/^\//, "");
  const username = decodeURIComponent(parsed.username || "");
  const port = parsed.port || "5432";

  if (!host || !database) {
    throw new Error(
      "Direct database URI must explicitly include hostname and database name.",
    );
  }

  if (host.includes("-pooler.")) {
    throw new Error(
      `Blocked: migrations require Neon's unpooled direct endpoint (detected '-pooler.' in host '${host}').`,
    );
  }

  if (
    environment !== "production" &&
    (PRODUCTION_MARKER_PATTERN.test(host) ||
      PRODUCTION_MARKER_PATTERN.test(database))
  ) {
    throw new Error(
      `Blocked: target '${host}/${database}' looks like a production database while requested environment is '${environment}'.`,
    );
  }

  return { host, port, database, username };
}

/**
 * Impede execucao acidental de migracoes ou seeds em ambiente de producao
 * e exige coerencia quando tanto o argumento do script quanto CLINBASE_DB_ENV sao fornecidos.
 */
export function assertSafeMigrationEnvironment(
  requestedEnv: string | undefined,
  options: {
    configuredEnv?: string | undefined;
    allowProduction?: boolean;
    productionApprovalToken?: string;
  } = {},
): DatabaseEnvironment {
  const trimmedRequested = requestedEnv?.trim();
  const trimmedConfigured = options.configuredEnv?.trim();

  if (
    trimmedRequested &&
    trimmedConfigured &&
    trimmedRequested !== trimmedConfigured
  ) {
    throw new Error(
      `Environment mismatch: requested '${trimmedRequested}', but CLINBASE_DB_ENV is '${trimmedConfigured}'. Align both before running migrations.`,
    );
  }

  const effectiveEnv = trimmedRequested || trimmedConfigured;

  if (!isValidDatabaseEnvironment(effectiveEnv)) {
    throw new Error(
      `Invalid or missing database environment (${String(effectiveEnv)}). Expected one of: ${DATABASE_ENVIRONMENTS.join(", ")}.`,
    );
  }

  if (effectiveEnv === "production") {
    const explicitlyApproved =
      options.allowProduction === true &&
      options.productionApprovalToken === "APPROVED_PRODUCTION_MIGRATION";

    if (!explicitlyApproved) {
      throw new Error(
        "Blocked: production migrations cannot run locally or without explicit CI/CD manual approval.",
      );
    }
  }

  return effectiveEnv;
}

/**
 * Resolve o alvo de migracao exclusivamente a partir de variaveis diretas da role clinbase_migrator:
 * - Para 'dev': prefere DIRECT_DATABASE_URL_DEV; aceita DIRECT_DATABASE_URL apenas se CLINBASE_DB_ENV='dev'.
 * - Para 'staging': prefere DIRECT_DATABASE_URL_STAGING; aceita DIRECT_DATABASE_URL apenas se CLINBASE_DB_ENV='staging'.
 * - Para 'production': exige aprovacao formal explicita de CI/CD.
 */
export function resolveMigrationTarget(
  env: Record<string, string | undefined>,
  options: { requestedEnv?: string; allowProduction?: boolean } = {},
): MigrationTargetConfig {
  const environment = assertSafeMigrationEnvironment(
    options.requestedEnv ?? env.CLINBASE_DB_ENV,
    {
      configuredEnv: env.CLINBASE_DB_ENV,
      allowProduction: options.allowProduction,
      productionApprovalToken: env.CLINBASE_PRODUCTION_MIGRATION_APPROVAL,
    },
  );

  let directDatabaseUrl: string | undefined;
  let sourceEnvVar: MigrationTargetConfig["sourceEnvVar"] =
    "DIRECT_DATABASE_URL";

  if (environment === "dev" && env.DIRECT_DATABASE_URL_DEV?.trim()) {
    directDatabaseUrl = env.DIRECT_DATABASE_URL_DEV.trim();
    sourceEnvVar = "DIRECT_DATABASE_URL_DEV";
  } else if (
    environment === "staging" &&
    env.DIRECT_DATABASE_URL_STAGING?.trim()
  ) {
    directDatabaseUrl = env.DIRECT_DATABASE_URL_STAGING.trim();
    sourceEnvVar = "DIRECT_DATABASE_URL_STAGING";
  } else if (env.DIRECT_DATABASE_URL?.trim()) {
    if (
      environment !== "production" &&
      env.CLINBASE_DB_ENV?.trim() !== environment
    ) {
      throw new Error(
        `Ambiguous target: generic DIRECT_DATABASE_URL requires CLINBASE_DB_ENV='${environment}' (or define DIRECT_DATABASE_URL_${environment.toUpperCase()}).`,
      );
    }
    directDatabaseUrl = env.DIRECT_DATABASE_URL.trim();
    sourceEnvVar = "DIRECT_DATABASE_URL";
  }

  if (!directDatabaseUrl) {
    const preferredVar =
      environment === "production"
        ? "DIRECT_DATABASE_URL"
        : `DIRECT_DATABASE_URL_${environment.toUpperCase()}`;
    throw new Error(
      `Missing ${preferredVar} (or DIRECT_DATABASE_URL with CLINBASE_DB_ENV='${environment}') for migration target.`,
    );
  }

  const targetSummary = parseAndValidateDirectDatabaseUrl(
    directDatabaseUrl,
    environment,
  );

  return {
    environment,
    directDatabaseUrl,
    sourceEnvVar,
    targetSummary,
  };
}
