"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Loader2, RefreshCw } from "lucide-react";
import { authClient } from "@/auth/client";
import type { EmailTransportMode } from "@/auth/email-transport";
import { mapAuthErrorToMessage } from "@/auth/error-messages";
import { forgotPasswordInputSchema } from "@/auth/schemas";
import { AuthField } from "./AuthField";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface VerifyEmailPanelProps {
  readonly token?: string | null;
  readonly initialEmail?: string | null;
  readonly emailTransportMode?: EmailTransportMode;
}

interface CapturedDevEmailItem {
  readonly id: string;
  readonly kind: "email_verification" | "password_reset";
  readonly to: string;
  readonly subject: string;
  readonly actionUrl: string;
  readonly createdAt: string;
}

type TokenVerificationState =
  | { readonly status: "idle" }
  | { readonly status: "verifying" }
  | { readonly status: "verified" }
  | { readonly status: "error"; readonly message: string };

export function VerifyEmailPanel({
  token,
  initialEmail,
  emailTransportMode = "transactional",
}: VerifyEmailPanelProps) {
  const normalizedToken = token?.trim() ?? "";
  const isDevCapture = emailTransportMode === "dev_capture";
  const isUnconfigured = emailTransportMode === "unconfigured";

  const [verificationState, setVerificationState] =
    useState<TokenVerificationState>(() =>
      normalizedToken ? { status: "verifying" } : { status: "idle" },
    );

  const [email, setEmail] = useState(initialEmail?.trim() ?? "");
  const [touched, setTouched] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendSuccess, setResendSuccess] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const [devMessages, setDevMessages] = useState<readonly CapturedDevEmailItem[]>(
    [],
  );
  const [devEmailVerified, setDevEmailVerified] = useState(false);
  const [devOutboxStatus, setDevOutboxStatus] = useState<
    "idle" | "loading" | "ready" | "unauthenticated"
  >("idle");

  const loadDevOutbox = useCallback(async () => {
    if (!isDevCapture || typeof fetch !== "function") {
      return;
    }
    setDevOutboxStatus("loading");
    try {
      const response = await fetch("/api/dev/mail-outbox", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401 || response.status === 403) {
        setDevOutboxStatus("unauthenticated");
        setDevMessages([]);
        return;
      }
      if (!response.ok) {
        setDevOutboxStatus("idle");
        return;
      }
      const data = (await response.json()) as {
        email?: string;
        emailVerified?: boolean;
        messages?: CapturedDevEmailItem[];
      };
      if (data.email && !email) {
        setEmail(data.email);
      }
      setDevEmailVerified(Boolean(data.emailVerified));
      setDevMessages(
        (data.messages ?? []).filter((m) => m.kind === "email_verification"),
      );
      setDevOutboxStatus("ready");
    } catch {
      setDevOutboxStatus("idle");
    }
  }, [email, isDevCapture]);

  useEffect(() => {
    if (isDevCapture) {
      void loadDevOutbox();
    }
  }, [isDevCapture, loadDevOutbox]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    if (!normalizedToken) {
      return;
    }

    let cancelled = false;
    setVerificationState({ status: "verifying" });

    async function verify() {
      try {
        const response = await authClient.verifyEmail({
          query: { token: normalizedToken },
        });
        if (cancelled) return;

        if (response.error) {
          setVerificationState({
            status: "error",
            message: mapAuthErrorToMessage(response.error),
          });
          return;
        }

        setVerificationState({ status: "verified" });
        setDevEmailVerified(true);
        if (typeof window !== "undefined") {
          window.dispatchEvent(new Event("clinbase:auth-changed"));
        }
      } catch {
        if (cancelled) return;
        setVerificationState({
          status: "error",
          message:
            "Não foi possível conectar ao serviço de autenticação para confirmar seu e-mail.",
        });
      }
    }

    void verify();
    return () => {
      cancelled = true;
    };
  }, [normalizedToken]);

  function validateEmail(value: string): string | null {
    const parsed = forgotPasswordInputSchema.safeParse({ email: value });
    if (parsed.success) {
      return null;
    }
    return parsed.error.issues[0]?.message ?? "Informe um e-mail válido.";
  }

  async function handleResend(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResendError(null);
    setResendSuccess(false);
    setTouched(true);

    const err = validateEmail(email);
    setEmailError(err);
    if (err) {
      return;
    }

    const parsed = forgotPasswordInputSchema.safeParse({ email });
    if (!parsed.success) {
      return;
    }

    setResending(true);
    try {
      const callbackURL =
        typeof window !== "undefined"
          ? `${window.location.origin}/verificar-email`
          : "/verificar-email";

      const response = await authClient.sendVerificationEmail({
        email: parsed.data.email,
        callbackURL,
      });

      if (response.error) {
        setResendError(mapAuthErrorToMessage(response.error));
        return;
      }

      setResendSuccess(true);
      setCooldownSeconds(60);
      if (isDevCapture) {
        void loadDevOutbox();
      }
    } catch {
      setResendError(
        "Não foi possível solicitar o envio do e-mail de verificação neste momento.",
      );
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="space-y-6">
      {isDevCapture && verificationState.status !== "verified" && (
        <AuthStatusBanner
          variant="info"
          title="Envio real de e-mail ainda não configurado neste ambiente"
          message="Em desenvolvimento local, nenhuma mensagem externa é disparada para sua caixa de entrada. Os links de verificação gerados para a sua conta autenticada ficam disponíveis na captura local abaixo para testes."
        />
      )}

      {isUnconfigured && verificationState.status !== "verified" && (
        <AuthStatusBanner
          variant="info"
          title="Envio transacional de e-mail não configurado"
          message="Este ambiente ainda não possui um provedor de e-mail transacional configurado. O disparo real será habilitado após a configuração segura das credenciais."
        />
      )}

      {verificationState.status === "verifying" && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] px-4 py-3.5 text-sm text-[var(--color-text-primary)]"
        >
          <Loader2
            className="h-4 w-4 animate-spin text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <span>Validando link de confirmação de e-mail...</span>
        </div>
      )}

      {(verificationState.status === "verified" || devEmailVerified) && (
        <div className="space-y-4">
          <AuthStatusBanner
            variant="success"
            title="E-mail verificado com sucesso"
            message="Seu endereço de e-mail foi confirmado. Você já pode acessar normalmente sua conta no CLINBASE."
          />
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/conta"
              className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
            >
              Ir para minha conta
            </Link>
            <Link
              href="/"
              className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-4 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
            >
              Voltar ao início
            </Link>
          </div>
        </div>
      )}

      {verificationState.status === "error" && (
        <AuthStatusBanner
          variant="error"
          title="Não foi possível confirmar este link"
          message={verificationState.message}
        />
      )}

      {verificationState.status !== "verified" && !devEmailVerified && (
        <>
          <form onSubmit={handleResend} noValidate className="space-y-5">
            {resendError && (
              <AuthStatusBanner
                variant="error"
                title="Não foi possível reenviar o link"
                message={resendError}
              />
            )}

            {resendSuccess && (
              <AuthStatusBanner
                variant={isDevCapture ? "info" : "success"}
                title={
                  isDevCapture
                    ? "Link registrado na captura local de desenvolvimento"
                    : "Solicitação de verificação enviada"
                }
                message={
                  isDevCapture
                    ? "Nenhum e-mail externo foi disparado porque não há provedor configurado. Se o endereço corresponder à sua conta autenticada, o link aparece na seção de captura local abaixo."
                    : "Se o endereço estiver cadastrado e pendente de confirmação, um novo link de verificação será encaminhado."
                }
              />
            )}

            <AuthField
              id="verify-email-input"
              name="email"
              label="E-mail para verificação"
              type="email"
              value={email}
              onChange={(value) => {
                setEmail(value);
                if (touched) setEmailError(validateEmail(value));
              }}
              onBlur={() => {
                setTouched(true);
                setEmailError(validateEmail(email));
              }}
              autoComplete="username"
              enterKeyHint="send"
              spellCheck={false}
              placeholder="nome@instituicao.com.br"
              hint={
                isDevCapture
                  ? "Em desenvolvimento local, o link gerado fica acessível abaixo apenas para a conta autenticada."
                  : "Informe o endereço usado no cadastro para receber um novo link de confirmação."
              }
              error={touched ? emailError : null}
              disabled={resending || isUnconfigured}
            />

            <button
              type="submit"
              disabled={resending || isUnconfigured || cooldownSeconds > 0}
              aria-busy={resending}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
            >
              {resending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>
                {resending
                  ? "Solicitando novo link..."
                  : cooldownSeconds > 0
                    ? `Aguarde ${cooldownSeconds}s para reenviar`
                    : isDevCapture
                      ? "Gerar link de verificação (dev)"
                      : "Enviar link de verificação"}
              </span>
            </button>
          </form>

          {isDevCapture && (
            <section
              aria-label="Captura local de e-mails de desenvolvimento"
              className="space-y-3 border-t border-[var(--color-border-subtle)] pt-5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-semibold tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
                  Captura local de desenvolvimento
                </p>
                <button
                  type="button"
                  onClick={() => void loadDevOutbox()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Atualizar
                </button>
              </div>

              {devOutboxStatus === "unauthenticated" ? (
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  Por segurança, links capturados em desenvolvimento só são
                  exibidos para a conta autenticada.{" "}
                  <Link
                    href="/entrar?next=%2Fverificar-email"
                    className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                  >
                    Entre na sua conta
                  </Link>{" "}
                  para visualizar e testar seu link de verificação.
                </p>
              ) : devMessages.length === 0 ? (
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  Nenhum link de verificação capturado nesta sessão local ainda.
                  Clique em &ldquo;Gerar link de verificação (dev)&rdquo; acima
                  para criar um link de teste.
                </p>
              ) : (
                <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
                  {devMessages.slice(0, 3).map((msg) => (
                    <li
                      key={msg.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-medium text-[var(--color-text-primary)]">
                          {msg.subject}
                        </p>
                        <p className="text-[var(--color-text-muted)]">
                          Para {msg.to}
                        </p>
                      </div>
                      <a
                        href={msg.actionUrl}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] px-2.5 py-1.5 font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent-foreground)]"
                      >
                        Confirmar e-mail
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <p className="border-t border-[var(--color-border-subtle)] pt-4 text-xs text-[var(--color-text-secondary)]">
            Deseja acessar sua conta?{" "}
            <Link
              href="/entrar"
              className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
            >
              Ir para entrar
            </Link>
          </p>
        </>
      )}
    </div>
  );
}
