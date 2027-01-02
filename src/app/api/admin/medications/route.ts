import { NextResponse } from "next/server";
import {
  EDITORIAL_ROLES,
  getPharmacologyEditorialDashboard,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { searchParams } = new URL(request.url);
    const rawHasPending = searchParams.get("hasPending");
    const hasPending =
      rawHasPending === "yes" || rawHasPending === "no" ? rawHasPending : "all";

    const data = await getPharmacologyEditorialDashboard(actor, {
      status: searchParams.get("status") ?? undefined,
      search: searchParams.get("q") ?? undefined,
      therapeuticClass: searchParams.get("therapeuticClass") ?? undefined,
      specialty: searchParams.get("specialty") ?? undefined,
      sourceId: searchParams.get("sourceId") ?? undefined,
      hasPending,
      reviewedAfter: searchParams.get("reviewedAfter") ?? undefined,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
