import { NextResponse } from "next/server";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";
import {
  createMonitoringEvent,
  listContinuousMonitoringDashboard,
  triageMonitoringEvent,
  type MonitoringEventStatus,
  type MonitoringImpactLevel,
  type MonitoringMatchConfidence,
} from "@/services/evidence";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { searchParams } = new URL(request.url);
    const periodRaw = searchParams.get("periodDays");
    const periodDays = periodRaw ? Number(periodRaw) : undefined;
    const sortByParam = searchParams.get("sortBy");

    const result = await listContinuousMonitoringDashboard(actor, {
      specialtyId: searchParams.get("specialtyId") || undefined,
      organizationId: searchParams.get("organizationId") || undefined,
      documentType: searchParams.get("documentType") || undefined,
      impactLevel:
        (searchParams.get("impactLevel") as MonitoringImpactLevel | null) ||
        undefined,
      status:
        (searchParams.get("status") as MonitoringEventStatus | null) ||
        undefined,
      matchConfidence:
        (searchParams.get(
          "matchConfidence",
        ) as MonitoringMatchConfidence | null) || undefined,
      nationalOnly: searchParams.get("nationalOnly") === "true",
      pharmacologyOnly: searchParams.get("pharmacologyOnly") === "true",
      diseaseId: searchParams.get("diseaseId") || undefined,
      periodDays:
        periodDays !== undefined && Number.isFinite(periodDays)
          ? periodDays
          : undefined,
      search: searchParams.get("search") || undefined,
      sortBy: sortByParam === "recent" ? "recent" : "priority",
    });

    return NextResponse.json(result, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const body = (await request.json().catch(() => null)) as unknown;
    const created = await createMonitoringEvent(actor, body);
    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const body = (await request.json().catch(() => null)) as {
      eventId?: string;
      status?: string;
      impactLevel?: string;
      assignToSelf?: boolean;
      resolutionNotes?: string | null;
    } | null;

    if (!body?.eventId) {
      throw new AdminServiceError(400, "MISSING_EVENT_ID", "Informe o eventId.");
    }

    const updated = await triageMonitoringEvent(actor, body.eventId, {
      status: body.status,
      impactLevel: body.impactLevel,
      assignToSelf: body.assignToSelf,
      resolutionNotes: body.resolutionNotes ?? null,
    });

    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
