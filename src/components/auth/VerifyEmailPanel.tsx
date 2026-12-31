"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { authClient } from "@/auth/client";
import { mapAuthErrorToMessage } from "@/auth/error-messages";
import { forgotPasswordInputSchema } from "@/auth/schemas";
import { AuthField } from "./AuthField";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface VerifyEmailPanelProps {
  readonly token?: string | null;
  readonly initialEmail?: string | null;
}

type TokenVerificationState =
  | { readonly status: "idle" }
  | { readonly status: "verifying" }
  | { readonly status: "verified" }
  | { readonly status: "error"; readonly message: string };

export function VerifyEmailPanel({
  token,
  initialEmail,
}: VerifyEmailPanelProps) {
  const normalizedToken = token?.trim() ?? "";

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

      {verificationState.status === "verified" && (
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

      {verificationState.status !== "verified" && (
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
              variant="success"
              title="Solicitação de verificação enviada"
              message="Se o endereço estiver cadastrado e pendente de confirmação, um novo link de verificação será encaminhado."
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
            hint="O disparo automático depende do provedor de e-mail transacional habilitado no ambiente."
            error={touched ? emailError : null}
            disabled={resending}
          />

          <button
            type="submit"
            disabled={resending}
            aria-busy={resending}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
          >
            {resending && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>
              {resending
                ? "Solicitando novo link..."
                : "Enviar link de verificação"}
            </span>
          </button>

          <p className="border-t border-[var(--color-border-subtle)] pt-4 text-xs text-[var(--color-text-secondary)]">
            Deseja acessar sua conta?{" "}
            <Link
              href="/entrar"
              className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
            >
              Ir para entrar
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
