import { NextResponse } from "next/server";
import {
  createAdminDisease,
  EDITORIAL_ROLES,
  handleAdminApiError,
  listAdminDiseases,
  requireEditorialApiActor,
} from "@/services/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status");
    const validStatus =
      statusParam === "draft" ||
      statusParam === "in_review" ||
      statusParam === "published" ||
      statusParam === "archived"
        ? statusParam
        : undefined;

    const diseases = await listAdminDiseases(actor, {
      specialtyId: searchParams.get("specialtyId") || undefined,
      status: validStatus,
      query: searchParams.get("q") || undefined,
    });

    return NextResponse.json(
      { diseases },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleAdminApiError(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const body = (await request.json().catch(() => null)) as unknown;
    const created = await createAdminDisease(actor, body);

    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
