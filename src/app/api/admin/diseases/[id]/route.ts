import { NextResponse } from "next/server";
import {
  EDITORIAL_ROLES,
  getAdminDiseaseDetail,
  handleAdminApiError,
  requireEditorialApiActor,
  updateAdminDisease,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id } = await context.params;
    const detail = await getAdminDiseaseDetail(actor, id);

    if (!detail) {
      return NextResponse.json(
        { error: "DISEASE_NOT_FOUND", message: "Capítulo clínico não encontrado." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(detail, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const updated = await updateAdminDisease(actor, id, body);

    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
