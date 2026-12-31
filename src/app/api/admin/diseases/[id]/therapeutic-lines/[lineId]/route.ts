import { NextResponse } from "next/server";
import {
  deleteTherapeuticLine,
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
  updateTherapeuticLine,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; lineId: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id, lineId } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const updated = await updateTherapeuticLine(actor, id, lineId, body);

    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; lineId: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id, lineId } = await context.params;
    await deleteTherapeuticLine(actor, id, lineId);

    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleAdminApiError(error);
  }
}
