import { NextResponse } from "next/server";
import {
  createTherapeuticLine,
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as unknown;
    const created = await createTherapeuticLine(actor, id, body);

    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
