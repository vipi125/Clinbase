import { NextResponse } from "next/server";
import {
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";
import { createBrazilianApplicabilityAssessment } from "@/services/evidence";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const body = (await request.json().catch(() => null)) as unknown;
    const created = await createBrazilianApplicabilityAssessment(actor, body);
    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
