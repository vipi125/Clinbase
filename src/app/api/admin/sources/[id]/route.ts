import { NextResponse } from "next/server";
import {
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
  setAdminSourceActive,
  updateAdminSource,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (
      body &&
      typeof body === "object" &&
      "isActive" in body &&
      !("title" in body)
    ) {
      const toggled = await setAdminSourceActive(actor, id, body);
      return NextResponse.json(toggled, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    const updated = await updateAdminSource(actor, id, body);
    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
