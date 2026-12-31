import { NextResponse } from "next/server";
import { loadPublishedDiseaseChapterForCurrentActor } from "@/services/library";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string; diseaseSlug: string }> },
): Promise<Response> {
  const { slug, diseaseSlug } = await context.params;
  const result = await loadPublishedDiseaseChapterForCurrentActor(
    slug,
    diseaseSlug,
  );

  if (result.status === "not_found") {
    return NextResponse.json(
      {
        error: "CHAPTER_NOT_FOUND",
        message: "Capítulo clínico não encontrado ou ainda não publicado.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "requires_auth") {
    return NextResponse.json(
      {
        error: "AUTH_REQUIRED",
        message:
          "Este capítulo está disponível para usuários autenticados. Entre ou crie uma conta gratuita para acessá-lo.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "invalid_snapshot") {
    return NextResponse.json(
      {
        error: "INVALID_PUBLISHED_SNAPSHOT",
        message:
          "A versão publicada deste capítulo está temporariamente indisponível para leitura.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "unavailable") {
    return NextResponse.json(
      {
        error: "LIBRARY_UNAVAILABLE",
        message:
          "Não foi possível consultar a Biblioteca Clínica neste momento.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { chapter: result.chapter },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}
