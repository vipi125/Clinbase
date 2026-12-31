import { NextResponse } from "next/server";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
  REVIEWER_ROLES,
} from "@/services/admin";
import {
  createMonitoringEvent,
  listMonitoringEvents,
  transitionMonitoringEventStatus,
} from "@/services/evidence";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const result = await listMonitoringEvents(actor);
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
    const reviewer = await requireEditorialApiActor(request, REVIEWER_ROLES);
    const body = (await request.json().catch(() => null)) as {
      eventId?: string;
      status?: string;
      resolutionNotes?: string | null;
    } | null;

    if (!body?.eventId) {
      throw new AdminServiceError(400, "MISSING_EVENT_ID", "Informe o eventId.");
    }

    const updated = await transitionMonitoringEventStatus(
      reviewer,
      body.eventId,
      {
        status: body.status,
        resolutionNotes: body.resolutionNotes ?? null,
      },
    );

    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
