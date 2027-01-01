import { NextResponse } from "next/server";
import { loadPharmacologyCatalogForCurrentActor } from "@/services/pharmacology";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim().slice(0, 120);
  const susOnly = searchParams.get("sus") === "true";
  const susComponent = (searchParams.get("component") ?? "").trim() || undefined;
  const highRiskOnly = searchParams.get("highRisk") === "true";
  const rawLimit = Number(searchParams.get("limit") ?? "25");
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(Math.trunc(rawLimit), 1), 60)
    : 25;

  const result = await loadPharmacologyCatalogForCurrentActor({
    query: query || undefined,
    susOnly,
    susComponent,
    highRiskOnly,
    limit,
  });

  if (result.status === "unavailable") {
    return NextResponse.json(
      { status: "unavailable", items: [] },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
