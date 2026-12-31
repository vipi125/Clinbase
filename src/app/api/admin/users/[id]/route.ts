import { NextResponse } from "next/server";
import {
  ADMIN_ONLY_ROLES,
  getAdminUserDetail,
  handleAdminApiError,
  requireEditorialApiActor,
  updateAdminUserRole,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, ADMIN_ONLY_ROLES);
    const { id } = await context.params;
    const detail = await getAdminUserDetail(actor, id);

    if (!detail) {
      return NextResponse.json(
        { error: "USER_NOT_FOUND", message: "Usuário não encontrado." },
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
    const actor = await requireEditorialApiActor(request, ADMIN_ONLY_ROLES);
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const updated = await updateAdminUserRole(actor, id, body);

    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
