export type DevCapturedEmailKind = "email_verification" | "password_reset";

export interface DevCapturedEmail {
  readonly id: string;
  readonly kind: DevCapturedEmailKind;
  readonly to: string;
  readonly userName: string;
  readonly subject: string;
  readonly actionUrl: string;
  readonly createdAt: string;
}

const MAX_DEV_OUTBOX_MESSAGES = 50;
const OUTBOX_GLOBAL_KEY = Symbol.for("clinbase.dev.mailOutbox");

type GlobalWithOutbox = typeof globalThis & {
  [OUTBOX_GLOBAL_KEY]?: DevCapturedEmail[];
};

function isProductionEnv(): boolean {
  return (
    typeof process !== "undefined" && process.env.NODE_ENV === "production"
  );
}

function getOutboxStore(): DevCapturedEmail[] {
  const g = globalThis as GlobalWithOutbox;
  if (!g[OUTBOX_GLOBAL_KEY]) {
    g[OUTBOX_GLOBAL_KEY] = [];
  }
  return g[OUTBOX_GLOBAL_KEY];
}

/**
 * Registra um e-mail transacional capturado EXCLUSIVAMENTE em ambiente de desenvolvimento
 * local (nunca ativo em NODE_ENV === 'production' e sem imprimir tokens em logs).
 */
export function recordDevEmailMessage(input: {
  readonly kind: DevCapturedEmailKind;
  readonly to: string;
  readonly userName: string;
  readonly subject: string;
  readonly actionUrl: string;
}): DevCapturedEmail | null {
  if (isProductionEnv()) {
    return null;
  }

  const normalizedTo = input.to.trim().toLowerCase();
  const entry: DevCapturedEmail = {
    id: `devmail_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    kind: input.kind,
    to: normalizedTo,
    userName: input.userName.trim(),
    subject: input.subject,
    actionUrl: input.actionUrl,
    createdAt: new Date().toISOString(),
  };

  const store = getOutboxStore();
  store.unshift(entry);
  if (store.length > MAX_DEV_OUTBOX_MESSAGES) {
    store.length = MAX_DEV_OUTBOX_MESSAGES;
  }

  return entry;
}

/**
 * Lista somente as mensagens capturadas para o destinatario exato informado
 * (usado exclusivamente pelo endpoint autenticado de desenvolvimento).
 */
export function listDevEmailMessagesForRecipient(
  recipientEmail: string,
): readonly DevCapturedEmail[] {
  if (isProductionEnv()) {
    return [];
  }

  const normalized = recipientEmail.trim().toLowerCase();
  if (!normalized) {
    return [];
  }

  return getOutboxStore().filter((item) => item.to === normalized);
}

export function clearDevEmailOutbox(): void {
  const store = getOutboxStore();
  store.length = 0;
}
