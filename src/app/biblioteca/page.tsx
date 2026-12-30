import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { INITIAL_SPECIALTIES, MATURITY_LABELS } from "@/domain/navigation";

export const metadata = {
  title: "Biblioteca Clínica",
};

export default function BibliotecaPage() {
  const pilots = INITIAL_SPECIALTIES.filter((s) => s.isPilot);
  const others = INITIAL_SPECIALTIES.filter((s) => !s.isPilot);

  return (
    <div className="space-y-10 pb-4">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-7">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--color-brand-accent)] uppercase">
          Módulo 01 · Biblioteca Clínica
        </p>
        <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
          Especialidades cadastradas
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Estrutura dinâmica preparada para expansão contínua de especialidades
          médicas. A curadoria inicial prioriza Cardiologia, Clínica Médica,
          Emergência e Urologia, com publicação condicionada à revisão clínica e
          fontes verificáveis.
        </p>
      </header>

      {/* Especialidades-piloto */}
      <section aria-labelledby="piloto-bib-heading" className="space-y-4">
        <h2
          id="piloto-bib-heading"
          className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Especialidades-piloto ({pilots.length})
        </h2>

        <div className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] md:grid-cols-2 md:divide-y-0">
          {pilots.map((specialty, index) => {
            const isRightCol = index % 2 === 1;
            const isSecondRow = index >= 2;
            return (
              <Link
                key={specialty.slug}
                href={`/biblioteca/${specialty.slug}`}
                className={`group flex flex-col justify-between gap-2.5 py-5 transition-colors hover:bg-[var(--color-surface-card)]/70 ${
                  isRightCol
                    ? "md:border-l md:border-[var(--color-border-subtle)] md:pl-7"
                    : "md:pr-7"
                } ${
                  isSecondRow
                    ? "md:border-t md:border-[var(--color-border-subtle)]"
                    : ""
                }`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold text-[var(--color-brand-primary)] transition-colors group-hover:text-[var(--color-brand-accent)]">
                    {specialty.name}
                  </h3>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    {MATURITY_LABELS[specialty.maturity].label}
                  </span>
                </div>

                {specialty.plannedFocusTopics &&
                specialty.plannedFocusTopics.length > 0 ? (
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {specialty.plannedFocusTopics.join(" · ")}
                  </p>
                ) : (
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    Doenças, farmacologia, protocolos e prescrições em
                    preparação editorial.
                  </p>
                )}

                <span className="inline-flex items-center gap-1 pt-1 text-xs text-[var(--color-text-muted)] group-hover:text-[var(--color-brand-accent)]">
                  Abrir estrutura
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Demais especialidades */}
      <section aria-labelledby="outras-bib-heading" className="space-y-4">
        <h2
          id="outras-bib-heading"
          className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Demais especialidades cadastradas ({others.length})
        </h2>

        <ul className="grid border-t border-[var(--color-border-subtle)] sm:grid-cols-2 lg:grid-cols-3">
          {others.map((specialty) => (
            <li
              key={specialty.slug}
              className="border-b border-[var(--color-border-subtle)]"
            >
              <Link
                href={`/biblioteca/${specialty.slug}`}
                className="group flex items-center justify-between px-1 py-3 text-sm transition-colors hover:text-[var(--color-brand-accent)] sm:pr-5"
              >
                <span className="font-medium text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent)]">
                  {specialty.name}
                </span>
                <ArrowRight
                  className="h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
