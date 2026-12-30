import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, ShieldAlert } from "lucide-react";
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
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/biblioteca"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Biblioteca Clínica
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-brand-primary)] sm:text-3xl">
            {specialty.name}
          </h1>
          <span className="rounded-full bg-[var(--color-surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
            {maturity.label}
          </span>
          {specialty.isPilot && (
            <span className="rounded-full bg-[var(--color-brand-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-brand-accent-foreground)]">
              Especialidade-piloto MVP
            </span>
          )}
        </div>
      </div>

      <section className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-6">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-clinical-warning-bg)] text-[var(--color-clinical-warning-text)]">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Nenhum conteúdo clínico publicado nesta especialidade ainda
            </h2>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {maturity.description} Na política editorial do CLINBASE, dados
              clínicos nunca são preenchidos com textos fictícios — os tópicos
              aparecerão aqui somente após persistência em banco (Etapa 1.2),
              revisão humana qualificada (Etapa 1.3) e publicação de{" "}
              <code className="font-mono text-[11px]">published_snapshot</code>{" "}
              (Etapa 1.5).
            </p>
          </div>
        </div>

        {specialty.plannedFocusTopics && (
          <div className="mt-5 border-t border-[var(--color-border-subtle)] pt-4">
            <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
              <BookOpen
                className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
                aria-hidden="true"
              />
              Tópicos prioritários planejados para curadoria piloto
            </p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {specialty.plannedFocusTopics.map((topic) => (
                <li
                  key={topic}
                  className="flex items-center justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-3.5 py-2.5 text-xs"
                >
                  <span className="font-medium text-[var(--color-text-primary)]">
                    {topic}
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    Aguardando curadoria
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
