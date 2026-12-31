import { redirect } from "next/navigation";
import type { AuthenticatedActorContext } from "@/db/actor";
import { getServerActorContext } from "./actor-context";
import {
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
} from "./config";
import { buildSignInRedirectHref } from "./navigation";

export type PrivatePageAccessResult =
  | {
      readonly status: "authenticated";
      readonly actor: AuthenticatedActorContext;
    }
  | {
      readonly status: "unavailable";
    };

/**
 * Protecao server-side para rotas privadas do App Router (`/conta`, `/favoritos`, `/historico`).
 * - Visitante anonimo -> redireciona no servidor para `/entrar?next=<rota>`.
 * - Autenticado -> retorna `AuthenticatedActorContext` verificado no PostgreSQL.
 * - Banco de autenticacao indisponivel -> falha fechado sem exibir dados privados e sem crash 500.
 */
export async function requirePrivatePageAccess(
  currentPath: string,
): Promise<PrivatePageAccessResult> {
  try {
    const actor = await getServerActorContext();
    if (actor.kind !== "authenticated") {
      redirect(buildSignInRedirectHref(currentPath));
    }

    return {
      status: "authenticated",
      actor,
    };
  } catch (error) {
    if (
      error instanceof AuthDatabaseUnavailableError ||
      error instanceof AuthConfigurationError
    ) {
      return { status: "unavailable" };
    }
    throw error;
  }
}
