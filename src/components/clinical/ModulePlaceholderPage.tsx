import React from "react";
import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";

export interface ModulePlaceholderPageProps {
  eyebrow: string;
  title: string;
  description: string;
  plannedStage: string;
  details: string[];
}

export function ModulePlaceholderPage({
  eyebrow,
  title,
  description,
  plannedStage,
  details,
}: ModulePlaceholderPageProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
          {eyebrow}
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-brand-primary)] sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
          {description}
        </p>
      </div>

      <section className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-accent-foreground)]">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Em preparação editorial e técnica
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Entrega prevista: {plannedStage}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-[var(--color-surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
            Sem dados fictícios
          </span>
        </div>

        <ul className="mt-4 space-y-2 text-sm text-[var(--color-text-secondary)]">
          {details.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-brand-accent)]"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-3.5 py-2 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-brand-accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar para a página inicial
          </Link>
        </div>
      </section>
    </div>
  );
}
