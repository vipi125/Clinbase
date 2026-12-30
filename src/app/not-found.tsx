import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-8 text-center">
      <p className="tabular-clinical font-mono text-xs font-semibold text-[var(--color-brand-accent)]">
        ERRO 404
      </p>
      <h1 className="mt-2 text-2xl font-bold text-[var(--color-brand-primary)]">
        Página não encontrada
      </h1>
      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
        O endereço solicitado não existe ou ainda não foi publicado no CLINBASE.
      </p>
      <div className="mt-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-brand-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar à página inicial
        </Link>
      </div>
    </div>
  );
}
