import { NextResponse } from "next/server";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  handleAdminApiError,
  requireEditorialApiActor,
} from "@/services/admin";
import {
  lookupCrossrefByDoi,
  searchClinicalTrials,
  searchEuropePmc,
  searchOpenAlex,
  searchPubMed,
} from "@/services/evidence";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    await requireEditorialApiActor(request, EDITORIAL_ROLES);
    const { searchParams } = new URL(request.url);
    const provider = (searchParams.get("provider") || "pubmed").toLowerCase();
    const query = (searchParams.get("q") || "").trim();

    if (!query || query.length < 2) {
      throw new AdminServiceError(
        400,
        "EMPTY_QUERY",
        "Informe um termo de busca, DOI, PMID ou NCT para pesquisa bibliográfica.",
      );
    }

    if (provider === "crossref") {
      const item = await lookupCrossrefByDoi(query);
      return NextResponse.json(
        {
          provider: "crossref",
          stage: "bibliographic_discovery",
          results: item ? [item] : [],
        },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    const results =
      provider === "europepmc"
        ? await searchEuropePmc(query)
        : provider === "clinicaltrials"
          ? await searchClinicalTrials(query)
          : provider === "openalex"
            ? await searchOpenAlex(query)
            : await searchPubMed(query);

    return NextResponse.json(
      {
        provider,
        stage: "bibliographic_discovery",
        results,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleAdminApiError(error);
  }
}
