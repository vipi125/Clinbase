export interface AuthClientErrorLike {
  readonly code?: string | null;
  readonly message?: string | null;
  readonly status?: number | null;
}

const KNOWN_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  INVALID_EMAIL_OR_PASSWORD:
    "E-mail ou senha incorretos. Verifique os dados informados e tente novamente.",
  INVALID_EMAIL: "Informe um endereço de e-mail válido.",
  INVALID_PASSWORD: "A senha informada não atende aos requisitos mínimos.",
  PASSWORD_TOO_SHORT: "A senha deve ter pelo menos 8 caracteres.",
  PASSWORD_TOO_LONG: "A senha excede o limite máximo de 128 caracteres.",
  USER_ALREADY_EXISTS:
    "Já existe uma conta cadastrada com este e-mail. Tente entrar ou recuperar sua senha.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "Já existe uma conta cadastrada com este e-mail. Tente entrar ou recuperar sua senha.",
  EMAIL_NOT_VERIFIED:
    "Seu e-mail ainda não foi verificado. Solicite um novo link de confirmação.",
  INVALID_TOKEN:
    "O link utilizado é inválido ou já foi utilizado. Solicite um novo link.",
  TOKEN_EXPIRED:
    "Este link expirou. Solicite um novo envio para continuar com segurança.",
  TOO_MANY_REQUESTS:
    "Muitas tentativas em sequência. Aguarde alguns instantes antes de tentar novamente.",
  AUTH_DATABASE_UNAVAILABLE:
    "O serviço de autenticação está temporariamente indisponível neste ambiente. Tente novamente em instantes.",
  AUTH_MISCONFIGURED:
    "O serviço de autenticação ainda não está configurado neste ambiente.",
  AUTH_EMAIL_NOT_CONFIGURED:
    "O envio real de e-mails ainda não está habilitado neste ambiente.",
  AUTH_EMAIL_DELIVERY_FAILED:
    "Não foi possível entregar o e-mail neste momento. Tente novamente em instantes.",
  EMAIL_RATE_LIMITED:
    "Aguarde alguns instantes antes de solicitar um novo envio de e-mail.",
  FAILED_TO_CREATE_USER:
    "Não foi possível concluir o cadastro neste momento. Verifique os dados e tente novamente.",
};

export function mapAuthErrorToMessage(
  error: AuthClientErrorLike | null | undefined,
  fallback = "Não foi possível concluir a solicitação. Tente novamente em instantes.",
): string {
  if (!error) {
    return fallback;
  }

  const normalizedCode = error.code?.trim().toUpperCase();
  if (normalizedCode && normalizedCode in KNOWN_ERROR_MESSAGES) {
    return KNOWN_ERROR_MESSAGES[normalizedCode] as string;
  }

  if (error.status === 503) {
    return KNOWN_ERROR_MESSAGES.AUTH_DATABASE_UNAVAILABLE as string;
  }

  if (error.status === 429) {
    return KNOWN_ERROR_MESSAGES.TOO_MANY_REQUESTS as string;
  }

  if (error.status === 401) {
    return KNOWN_ERROR_MESSAGES.INVALID_EMAIL_OR_PASSWORD as string;
  }

  return fallback;
}
