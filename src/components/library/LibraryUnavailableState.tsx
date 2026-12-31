import React from "react";
import Link from "next/link";
import { AlertCircle } from "lucide-react";

export interface LibraryUnavailableStateProps {
  readonly heading: string;
  readonly backHref?: string;
  readonly backLabel?: string;
}

export function LibraryUnavailableState({
  heading,
  backHref = "/",
  backLabel = "Voltar ao início",
}: LibraryUnavailableStateProps) {
  return (
    <div className="space-y-8 pb-4">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--color-brand-accent)] uppercase">
          Módulo 01 · Biblioteca Clínica
        </p>
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
          {heading}
        </h1>
      </header>

      <section
        role="alert"
        className="flex items-start gap-3 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-4"
      >
        <AlertCircle
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-secondary)]"
          aria-hidden="true"
        />
        <div className="space-y-1.5">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Biblioteca temporariamente indisponível
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Não foi possível consultar a base de conhecimento clínico neste
            momento. Tente recarregar a página em instantes.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={backHref}
          className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-3.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
        >
          {backLabel}
        </Link>
      </div>
    </div>
  );
}
