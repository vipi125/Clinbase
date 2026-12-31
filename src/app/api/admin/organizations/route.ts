import { NextResponse } from "next/server";
import {
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";
import {
  SOURCE_ORGANIZATION_KINDS,
  SOURCE_SCOPES,
  SOURCE_VERIFICATION_STATUSES,
  type SourceOrganizationKind,
  type SourceScope,
  type SourceVerificationStatus,
} from "@/services/evidence/constants";
import {
  createAdminSourceOrganization,
  listAdminSourceOrganizations,
} from "@/services/evidence/organization-registry-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { searchParams } = new URL(request.url);
    const rawKind = searchParams.get("kind") ?? "";
    const rawScope = searchParams.get("scope") ?? "";
    const rawStatus = searchParams.get("status") ?? "";

    const data = await listAdminSourceOrganizations(actor, {
      query: searchParams.get("q") || undefined,
      specialtyId: searchParams.get("specialtyId") || undefined,
      countryCode: searchParams.get("country") || undefined,
      includeInactive: searchParams.get("includeInactive") === "true",
      kind: (SOURCE_ORGANIZATION_KINDS as readonly string[]).includes(rawKind)
        ? (rawKind as SourceOrganizationKind)
        : undefined,
      scope: (SOURCE_SCOPES as readonly string[]).includes(rawScope)
        ? (rawScope as SourceScope)
        : undefined,
      verificationStatus: (
        SOURCE_VERIFICATION_STATUSES as readonly string[]
      ).includes(rawStatus)
        ? (rawStatus as SourceVerificationStatus)
        : undefined,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const body = (await request.json().catch(() => null)) as unknown;
    const created = await createAdminSourceOrganization(actor, body);
    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
