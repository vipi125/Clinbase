/**
 * Valida e normaliza caminhos de retorno (`?next=...`) apos autenticacao.
 * Previne Open Redirect rejeitando URLs absolutas, protocol-relative (`//`),
 * barras invertidas (`/\`), caracteres de controle e rotas de autenticacao em loop.
 */
const AUTH_LOOP_PREFIXES = [
  "/entrar",
  "/cadastro",
  "/recuperar-senha",
  "/redefinir-senha",
];

export function sanitizeReturnPath(
  rawNext: string | null | undefined,
  fallback = "/conta",
): string {
  if (!rawNext) {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return fallback;
  }

  const pathnameOnly = trimmed.split("?")[0]?.split("#")[0] ?? "";
  if (
    AUTH_LOOP_PREFIXES.some(
      (prefix) =>
        pathnameOnly === prefix || pathnameOnly.startsWith(`${prefix}/`),
    )
  ) {
    return fallback;
  }

  return trimmed;
}

export function buildSignInRedirectHref(nextPath: string): string {
  const safeNext = sanitizeReturnPath(nextPath, "/conta");
  return `/entrar?next=${encodeURIComponent(safeNext)}`;
}
