import { NextResponse } from "next/server";
import {
  deleteDiseaseSection,
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
  updateDiseaseSection,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; sectionId: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id, sectionId } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const updated = await updateDiseaseSection(actor, id, sectionId, body);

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
  context: { params: Promise<{ id: string; sectionId: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id, sectionId } = await context.params;
    await deleteDiseaseSection(actor, id, sectionId);

    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleAdminApiError(error);
  }
}
