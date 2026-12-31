import { createAuthClient } from "better-auth/react";

/**
 * Cliente React do Better Auth preparado para a Etapa 1.2.3B (telas de login, cadastro e recuperacao).
 * Utiliza a mesma origem da aplicacao (`/api/auth`) para cookies HttpOnly SameSite=Lax.
 */
export const authClient = createAuthClient({
  basePath: "/api/auth",
});
