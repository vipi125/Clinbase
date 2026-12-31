import { recordDevEmailMessage } from "./dev-mail-outbox";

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

export type EmailTransportMode = "transactional" | "dev_capture" | "unconfigured";

export interface EmailTransportStatus {
  readonly providerConfigured: boolean;
  readonly mode: EmailTransportMode;
  readonly providerName: "resend" | null;
}

export interface EmailTransportEnvLike {
  readonly RESEND_API_KEY?: string;
  readonly EMAIL_FROM?: string;
}

export class AuthEmailTransportNotConfiguredError extends Error {
  constructor(
    message = "Transactional auth email transport is not configured for production runtime.",
  ) {
    super(message);
    this.name = "AuthEmailTransportNotConfiguredError";
  }
}

export class AuthEmailDeliveryError extends Error {
  readonly statusCode: number;

  constructor(
    message = "Failed to deliver transactional email via configured provider.",
    statusCode = 502,
  ) {
    super(message);
    this.name = "AuthEmailDeliveryError";
    this.statusCode = statusCode;
  }
}

export class AuthEmailRateLimitError extends Error {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super(
      `Aguarde ${retryAfterSeconds} segundos antes de solicitar um novo envio de e-mail.`,
    );
    this.name = "AuthEmailRateLimitError";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const DEFAULT_EMAIL_COOLDOWN_MS = 60_000;
const RATE_LIMIT_GLOBAL_KEY = Symbol.for("clinbase.auth.emailRateLimits");

type GlobalWithRateLimits = typeof globalThis & {
  [RATE_LIMIT_GLOBAL_KEY]?: Map<string, number>;
};

function getRateLimitMap(): Map<string, number> {
  const g = globalThis as GlobalWithRateLimits;
  if (!g[RATE_LIMIT_GLOBAL_KEY]) {
    g[RATE_LIMIT_GLOBAL_KEY] = new Map<string, number>();
  }
  return g[RATE_LIMIT_GLOBAL_KEY];
}

export function clearAuthEmailRateLimits(): void {
  getRateLimitMap().clear();
}

function assertEmailCooldown(
  kind: "verification" | "password_reset",
  recipient: string,
  cooldownMs: number,
): void {
  if (cooldownMs <= 0) {
    return;
  }

  const key = `${kind}:${recipient.trim().toLowerCase()}`;
  const map = getRateLimitMap();
  const now = Date.now();
  const lastSentAt = map.get(key);

  if (lastSentAt !== undefined) {
    const elapsed = now - lastSentAt;
    if (elapsed < cooldownMs) {
      const remainingSeconds = Math.max(
        1,
        Math.ceil((cooldownMs - elapsed) / 1000),
      );
      throw new AuthEmailRateLimitError(remainingSeconds);
    }
  }

  map.set(key, now);
}

function resolveEmailProviderCredentials(env?: EmailTransportEnvLike): {
  apiKey: string | null;
  from: string | null;
} {
  const apiKey =
    env?.RESEND_API_KEY?.trim() ||
    (typeof process !== "undefined"
      ? process.env.RESEND_API_KEY?.trim()
      : undefined) ||
    null;

  const from =
    env?.EMAIL_FROM?.trim() ||
    (typeof process !== "undefined"
      ? process.env.EMAIL_FROM?.trim()
      : undefined) ||
    null;

  return { apiKey, from };
}

export function resolveEmailTransportStatus(options?: {
  readonly isProduction?: boolean;
  readonly env?: EmailTransportEnvLike;
}): EmailTransportStatus {
  const isProduction =
    options?.isProduction ??
    (typeof process !== "undefined" && process.env.NODE_ENV === "production");
  const { apiKey, from } = resolveEmailProviderCredentials(options?.env);

  if (apiKey && from) {
    return {
      providerConfigured: true,
      mode: "transactional",
      providerName: "resend",
    };
  }

  if (isProduction) {
    return {
      providerConfigured: false,
      mode: "unconfigured",
      providerName: null,
    };
  }

  return {
    providerConfigured: false,
    mode: "dev_capture",
    providerName: null,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildVerificationEmailHtml(payload: VerificationEmailPayload): string {
  const safeName = escapeHtml(payload.userName || "profissional");
  const safeUrl = escapeHtml(payload.verificationUrl);
  return [
    `<div style="font-family:Inter,Arial,sans-serif;color:#111827;max-width:560px;margin:0 auto;line-height:1.6;">`,
    `<p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#0E8A7E;font-weight:600;">CLINBASE</p>`,
    `<h1 style="font-size:20px;color:#0F3D4C;margin:8px 0 16px;">Confirme seu endereço de e-mail</h1>`,
    `<p>Olá, ${safeName}.</p>`,
    `<p>Use o link abaixo para confirmar o e-mail associado à sua conta na CLINBASE:</p>`,
    `<p style="margin:24px 0;"><a href="${safeUrl}" style="background:#0F3D4C;color:#FFFFFF;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Confirmar e-mail</a></p>`,
    `<p style="font-size:12px;color:#6B7280;">Se você não solicitou este link, ignore esta mensagem.</p>`,
    `</div>`,
  ].join("");
}

function buildPasswordResetEmailHtml(payload: PasswordResetEmailPayload): string {
  const safeName = escapeHtml(payload.userName || "profissional");
  const safeUrl = escapeHtml(payload.resetUrl);
  return [
    `<div style="font-family:Inter,Arial,sans-serif;color:#111827;max-width:560px;margin:0 auto;line-height:1.6;">`,
    `<p style="font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#0E8A7E;font-weight:600;">CLINBASE</p>`,
    `<h1 style="font-size:20px;color:#0F3D4C;margin:8px 0 16px;">Redefinição de senha</h1>`,
    `<p>Olá, ${safeName}.</p>`,
    `<p>Recebemos uma solicitação para redefinir a senha da sua conta na CLINBASE. Clique abaixo para criar uma nova senha:</p>`,
    `<p style="margin:24px 0;"><a href="${safeUrl}" style="background:#0F3D4C;color:#FFFFFF;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600;">Redefinir senha</a></p>`,
    `<p style="font-size:12px;color:#6B7280;">O link é temporário e de uso único. Se você não fez esta solicitação, nenhuma alteração será realizada.</p>`,
    `</div>`,
  ].join("");
}

async function sendViaResend(params: {
  readonly apiKey: string;
  readonly from: string;
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly fetchImpl: typeof fetch;
}): Promise<void> {
  let response: Response;
  try {
    response = await params.fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: params.from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });
  } catch {
    throw new AuthEmailDeliveryError(
      "Unable to reach transactional email provider.",
      502,
    );
  }

  if (!response.ok) {
    throw new AuthEmailDeliveryError(
      `Transactional email provider rejected request (HTTP ${response.status}).`,
      502,
    );
  }
}

/**
 * Transporte de e-mail transacional da CLINBASE (compatível com Node e Cloudflare Workers):
 * - Com `RESEND_API_KEY` + `EMAIL_FROM`: envia via API HTTPS do Resend e falha fechado em erro.
 * - Sem provedor em produção (`NODE_ENV === 'production'`): lança `AuthEmailTransportNotConfiguredError`.
 * - Sem provedor em desenvolvimento: grava no `devSink` (testes) ou na caixa local de captura
 *   de desenvolvimento (`dev-mail-outbox`), sem expor tokens em logs nem fingir envio real.
 */
export function createDefaultAuthEmailTransport(options?: {
  readonly isProduction?: boolean;
  readonly env?: EmailTransportEnvLike;
  readonly devSink?: LocalEmailDeliverySink;
  readonly cooldownMs?: number;
  readonly fetchImpl?: typeof fetch;
}): AuthEmailTransport {
  const isProduction =
    options?.isProduction ??
    (typeof process !== "undefined" && process.env.NODE_ENV === "production");
  const status = resolveEmailTransportStatus({
    isProduction,
    env: options?.env,
  });
  const credentials = resolveEmailProviderCredentials(options?.env);
  const fetchImpl = options?.fetchImpl ?? fetch;
  // Quando devSink explicito e passado em testes unitarios, nao aplica cooldown global salvo se especificado
  const cooldownMs =
    options?.cooldownMs ?? (options?.devSink ? 0 : DEFAULT_EMAIL_COOLDOWN_MS);

  return {
    async sendPasswordResetEmail(payload: PasswordResetEmailPayload) {
      if (status.mode === "unconfigured") {
        throw new AuthEmailTransportNotConfiguredError();
      }

      assertEmailCooldown("password_reset", payload.to, cooldownMs);

      const subject = "CLINBASE — Redefinição de senha";

      if (status.mode === "transactional" && credentials.apiKey && credentials.from) {
        await sendViaResend({
          apiKey: credentials.apiKey,
          from: credentials.from,
          to: payload.to,
          subject,
          html: buildPasswordResetEmailHtml(payload),
          text: `Olá, ${payload.userName || "profissional"}. Para redefinir sua senha na CLINBASE, acesse: ${payload.resetUrl}`,
          fetchImpl,
        });
        return;
      }

      if (options?.devSink) {
        options.devSink.delivered.push({ ...payload });
        return;
      }

      recordDevEmailMessage({
        kind: "password_reset",
        to: payload.to,
        userName: payload.userName,
        subject,
        actionUrl: payload.resetUrl,
      });
    },

    async sendVerificationEmail(payload: VerificationEmailPayload) {
      if (status.mode === "unconfigured") {
        throw new AuthEmailTransportNotConfiguredError();
      }

      assertEmailCooldown("verification", payload.to, cooldownMs);

      const subject = "CLINBASE — Confirmação de e-mail";

      if (status.mode === "transactional" && credentials.apiKey && credentials.from) {
        await sendViaResend({
          apiKey: credentials.apiKey,
          from: credentials.from,
          to: payload.to,
          subject,
          html: buildVerificationEmailHtml(payload),
          text: `Olá, ${payload.userName || "profissional"}. Para confirmar seu e-mail na CLINBASE, acesse: ${payload.verificationUrl}`,
          fetchImpl,
        });
        return;
      }

      if (options?.devSink?.verifications) {
        options.devSink.verifications.push({ ...payload });
        return;
      }

      recordDevEmailMessage({
        kind: "email_verification",
        to: payload.to,
        userName: payload.userName,
        subject,
        actionUrl: payload.verificationUrl,
      });
    },
  };
}
