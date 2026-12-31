import { NextResponse } from "next/server";
import { lookupBrazilianCep } from "@/services/profile";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ cep: string }> },
): Promise<Response> {
  const { cep } = await context.params;
  const result = await lookupBrazilianCep(cep);

  if (result.status === "invalid") {
    return NextResponse.json(
      {
        error: "INVALID_CEP",
        message: "Informe um CEP válido com 8 dígitos.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "not_found") {
    return NextResponse.json(
      {
        error: "CEP_NOT_FOUND",
        message:
          "CEP não localizado na base pública. Você pode preencher UF e município manualmente.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (result.status === "unavailable") {
    return NextResponse.json(
      {
        error: "CEP_LOOKUP_UNAVAILABLE",
        message:
          "Não foi possível consultar o CEP automaticamente agora. Preencha UF e município manualmente.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(result.data, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=3600",
    },
  });
}
