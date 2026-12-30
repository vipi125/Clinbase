import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";
import { INITIAL_SPECIALTIES, MATURITY_LABELS } from "@/domain/navigation";

export function generateStaticParams() {
  return INITIAL_SPECIALTIES.map((specialty) => ({
    slug: specialty.slug,
  }));
}

export default async function SpecialtyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const specialty = INITIAL_SPECIALTIES.find((item) => item.slug === slug);

  if (!specialty) {
    notFound();
  }

  const maturity = MATURITY_LABELS[specialty.maturity];

  return (
    <div className="space-y-8 pb-4">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <Link
          href="/biblioteca"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Biblioteca Clínica
        </Link>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
            {specialty.name}
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[var(--color-border-strong)]"
            />
            {maturity.label}
            {specialty.isPilot ? " · Curadoria prioritária" : ""}
          </span>
        </div>
      </header>

      {/* Nota editorial sóbria */}
      <section className="flex items-start gap-3 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-3.5">
        <Info
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Nenhum conteúdo clínico publicado nesta especialidade ainda
          </h2>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {maturity.description} Na política editorial do CLINBASE, nenhum
            conteúdo médico é exibido sem validação clínica — os capítulos serão
            publicados somente após revisão humana qualificada e vinculação de
            fontes científicas e oficiais verificáveis.
          </p>
        </div>
      </section>

      {specialty.plannedFocusTopics &&
        specialty.plannedFocusTopics.length > 0 && (
          <section aria-labelledby="topicos-heading" className="space-y-3">
            <h2
              id="topicos-heading"
              className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
            >
              Tópicos prioritários previstos para curadoria
            </h2>

            <ol className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
              {specialty.plannedFocusTopics.map((topic, index) => (
                <li
                  key={topic}
                  className="flex items-center justify-between gap-4 py-3 text-sm"
                >
                  <div className="flex items-baseline gap-3">
                    <span className="tabular-clinical font-mono text-xs text-[var(--color-text-muted)]">
                      0{index + 1}
                    </span>
                    <span className="font-medium text-[var(--color-text-primary)]">
                      {topic}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs text-[var(--color-text-muted)]">
                    Aguardando curadoria
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
    </div>
  );
}
