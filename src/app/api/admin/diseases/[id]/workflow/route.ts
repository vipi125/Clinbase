import { NextResponse } from "next/server";
import {
  AdminServiceError,
  approveDiseaseForPublication,
  archiveDisease,
  EDITORIAL_ROLES,
  handleAdminApiError,
  publishDisease,
  requestDiseaseChanges,
  requireEditorialApiActor,
  restoreDiseaseVersionToDraft,
  REVIEWER_ROLES,
  submitDiseaseForReview,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => null)) as {
      action?: string;
      payload?: unknown;
    } | null;

    const action = body?.action;
    if (!action || typeof action !== "string") {
      throw new AdminServiceError(
        400,
        "MISSING_ACTION",
        "Informe a ação editorial desejada.",
      );
    }

    if (action === "submit_review") {
      const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
      const res = await submitDiseaseForReview(actor, id, body?.payload ?? {});
      return NextResponse.json(res, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    // Todas as acoes abaixo sao estritamente restritas a clinical_reviewer e admin
    const reviewer = await requireEditorialApiActor(request, REVIEWER_ROLES);

    if (action === "request_changes") {
      const res = await requestDiseaseChanges(reviewer, id, body?.payload);
      return NextResponse.json(res, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "approve") {
      const res = await approveDiseaseForPublication(
        reviewer,
        id,
        body?.payload,
      );
      return NextResponse.json(res, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "publish") {
      const res = await publishDisease(reviewer, id, body?.payload);
      return NextResponse.json(res, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "restore_version") {
      const res = await restoreDiseaseVersionToDraft(
        reviewer,
        id,
        body?.payload,
      );
      return NextResponse.json(res, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (action === "archive") {
      const res = await archiveDisease(reviewer, id, body?.payload);
      return NextResponse.json(res, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }

    throw new AdminServiceError(
      400,
      "UNKNOWN_ACTION",
      "Ação editorial desconhecida.",
    );
  } catch (error) {
    return handleAdminApiError(error);
  }
}
