import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export interface ModulePlaceholderPageProps {
  eyebrow: string;
  title: string;
  description: string;
  statusLabel: string;
  details: string[];
}

export function ModulePlaceholderPage({
  eyebrow,
  title,
  description,
  statusLabel,
  details,
}: ModulePlaceholderPageProps) {
  return (
    <div className="space-y-8 pb-4">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-7">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--color-brand-accent)] uppercase">
          {eyebrow}
        </p>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
            {title}
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[var(--color-border-strong)]"
            />
            {statusLabel}
          </span>
        </div>

        <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          {description}
        </p>
      </header>

      <section aria-labelledby="escopo-modulo-heading" className="space-y-4">
        <h2
          id="escopo-modulo-heading"
          className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          O que integrará esta área
        </h2>

        <ol className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {details.map((item, index) => (
            <li
              key={item}
              className="flex items-baseline gap-3.5 py-3.5 text-sm leading-relaxed text-[var(--color-text-secondary)]"
            >
              <span className="tabular-clinical shrink-0 font-mono text-xs text-[var(--color-text-muted)]">
                0{index + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ol>

        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar para a página inicial
          </Link>
        </div>
      </section>
    </div>
  );
}
