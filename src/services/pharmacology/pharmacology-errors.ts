import { isDatabaseConnectivityError } from "@/auth";

export function isPharmacologyDbUnavailable(error: unknown): boolean {
  if (isDatabaseConnectivityError(error)) return true;
  return (
    error instanceof Error &&
    /Missing Hyperdrive binding \(HYPERDRIVE\)/i.test(error.message)
  );
}
