import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  getPharmacologyMonographDetail,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";

export const dynamic = "force-dynamic";

const uuidParamSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { id } = await context.params;
    if (!uuidParamSchema.safeParse(id).success) {
      throw new AdminServiceError(400, "INVALID_ID", "Identificador de monografia inválido.");
    }

    const detail = await getPharmacologyMonographDetail(actor, id);
    return NextResponse.json(detail, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
