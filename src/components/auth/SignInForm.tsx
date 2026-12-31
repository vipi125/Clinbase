"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authClient } from "@/auth/client";
import { mapAuthErrorToMessage } from "@/auth/error-messages";
import { sanitizeReturnPath } from "@/auth/navigation";
import { signInInputSchema } from "@/auth/schemas";
import { AuthField } from "./AuthField";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface SignInFormProps {
  readonly nextPath?: string | null;
}

interface FieldErrors {
  email?: string;
  password?: string;
}

function validateSignInFields(email: string, password: string): FieldErrors {
  const parsed = signInInputSchema.safeParse({ email, password });
  if (parsed.success) {
    return {};
  }

  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === "email" && !errors.email) {
      errors.email = issue.message;
    } else if (field === "password" && !errors.password) {
      errors.password = issue.message;
    }
  }
  return errors;
}

export function SignInForm({ nextPath }: SignInFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [touched, setTouched] = useState<{ email: boolean; password: boolean }>(
    { email: false, password: false },
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const destination = sanitizeReturnPath(nextPath, "/conta");

  function handleFieldBlur(field: "email" | "password") {
    const nextTouched = { ...touched, [field]: true };
    setTouched(nextTouched);
    const errors = validateSignInFields(email, password);
    setFieldErrors((prev) => ({
      ...prev,
      [field]: errors[field],
    }));
  }

  function handleEmailChange(nextEmail: string) {
    setEmail(nextEmail);
    if (touched.email) {
      const errors = validateSignInFields(nextEmail, password);
      setFieldErrors((prev) => ({ ...prev, email: errors.email }));
    }
  }

  function handlePasswordChange(nextPassword: string) {
    setPassword(nextPassword);
    if (touched.password) {
      const errors = validateSignInFields(email, nextPassword);
      setFieldErrors((prev) => ({ ...prev, password: errors.password }));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setTouched({ email: true, password: true });

    const errors = validateSignInFields(email, password);
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      return;
    }

    const parsed = signInInputSchema.safeParse({ email, password, rememberMe });
    if (!parsed.success) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await authClient.signIn.email({
        email: parsed.data.email,
        password: parsed.data.password,
        rememberMe: parsed.data.rememberMe ?? true,
      });

      if (response.error) {
        setSubmitError(mapAuthErrorToMessage(response.error));
        return;
      }

      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("clinbase:auth-changed"));
      }
      router.push(destination);
      router.refresh();
    } catch {
      setSubmitError(
        "Não foi possível conectar ao serviço de autenticação. Verifique sua conexão e tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {nextPath && (
        <AuthStatusBanner
          variant="info"
          message="Faça login para acessar a área selecionada da sua conta."
        />
      )}

      {submitError && (
        <AuthStatusBanner
          variant="error"
          title="Não foi possível entrar"
          message={submitError}
        />
      )}

      <AuthField
        id="signin-email"
        name="email"
        label="E-mail"
        type="email"
        value={email}
        onChange={handleEmailChange}
        onBlur={() => handleFieldBlur("email")}
        autoComplete="username"
        enterKeyHint="next"
        spellCheck={false}
        placeholder="nome@instituicao.com.br"
        error={touched.email ? fieldErrors.email : null}
        disabled={submitting}
      />

      <div className="space-y-2">
        <AuthField
          id="signin-password"
          name="password"
          label="Senha"
          type="password"
          value={password}
          onChange={handlePasswordChange}
          onBlur={() => handleFieldBlur("password")}
          autoComplete="current-password"
          enterKeyHint="done"
          maxLength={128}
          error={touched.password ? fieldErrors.password : null}
          disabled={submitting}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
              disabled={submitting}
              className="h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-brand-accent)]"
            />
            <span>Manter sessão ativa neste dispositivo</span>
          </label>

          <Link
            href="/recuperar-senha"
            className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
          >
            Esqueci minha senha
          </Link>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        aria-busy={submitting}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)] disabled:cursor-not-allowed disabled:opacity-65"
      >
        {submitting && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>{submitting ? "Entrando..." : "Entrar"}</span>
      </button>

      <p className="border-t border-[var(--color-border-subtle)] pt-4 text-xs text-[var(--color-text-secondary)]">
        Ainda não tem conta?{" "}
        <Link
          href={
            nextPath
              ? `/cadastro?next=${encodeURIComponent(destination)}`
              : "/cadastro"
          }
          className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
        >
          Criar conta gratuita
        </Link>
      </p>
    </form>
  );
}
