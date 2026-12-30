import React from "react";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { INITIAL_SPECIALTIES, MATURITY_LABELS } from "@/domain/navigation";

export const metadata = {
  title: "Biblioteca Clínica",
};

export default function BibliotecaPage() {
  const pilots = INITIAL_SPECIALTIES.filter((s) => s.isPilot);
  const others = INITIAL_SPECIALTIES.filter((s) => !s.isPilot);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
          Módulo 01 · Biblioteca Clínica
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-brand-primary)] sm:text-3xl">
          Especialidades cadastradas
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Arquitetura aberta para expansão dinâmica de especialidades. O MVP
          prioriza conteúdos-piloto de qualidade em Cardiologia, Clínica Médica,
          Emergência e Urologia, sempre publicados após revisão humana e
          vinculação de fontes oficiais.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-[var(--color-text-primary)] uppercase">
          Especialidades-piloto ({pilots.length})
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {pilots.map((specialty) => (
            <Link
              key={specialty.slug}
              href={`/biblioteca/${specialty.slug}`}
              className="group rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-5 transition-colors hover:border-[var(--color-brand-accent)]"
            >
              <div className="flex items-center justify-between gap-2">
                <BookOpen
                  className="h-4 w-4 text-[var(--color-brand-accent)]"
                  aria-hidden="true"
                />
                <span className="rounded-full bg-[var(--color-brand-accent-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-brand-accent-foreground)]">
                  Piloto MVP
                </span>
              </div>
              <h3 className="mt-3 text-base font-semibold text-[var(--color-brand-primary)] group-hover:text-[var(--color-brand-accent)]">
                {specialty.name}
              </h3>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {MATURITY_LABELS[specialty.maturity].label}
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-[var(--color-text-secondary)] uppercase">
          Demais especialidades planejadas ({others.length})
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((specialty) => (
            <Link
              key={specialty.slug}
              href={`/biblioteca/${specialty.slug}`}
              className="flex items-center justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-4 py-3 text-sm transition-colors hover:border-[var(--color-brand-accent)]"
            >
              <span className="font-medium text-[var(--color-text-primary)]">
                {specialty.name}
              </span>
              <ArrowRight
                className="h-3.5 w-3.5 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
