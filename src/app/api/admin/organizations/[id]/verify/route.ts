import { NextResponse } from "next/server";
import {
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";
import { verifyAdminSourceOrganization } from "@/services/evidence/organization-registry-service";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id } = await context.params;
    const result = await verifyAdminSourceOrganization(actor, id);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
