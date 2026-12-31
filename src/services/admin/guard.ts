import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import {
  AuthorizationError,
  getActorContext,
  getServerActorContext,
  requireActorRole,
} from "@/auth";
import type {
  AuthenticatedActorContext,
  AuthenticatedActorRole,
} from "@/db/actor";
import type { CloudflareRuntimeDbEnv } from "@/db/runtime";
import { tryResolveCloudflareAppEnv } from "@/services/library";

export const EDITORIAL_ROLES: readonly AuthenticatedActorRole[] = [
  "editor",
  "clinical_reviewer",
  "admin",
];

export const REVIEWER_ROLES: readonly AuthenticatedActorRole[] = [
  "clinical_reviewer",
  "admin",
];

export const ADMIN_ONLY_ROLES: readonly AuthenticatedActorRole[] = ["admin"];

export type EditorialPermissionResult =
  | { readonly ok: true; readonly actor: AuthenticatedActorContext }
  | { readonly ok: false; readonly reason: "forbidden"; readonly role: string };

export class AdminServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AdminServiceError";
    this.status = status;
    this.code = code;
  }
}

export async function resolveAdminRuntimeEnv(
  explicit?: CloudflareRuntimeDbEnv,
): Promise<CloudflareRuntimeDbEnv | undefined> {
  if (explicit) return explicit;
  return tryResolveCloudflareAppEnv();
}

export async function requireEditorialApiActor(
  request: Request,
  allowedRoles: readonly AuthenticatedActorRole[] = EDITORIAL_ROLES,
): Promise<AuthenticatedActorContext> {
  const actor = await getActorContext(request.headers);
  return requireActorRole(allowedRoles, actor);
}

/**
 * Guard server-side para paginas em `/admin/*`:
 * - Se anonimo -> redireciona para `/entrar?next=...`
 * - Se autenticado sem papel permitido -> retorna `{ ok: false, reason: "forbidden" }`
 *   (nunca renderiza dados administrativos nem vaza metadados).
 */
export async function requireAdminPageActor(
  returnPath: string,
  allowedRoles: readonly AuthenticatedActorRole[] = EDITORIAL_ROLES,
): Promise<EditorialPermissionResult> {
  const actor = await getServerActorContext();

  if (actor.kind !== "authenticated") {
    redirect(`/entrar?next=${encodeURIComponent(returnPath)}`);
  }

  if (!allowedRoles.includes(actor.role)) {
    return { ok: false, reason: "forbidden", role: actor.role };
  }

  return { ok: true, actor };
}

export function handleAdminApiError(error: unknown): NextResponse {
  if (error instanceof AuthorizationError) {
    return NextResponse.json(
      { error: error.code, message: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (error instanceof AdminServiceError) {
    return NextResponse.json(
      { error: error.code, message: error.message },
      { status: error.status, headers: { "Cache-Control": "no-store" } },
    );
  }

  const pgError = error as { code?: string; message?: string } | null;
  if (pgError?.code === "42501") {
    return NextResponse.json(
      {
        error: "DATABASE_POLICY_FORBIDDEN",
        message:
          "Operação bloqueada pela política de segurança ou governança editorial do banco de dados.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (pgError?.code === "23505") {
    return NextResponse.json(
      {
        error: "DUPLICATE_RECORD",
        message:
          "Já existe um registro com este identificador ou slug único.",
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (pgError?.code === "23514") {
    return NextResponse.json(
      {
        error: "CONSTRAINT_VIOLATION",
        message:
          "A operação viola uma restrição estrutural (por exemplo, ciclo ou profundidade máxima na hierarquia).",
      },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (pgError?.code === "23503") {
    return NextResponse.json(
      {
        error: "REFERENCE_INTEGRITY_ERROR",
        message:
          "Referência inválida ou registro vinculado a conteúdo ativo que não pode ser removido.",
      },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    {
      error: "ADMIN_OPERATION_FAILED",
      message:
        "Não foi possível concluir a operação administrativa neste momento.",
    },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}
