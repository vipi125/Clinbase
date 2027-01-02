import { NextResponse } from "next/server";
import { loadLibraryOverviewForCurrentActor } from "@/services/library";

export const dynamic = "force-dynamic";

/**
 * Retorna a lista ativa de especialidades e a contagem real de capítulos publicados
 * visíveis ao ator atual, sob FORCE ROW LEVEL SECURITY (`clinbase_app`).
 * Nunca expõe especialidades inativas nem capítulos em rascunho/revisão.
 */
export async function GET() {
  const overview = await loadLibraryOverviewForCurrentActor();

  if (overview.status === "unavailable") {
    return NextResponse.json(
      {
        status: "unavailable",
        specialties: [],
        totalPublishedChapters: 0,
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
      accessLevel: overview.accessLevel,
      totalPublishedChapters: overview.totalPublishedChapters,
      specialties: overview.specialties.map((item) => ({
        slug: item.slug,
        name: item.name,
        isPilot: item.isPilot,
        publishedChapterCount: item.publishedChapterCount,
        maturity: item.maturity,
      })),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
