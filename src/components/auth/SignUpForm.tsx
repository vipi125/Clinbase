"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authClient } from "@/auth/client";
import { mapAuthErrorToMessage } from "@/auth/error-messages";
import { sanitizeReturnPath } from "@/auth/navigation";
import { signUpInputSchema } from "@/auth/schemas";
import { AuthField } from "./AuthField";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface SignUpFormProps {
  readonly nextPath?: string | null;
}

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

function validateSignUpFields(
  name: string,
  email: string,
  password: string,
): FieldErrors {
  const parsed = signUpInputSchema.safeParse({ name, email, password });
  if (parsed.success) {
    return {};
  }

  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0];
    if (field === "name" && !errors.name) {
      errors.name = issue.message;
    } else if (field === "email" && !errors.email) {
      errors.email = issue.message;
    } else if (field === "password" && !errors.password) {
      errors.password = issue.message;
    }
  }
  return errors;
}

export function SignUpForm({ nextPath }: SignUpFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [touched, setTouched] = useState({
    name: false,
    email: false,
    password: false,
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successEmail, setSuccessEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const destination = nextPath
    ? sanitizeReturnPath(nextPath, "/completar-perfil")
    : "/completar-perfil";

  function handleFieldBlur(field: keyof FieldErrors) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const errors = validateSignUpFields(name, email, password);
    setFieldErrors((prev) => ({ ...prev, [field]: errors[field] }));
  }

  function handleChange(field: keyof FieldErrors, value: string) {
    const nextName = field === "name" ? value : name;
    const nextEmail = field === "email" ? value : email;
    const nextPassword = field === "password" ? value : password;

    if (field === "name") setName(value);
    if (field === "email") setEmail(value);
    if (field === "password") setPassword(value);

    if (touched[field]) {
      const errors = validateSignUpFields(nextName, nextEmail, nextPassword);
      setFieldErrors((prev) => ({ ...prev, [field]: errors[field] }));
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    setTouched({ name: true, email: true, password: true });

    const errors = validateSignUpFields(name, email, password);
    setFieldErrors(errors);
    if (errors.name || errors.email || errors.password) {
      return;
    }

    const parsed = signUpInputSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await authClient.signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (response.error) {
        setSubmitError(mapAuthErrorToMessage(response.error));
        return;
      }

      setSuccessEmail(parsed.data.email);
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
      {submitError && (
        <AuthStatusBanner
          variant="error"
          title="Não foi possível criar sua conta"
          message={submitError}
        />
      )}

      {successEmail && (
        <AuthStatusBanner
          variant="success"
          title="Conta criada com sucesso"
          message={`Cadastro concluído para ${successEmail}. Redirecionando para sua conta...`}
        />
      )}

      <AuthField
        id="signup-name"
        name="name"
        label="Nome completo"
        type="text"
        value={name}
        onChange={(value) => handleChange("name", value)}
        onBlur={() => handleFieldBlur("name")}
        autoComplete="name"
        enterKeyHint="next"
        minLength={2}
        maxLength={160}
        placeholder="Ex.: Dra. Ana Paula Ribeiro"
        error={touched.name ? fieldErrors.name : null}
        disabled={submitting}
      />

      <AuthField
        id="signup-email"
        name="email"
        label="E-mail"
        type="email"
        value={email}
        onChange={(value) => handleChange("email", value)}
        onBlur={() => handleFieldBlur("email")}
        autoComplete="username"
        enterKeyHint="next"
        spellCheck={false}
        placeholder="nome@instituicao.com.br"
        error={touched.email ? fieldErrors.email : null}
        disabled={submitting}
      />

      <AuthField
        id="signup-password"
        name="password"
        label="Senha"
        type="password"
        value={password}
        onChange={(value) => handleChange("password", value)}
        onBlur={() => handleFieldBlur("password")}
        autoComplete="new-password"
        enterKeyHint="done"
        minLength={8}
        maxLength={128}
        hint="Mínimo de 8 caracteres. Você pode usar gerenciador de senhas."
        error={touched.password ? fieldErrors.password : null}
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
        <span>{submitting ? "Criando conta..." : "Criar conta gratuita"}</span>
      </button>

      <div className="space-y-2 border-t border-[var(--color-border-subtle)] pt-4 text-xs text-[var(--color-text-secondary)]">
        <p>
          Já possui uma conta?{" "}
          <Link
            href={
              nextPath
                ? `/entrar?next=${encodeURIComponent(destination)}`
                : "/entrar"
            }
            className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
          >
            Entrar
          </Link>
        </p>
        <p>
          Precisa confirmar um endereço já cadastrado?{" "}
          <Link
            href="/verificar-email"
            className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
          >
            Verificar e-mail
          </Link>
        </p>
      </div>
    </form>
  );
}
