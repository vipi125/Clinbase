import { NextResponse } from "next/server";
import { getActorContext } from "@/auth";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import {
  EVIDENCE_CATEGORIES,
  searchScientificIntelligence,
  SOURCE_ORGANIZATION_KINDS,
  SOURCE_SCOPES,
  type EvidenceCategory,
  type SourceOrganizationKind,
  type SourceScope,
} from "@/services/evidence";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    let actor = await getActorContext(request.headers).catch(
      () => ANONYMOUS_ACTOR,
    );
    if (!actor) actor = ANONYMOUS_ACTOR;

    const { searchParams } = new URL(request.url);
    const rawScope = searchParams.get("scope");
    const rawOrgKind = searchParams.get("orgKind");
    const rawCategory = searchParams.get("evidenceCategory");

    const data = await searchScientificIntelligence(actor, {
      query: searchParams.get("q") || undefined,
      specialtySlug: searchParams.get("specialty") || undefined,
      scope:
        rawScope && (SOURCE_SCOPES as readonly string[]).includes(rawScope)
          ? (rawScope as SourceScope)
          : undefined,
      orgKind:
        rawOrgKind &&
        (SOURCE_ORGANIZATION_KINDS as readonly string[]).includes(rawOrgKind)
          ? (rawOrgKind as SourceOrganizationKind)
          : undefined,
      evidenceCategory:
        rawCategory &&
        (EVIDENCE_CATEGORIES as readonly string[]).includes(rawCategory)
          ? (rawCategory as EvidenceCategory)
          : undefined,
      susComponent: searchParams.get("susComponent") || undefined,
    });

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      {
        error: "EVIDENCE_SEARCH_UNAVAILABLE",
        message: "Não foi possível consultar o catálogo científico neste momento.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
