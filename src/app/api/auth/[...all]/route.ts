import { toNextJsHandler } from "better-auth/next-js";
import { NextResponse } from "next/server";
import {
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
  createFailClosedStatelessAuth,
  isDatabaseConnectivityError,
  runWithAuthInstance,
  tryResolveAuthConnectionString,
  tryResolveCloudflareAuthEnv,
} from "@/auth/config";
import {
  AuthEmailDeliveryError,
  AuthEmailRateLimitError,
  AuthEmailTransportNotConfiguredError,
} from "@/auth/email-transport";

export const dynamic = "force-dynamic";

function createServiceUnavailableResponse(
  code: string,
  message: string,
): NextResponse {
  return NextResponse.json(
    {
      error: code,
      message,
    },
    {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

async function handleAuthRequest(
  method: "GET" | "POST",
  request: Request,
): Promise<Response> {
  try {
    const runtimeEnv = await tryResolveCloudflareAuthEnv();
    const requestUrl = new URL(request.url);
    const hasDatabase = Boolean(
      tryResolveAuthConnectionString({ env: runtimeEnv }),
    );

    const isProduction =
      typeof process !== "undefined" && process.env.NODE_ENV === "production";

    // Permite que GET /api/auth/ok valide o runtime Better Auth apenas fora de producao
    // quando o banco ainda nao esta conectado localmente. Em producao, ausencia de
    // HYPERDRIVE_AUTH sempre resulta em 503 (sem falso positivo de saude).
    if (
      !isProduction &&
      !hasDatabase &&
      method === "GET" &&
      requestUrl.pathname === "/api/auth/ok"
    ) {
      const statelessAuth = createFailClosedStatelessAuth({
        env: runtimeEnv,
        isProduction: false,
        enableNextCookiesPlugin: false,
      });
      const handlers = toNextJsHandler(statelessAuth);
      return await handlers.GET(request);
    }

    return await runWithAuthInstance(
      async (auth) => {
        const handlers = toNextJsHandler(auth);
        return method === "GET"
          ? await handlers.GET(request)
          : await handlers.POST(request);
      },
      {
        env: runtimeEnv,
      },
    );
  } catch (error) {
    if (
      error instanceof AuthDatabaseUnavailableError ||
      isDatabaseConnectivityError(error)
    ) {
      return createServiceUnavailableResponse(
        "AUTH_DATABASE_UNAVAILABLE",
        "Serviço de autenticação temporariamente indisponível. Tente novamente em instantes.",
      );
    }

    if (error instanceof AuthConfigurationError) {
      return createServiceUnavailableResponse(
        "AUTH_MISCONFIGURED",
        "Serviço de autenticação não configurado corretamente neste ambiente.",
      );
    }

    if (error instanceof AuthEmailTransportNotConfiguredError) {
      return createServiceUnavailableResponse(
        "AUTH_EMAIL_NOT_CONFIGURED",
        "O envio real de e-mails transacionais ainda não está configurado neste ambiente.",
      );
    }

    if (error instanceof AuthEmailDeliveryError) {
      return NextResponse.json(
        {
          error: "AUTH_EMAIL_DELIVERY_FAILED",
          code: "AUTH_EMAIL_DELIVERY_FAILED",
          message:
            "Não foi possível entregar o e-mail neste momento. Tente novamente em instantes.",
        },
        {
          status: 502,
          headers: {
            "Cache-Control": "no-store",
          },
        },
      );
    }

    if (error instanceof AuthEmailRateLimitError) {
      return NextResponse.json(
        {
          error: "EMAIL_RATE_LIMITED",
          code: "EMAIL_RATE_LIMITED",
          message: error.message,
          retryAfterSeconds: error.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(error.retryAfterSeconds),
          },
        },
      );
    }

    throw error;
  }
}

export async function GET(request: Request): Promise<Response> {
  return handleAuthRequest("GET", request);
}

export async function POST(request: Request): Promise<Response> {
  return handleAuthRequest("POST", request);
}
