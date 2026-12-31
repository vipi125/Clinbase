"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { authClient } from "@/auth/client";
import { mapAuthErrorToMessage } from "@/auth/error-messages";
import { resetPasswordInputSchema } from "@/auth/schemas";
import { AuthField } from "./AuthField";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface ResetPasswordFormProps {
  readonly token?: string | null;
  readonly urlError?: string | null;
}

export function ResetPasswordForm({
  token,
  urlError,
}: ResetPasswordFormProps) {
  const normalizedToken = token?.trim() ?? "";
  const [newPassword, setNewPassword] = useState("");
  const [touched, setTouched] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const hasInvalidTokenFromUrl = Boolean(urlError) || !normalizedToken;

  function validatePassword(value: string): string | null {
    const parsed = resetPasswordInputSchema.safeParse({
      token: normalizedToken || "placeholder-token-16ch",
      newPassword: value,
    });
    if (parsed.success) {
      return null;
    }
    const pwdIssue = parsed.error.issues.find(
      (issue) => issue.path[0] === "newPassword",
    );
    return pwdIssue?.message ?? null;
  }

  function handleChange(value: string) {
    setNewPassword(value);
    if (touched) {
      setPasswordError(validatePassword(value));
    }
  }

  function handleBlur() {
    setTouched(true);
    setPasswordError(validatePassword(newPassword));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setTouched(true);

    const parsed = resetPasswordInputSchema.safeParse({
      token: normalizedToken,
      newPassword,
    });

    if (!parsed.success) {
      const pwdIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "newPassword",
      );
      setPasswordError(pwdIssue?.message ?? null);
      if (!pwdIssue) {
        setSubmitError(
          "O link de redefinição é inválido ou está incompleto. Solicite um novo link.",
        );
      }
      return;
    }

    setSubmitting(true);
    try {
      const response = await authClient.resetPassword({
        token: parsed.data.token,
        newPassword: parsed.data.newPassword,
      });

      if (response.error) {
        setSubmitError(mapAuthErrorToMessage(response.error));
        return;
      }

      setCompleted(true);
      setNewPassword("");
    } catch {
      setSubmitError(
        "Não foi possível conectar ao serviço de autenticação. Tente novamente em instantes.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (hasInvalidTokenFromUrl) {
    return (
      <div className="space-y-5">
        <AuthStatusBanner
          variant="error"
          title="Link de redefinição inválido ou ausente"
          message={
            urlError
              ? mapAuthErrorToMessage({ code: urlError })
              : "Este endereço não contém um token de redefinição válido. Solicite um novo link para alterar sua senha."
          }
        />

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/recuperar-senha"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
          >
            Solicitar novo link
          </Link>
          <Link
            href="/entrar"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-4 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
          >
            Voltar para entrar
          </Link>
        </div>
      </div>
    );
  }

  if (completed) {
    return (
      <div className="space-y-5">
        <AuthStatusBanner
          variant="success"
          title="Senha redefinida com sucesso"
          message="Por segurança, suas sessões anteriores foram encerradas. Utilize sua nova senha para entrar novamente."
        />

        <Link
          href="/entrar"
          className="inline-flex h-11 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-5 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
        >
          Entrar com a nova senha
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {submitError && (
        <AuthStatusBanner
          variant="error"
          title="Não foi possível redefinir a senha"
          message={submitError}
        />
      )}

      <AuthField
        id="reset-new-password"
        name="newPassword"
        label="Nova senha"
        type="password"
        value={newPassword}
        onChange={handleChange}
        onBlur={handleBlur}
        autoComplete="new-password"
        enterKeyHint="done"
        minLength={8}
        maxLength={128}
        hint="Mínimo de 8 caracteres. Todas as sessões anteriores serão revogadas após a alteração."
        error={touched ? passwordError : null}
        disabled={submitting}
      />

      <button
        type="submit"
        disabled={submitting}
        aria-busy={submitting}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
      >
        {submitting && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>{submitting ? "Salvando nova senha..." : "Redefinir senha"}</span>
      </button>
    </form>
  );
}
