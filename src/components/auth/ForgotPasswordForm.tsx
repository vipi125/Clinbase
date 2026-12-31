"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { authClient } from "@/auth/client";
import type { EmailTransportMode } from "@/auth/email-transport";
import { mapAuthErrorToMessage } from "@/auth/error-messages";
import { forgotPasswordInputSchema } from "@/auth/schemas";
import { AuthField } from "./AuthField";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface ForgotPasswordFormProps {
  readonly emailTransportMode?: EmailTransportMode;
}

export function ForgotPasswordForm({
  emailTransportMode = "transactional",
}: ForgotPasswordFormProps) {
  const isDevCapture = emailTransportMode === "dev_capture";
  const isUnconfigured = emailTransportMode === "unconfigured";

  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function validateEmail(value: string): string | null {
    const parsed = forgotPasswordInputSchema.safeParse({ email: value });
    if (parsed.success) {
      return null;
    }
    return parsed.error.issues[0]?.message ?? "Informe um e-mail válido.";
  }

  function handleChange(value: string) {
    setEmail(value);
    if (touched) {
      setEmailError(validateEmail(value));
    }
  }

  function handleBlur() {
    setTouched(true);
    setEmailError(validateEmail(email));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setSubmitted(false);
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

    setSubmitting(true);
    try {
      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/redefinir-senha`
          : "/redefinir-senha";

      const response = await authClient.requestPasswordReset({
        email: parsed.data.email,
        redirectTo,
      });

      if (response.error) {
        setSubmitError(mapAuthErrorToMessage(response.error));
        return;
      }

      setSubmitted(true);
    } catch {
      setSubmitError(
        "Não foi possível conectar ao serviço de autenticação. Tente novamente em instantes.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {isDevCapture && (
        <AuthStatusBanner
          variant="info"
          title="Envio real de e-mail ainda não configurado neste ambiente"
          message="Em desenvolvimento local, nenhuma mensagem externa será enviada. Por segurança, links de recuperação de senha não são exibidos em páginas públicas."
        />
      )}

      {isUnconfigured && (
        <AuthStatusBanner
          variant="info"
          title="Envio transacional de e-mail indisponível"
          message="O provedor de e-mail transacional ainda não foi configurado neste ambiente. Não é possível enviar links de redefinição no momento."
        />
      )}

      {submitError && (
        <AuthStatusBanner
          variant="error"
          title="Não foi possível enviar a solicitação"
          message={submitError}
        />
      )}

      {submitted && (
        <AuthStatusBanner
          variant={isDevCapture ? "info" : "success"}
          title={
            isDevCapture
              ? "Solicitação registrada em modo de desenvolvimento"
              : "Solicitação registrada"
          }
          message={
            isDevCapture
              ? "Como não há provedor de e-mail externo configurado neste ambiente local, nenhum e-mail real foi disparado. A proteção contra enumeração de contas permanece ativa."
              : "Se houver uma conta associada a este e-mail, enviaremos as instruções para redefinir sua senha. Verifique também a caixa de spam."
          }
        />
      )}

      <AuthField
        id="forgot-email"
        name="email"
        label="E-mail da conta"
        type="email"
        value={email}
        onChange={handleChange}
        onBlur={handleBlur}
        autoComplete="username"
        enterKeyHint="send"
        spellCheck={false}
        placeholder="nome@instituicao.com.br"
        hint="Informe o endereço usado no cadastro para receber o link temporário de redefinição."
        error={touched ? emailError : null}
        disabled={submitting || isUnconfigured}
      />

      <button
        type="submit"
        disabled={submitting || isUnconfigured}
        aria-busy={submitting}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
      >
        {submitting && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>
          {submitting
            ? "Enviando instruções..."
            : "Enviar instruções de recuperação"}
        </span>
      </button>

      <p className="border-t border-[var(--color-border-subtle)] pt-4 text-xs text-[var(--color-text-secondary)]">
        Lembrou sua senha?{" "}
        <Link
          href="/entrar"
          className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
        >
          Voltar para entrar
        </Link>
      </p>
    </form>
  );
}
