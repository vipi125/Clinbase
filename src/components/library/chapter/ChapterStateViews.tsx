import React from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Lock } from "lucide-react";

export function ChapterAuthRequiredState({
  specialtySlug,
  specialtyName,
  returnPath,
}: {
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly returnPath: string;
}) {
  const encodedNext = encodeURIComponent(returnPath);

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-6">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-5">
        <Link
          href={`/biblioteca/${specialtySlug}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {specialtyName}
        </Link>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)]">
          Conteúdo exclusivo para usuários autenticados
        </h1>
      </header>

      <section className="flex items-start gap-3 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-4">
        <Lock
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
          aria-hidden="true"
        />
        <div className="space-y-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <p className="font-semibold text-[var(--color-text-primary)]">
            Entre ou crie uma conta gratuita para continuar a leitura
          </p>
          <p>
            Este capítulo clínico está disponível integralmente após o login no
            CLINBASE, sem custo e sem exigência de assinatura.
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={`/entrar?next=${encodedNext}`}
          className="inline-flex h-10 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
        >
          Entrar na minha conta
        </Link>
        <Link
          href={`/cadastro?next=${encodedNext}`}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-4 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
        >
          Criar conta gratuita
        </Link>
      </div>
    </div>
  );
}

export function ChapterInvalidSnapshotState({
  specialtySlug,
  specialtyName,
}: {
  readonly specialtySlug: string;
  readonly specialtyName: string;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-6">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-5">
        <Link
          href={`/biblioteca/${specialtySlug}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {specialtyName}
        </Link>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--color-brand-primary)]">
          Versão publicada indisponível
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
        <div className="space-y-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <p className="font-semibold text-[var(--color-text-primary)]">
            Não foi possível validar a integridade desta versão publicada
          </p>
          <p>
            Por segurança clínica, o CLINBASE não exibe versões parcialmente
            atualizadas ou com registro editorial inconsistente. Nossa equipe
            editorial será responsável por republicar a versão íntegra.
          </p>
        </div>
      </section>

      <Link
        href={`/biblioteca/${specialtySlug}`}
        className="inline-flex h-9 items-center justify-center rounded-lg border border-[var(--color-border-strong)] px-3.5 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
      >
        Voltar para {specialtyName}
      </Link>
    </div>
  );
}

export function ChapterLoadingSkeleton() {
  return (
    <div
      className="space-y-8 pb-6"
      aria-busy="true"
      aria-label="Carregando capítulo clínico"
    >
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <div className="h-3 w-48 animate-pulse rounded bg-[var(--color-surface-subtle)]" />
        <div className="h-8 w-80 animate-pulse rounded bg-[var(--color-surface-subtle)]" />
        <div className="h-4 w-full max-w-2xl animate-pulse rounded bg-[var(--color-surface-subtle)]" />
      </header>

      <div className="space-y-6">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="space-y-3 border-t border-[var(--color-border-subtle)] pt-5"
          >
            <div className="h-5 w-44 animate-pulse rounded bg-[var(--color-surface-subtle)]" />
            <div className="h-4 w-full max-w-3xl animate-pulse rounded bg-[var(--color-surface-subtle)]" />
            <div className="h-4 w-5/6 max-w-2xl animate-pulse rounded bg-[var(--color-surface-subtle)]" />
          </div>
        ))}
      </div>
    </div>
  );
}
