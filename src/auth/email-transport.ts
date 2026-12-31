export interface PasswordResetEmailPayload {
  readonly to: string;
  readonly userName: string;
  readonly resetUrl: string;
  readonly token: string;
}

export interface VerificationEmailPayload {
  readonly to: string;
  readonly userName: string;
  readonly verificationUrl: string;
  readonly token: string;
}

export interface AuthEmailTransport {
  sendPasswordResetEmail(payload: PasswordResetEmailPayload): Promise<void>;
  sendVerificationEmail?(payload: VerificationEmailPayload): Promise<void>;
}

export interface LocalEmailDeliverySink {
  readonly delivered: PasswordResetEmailPayload[];
  readonly verifications?: VerificationEmailPayload[];
}

export class AuthEmailTransportNotConfiguredError extends Error {
  constructor(
    message = "Transactional auth email transport is not configured for production runtime.",
  ) {
    super(message);
    this.name = "AuthEmailTransportNotConfiguredError";
  }
}

/**
 * Transporte de e-mail desacoplado para recuperacao de senha e verificacao de e-mail
 * (sem provedor externo como Resend configurado nesta etapa).
 * - Em producao: falha fechado com erro explicito se nenhum transporte real for injetado,
 *   e NUNCA registra tokens ou URLs em logs.
 * - Em desenvolvimento/teste local: registra a entrega apenas no sink injetado em memoria.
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

    async sendVerificationEmail(payload: VerificationEmailPayload) {
      if (isProduction) {
        throw new AuthEmailTransportNotConfiguredError();
      }

      if (options?.devSink?.verifications) {
        options.devSink.verifications.push({ ...payload });
      }
    },
  };
}
