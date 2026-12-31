export interface SafeCliTargetSummary {
  host: string;
  port: string;
  database: string;
  username: string;
}

export interface SafeCliTarget {
  environment: "dev" | "staging";
  directDatabaseUrl: string;
  sourceEnvVar:
    | "DIRECT_DATABASE_URL_DEV"
    | "DIRECT_DATABASE_URL_STAGING"
    | "DIRECT_DATABASE_URL";
  targetSummary: SafeCliTargetSummary;
}

export function loadLocalCliEnv(): void;

export function validateDirectDatabaseUrl(
  rawUrl: string | undefined,
  targetEnv: string | undefined,
  sourceEnvVar?: string,
): SafeCliTargetSummary;

export function resolveSafeCliTarget(
  requestedArg: string | undefined,
  env?: Record<string, string | undefined>,
): SafeCliTarget;

export function resolveDrizzleKitDatabaseUrl(
  env?: Record<string, string | undefined>,
  argv?: readonly string[],
): string;

export function formatSafeTargetSummary(target: SafeCliTarget): string;
