import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
  reviewPharmacologyInteraction,
} from "@/services/admin";

export const dynamic = "force-dynamic";

const uuidParamSchema = z.string().uuid();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id } = await context.params;
    if (!uuidParamSchema.safeParse(id).success) {
      throw new AdminServiceError(400, "INVALID_ID", "Identificador de interação inválido.");
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AdminServiceError(400, "INVALID_JSON", "Corpo JSON inválido.");
    }

    const result = await reviewPharmacologyInteraction(actor, id, body);
    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
