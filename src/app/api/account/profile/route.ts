import { NextResponse } from "next/server";
import {
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
  AuthorizationError,
  requireAuthenticatedActor,
} from "@/auth";
import {
  getOwnAccountProfile,
  ProfileDatabaseUnavailableError,
  ProfileValidationError,
  updateOwnAccountProfile,
} from "@/services/profile";

export const dynamic = "force-dynamic";

function handleError(error: unknown): NextResponse {
  if (error instanceof AuthorizationError) {
    return NextResponse.json(
      { error: error.code, message: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (error instanceof ProfileValidationError) {
    return NextResponse.json(
      {
        error: "INVALID_PROFILE_INPUT",
        message: error.message,
        issues: error.issues,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (
    error instanceof ProfileDatabaseUnavailableError ||
    error instanceof AuthDatabaseUnavailableError ||
    error instanceof AuthConfigurationError
  ) {
    return NextResponse.json(
      {
        error: "PROFILE_SERVICE_UNAVAILABLE",
        message:
          "Não foi possível acessar os dados do seu perfil neste momento. Tente novamente em instantes.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  throw error;
}

export async function GET(request: Request): Promise<Response> {
  try {
    const actor = await requireAuthenticatedActor(request.headers);
    const data = await getOwnAccountProfile(actor);
    if (!data) {
      return NextResponse.json(
        { error: "PROFILE_NOT_FOUND", message: "Perfil não encontrado." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const actor = await requireAuthenticatedActor(request.headers);

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        {
          error: "INVALID_JSON",
          message: "Corpo da requisição deve ser um JSON válido.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } },
      );
    }

    const updated = await updateOwnAccountProfile(actor, body);
    return NextResponse.json(updated, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return handleError(error);
  }
}
