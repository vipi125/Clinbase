import { NextResponse } from "next/server";
import type { AuthenticatedActorRole } from "@/db/actor";
import {
  ADMIN_ONLY_ROLES,
  handleAdminApiError,
  listAdminUsers,
  requireEditorialApiActor,
} from "@/services/admin";

export const dynamic = "force-dynamic";

const VALID_ROLES = new Set<AuthenticatedActorRole>([
  "reader",
  "editor",
  "clinical_reviewer",
  "admin",
]);

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, ADMIN_ONLY_ROLES);
    const { searchParams } = new URL(request.url);
    const rawRole = searchParams.get("role");
    const role =
      rawRole && VALID_ROLES.has(rawRole as AuthenticatedActorRole)
        ? (rawRole as AuthenticatedActorRole)
        : undefined;

    const rawEmail = searchParams.get("emailVerified");
    const emailVerified =
      rawEmail === "verified" || rawEmail === "pending" ? rawEmail : undefined;

    const result = await listAdminUsers(actor, {
      query: searchParams.get("q") || undefined,
      role,
      professionalCategory:
        searchParams.get("professionalCategory") || undefined,
      emailVerified,
      stateUf: searchParams.get("stateUf") || undefined,
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
