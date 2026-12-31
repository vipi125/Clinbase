import React from "react";
import Link from "next/link";
import { AuthStatusBanner } from "./AuthStatusBanner";

export interface PrivateAreaUnavailableProps {
  readonly title: string;
}

export function PrivateAreaUnavailable({
  title,
}: PrivateAreaUnavailableProps) {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="border-b border-[var(--color-border-subtle)] pb-5">
        <p className="font-mono text-[11px] font-medium tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Área autenticada
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)]">
          {title}
        </h1>
      </header>

      <AuthStatusBanner
        variant="info"
        title="Serviço de autenticação temporariamente indisponível"
        message="Não foi possível validar sua sessão neste ambiente. Os conteúdos abertos da plataforma continuam disponíveis para consulta."
      />

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/entrar"
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-sm font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
        >
          Ir para entrar
        </Link>
        <Link
          href="/"
          className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-4 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
        >
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
