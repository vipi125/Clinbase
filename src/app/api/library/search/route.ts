import { NextResponse } from "next/server";
import {
  loadPublishedLibrarySearchForCurrentActor,
  resolveAmbiguousAcronym,
} from "@/services/library";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("q") ?? "").trim().slice(0, 120);
  const rawLimit = Number(searchParams.get("limit") ?? "8");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 15)
    : 8;

  const ambiguousAcronym = resolveAmbiguousAcronym(rawQuery);
  const result = await loadPublishedLibrarySearchForCurrentActor(
    rawQuery,
    limit,
  );

  if (result.status === "unavailable") {
    return NextResponse.json(
      {
        status: "unavailable",
        chapters: [],
        ambiguousAcronym,
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  return NextResponse.json(
    {
      status: "ok",
      chapters: result.chapters,
      ambiguousAcronym,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
