import { NextResponse } from "next/server";
import {
  handleAdminApiError,
  requireEditorialApiActor,
  REVIEWER_ROLES,
} from "@/services/admin";
import { updateAdminSourceOrganization } from "@/services/evidence/organization-registry-service";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, REVIEWER_ROLES);
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const updated = await updateAdminSourceOrganization(actor, id, body);
    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
