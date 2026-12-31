export interface PasswordResetEmailPayload {
  readonly to: string;
  readonly userName: string;
  readonly resetUrl: string;
  readonly token: string;
}

export interface AuthEmailTransport {
  sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void>;
}

export interface LocalEmailDeliverySink {
  readonly delivered: PasswordResetEmailPayload[];
}

export class AuthEmailTransportNotConfiguredError extends Error {
  constructor(
    message = "Password reset email transport is not configured for production runtime.",
  ) {
    super(message);
    this.name = "AuthEmailTransportNotConfiguredError";
  }
}

/**
 * Transporte de e-mail para recuperacao de senha na Etapa 1.2.3A (sem Resend externo ainda).
 * - Em producao: falha fechado com erro explicito se nenhum transporte real for injetado,
 *   e NUNCA registra token ou URL de recuperacao em logs.
 * - Em desenvolvimento/teste local: registra a entrega apenas no sink injetado em memoria
 *   (sem gravar tokens em disco e sem expor tokens em logs de producao).
 */
export function createDefaultAuthEmailTransport(options?: {
  readonly isProduction?: boolean;
  readonly devSink?: LocalEmailDeliverySink;
}): AuthEmailTransport {
  const isProduction =
    options?.isProduction ??
    (typeof process !== "undefined" && process.env.NODE_ENV === "production");

  return {
    async sendPasswordResetEmail(payload: PasswordResetEmailPayload) {
      if (isProduction) {
        throw new AuthEmailTransportNotConfiguredError();
      }

      if (options?.devSink) {
        options.devSink.delivered.push({ ...payload });
      }
    },
  };
}
