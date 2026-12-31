import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import {
  AuthorizationError,
  requireAuthenticatedActor,
  resolveEmailTransportStatus,
  tryResolveCloudflareAuthEnv,
} from "@/auth";
import { listDevEmailMessagesForRecipient } from "@/auth/dev-mail-outbox";
import { withAuthTransaction } from "@/db/runtime";
import { authUsers } from "@/db/schema/auth";

export const dynamic = "force-dynamic";

/**
 * Endpoint restrito EXCLUSIVAMENTE ao ambiente de desenvolvimento local quando
 * nenhum provedor real de e-mail esta configurado (`dev_capture`):
 * - Retorna 404 em producao ou quando um provedor real estiver ativo.
 * - Exige usuario autenticado e retorna apenas mensagens destinadas ao e-mail
 *   do proprio titular da sessao (nunca expoe tokens a terceiros ou anonimos).
 */
export async function GET(request: Request): Promise<Response> {
  const isProd =
    typeof process !== "undefined" && process.env.NODE_ENV === "production";
  const runtimeEnv = await tryResolveCloudflareAuthEnv();
  const status = resolveEmailTransportStatus({
    isProduction: isProd,
    env: runtimeEnv,
  });

  if (isProd || status.mode !== "dev_capture") {
    return NextResponse.json(
      { error: "NOT_FOUND" },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const actor = await requireAuthenticatedActor(request.headers, {
      env: runtimeEnv,
    });

    const userEmail = await withAuthTransaction(
      async (tx) => {
        const rows = await tx
          .select({
            email: authUsers.email,
            emailVerified: authUsers.emailVerified,
          })
          .from(authUsers)
          .where(eq(authUsers.id, actor.actorId))
          .limit(1);
        return rows[0] ?? null;
      },
      {
        env: { HYPERDRIVE_AUTH: runtimeEnv.HYPERDRIVE_AUTH },
        authSubjectId: actor.actorId,
      },
    );

    if (!userEmail) {
      return NextResponse.json(
        { messages: [], emailVerified: false },
        { status: 200, headers: { "Cache-Control": "no-store" } },
      );
    }

    const messages = listDevEmailMessagesForRecipient(userEmail.email);
    return NextResponse.json(
      {
        email: userEmail.email,
        emailVerified: userEmail.emailVerified,
        messages,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: error.code, message: error.message },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "OUTBOX_UNAVAILABLE" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
