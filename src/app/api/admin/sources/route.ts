import { NextResponse } from "next/server";
import {
  createAdminSource,
  EDITORIAL_ROLES,
  handleAdminApiError,
  listAdminSources,
  requireEditorialApiActor,
} from "@/services/admin";
import { SOURCE_TYPES, type ClinicalSourceType } from "@/services/library";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("sourceType");
    const sourceType =
      rawType && (SOURCE_TYPES as readonly string[]).includes(rawType)
        ? (rawType as ClinicalSourceType)
        : undefined;

    const sources = await listAdminSources(actor, {
      query: searchParams.get("q") || undefined,
      sourceType,
    });

    return NextResponse.json(
      { sources },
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
    const created = await createAdminSource(actor, body);

    return NextResponse.json(created, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleAdminApiError(error);
  }
}
