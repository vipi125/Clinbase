import { NextResponse } from "next/server";
import {
  EDITORIAL_ROLES,
  handleAdminApiError,
  listQuarantineAuditItems,
  requireEditorialApiActor,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status");
    const status =
      rawStatus === "quarantined" ||
      rawStatus === "resolved_confirmed" ||
      rawStatus === "resolved_rejected" ||
      rawStatus === "all"
        ? rawStatus
        : "quarantined";
    const rawLimit = Number(searchParams.get("limit") ?? "50");
    const limit = Number.isFinite(rawLimit) ? rawLimit : 50;

    const data = await listQuarantineAuditItems(actor, {
      status,
      search: searchParams.get("q") ?? undefined,
      limit,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
