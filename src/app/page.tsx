import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileSearch,
  Lock,
  Shield,
  Sparkles,
} from "lucide-react";
import { ClinbaseLogo } from "@/components/brand/ClinbaseLogo";
import { HeroSearchButton } from "@/components/home/HeroSearchButton";
import {
  INITIAL_SPECIALTIES,
  MATURITY_LABELS,
  PLATFORM_MODULES,
} from "@/domain/navigation";

export default function HomePage() {
  const pilotSpecialties = INITIAL_SPECIALTIES.filter((item) => item.isPilot);

  return (
    <div className="space-y-10">
      {/* Cabeçalho Institucional Editorial (Proposta A) */}
      <section className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-6 sm:p-8 lg:p-10">
        <div className="max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <ClinbaseLogo variant="full" />
            <span className="rounded-full border border-[var(--color-border-subtle)] bg-[var(--color-brand-accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-brand-accent-foreground)]">
              MVP v0.1 · Etapa 1.1
            </span>
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-brand-primary)] sm:text-4xl">
            Conhecimento clínico.
            <br />
            <span className="text-[var(--color-brand-accent)]">
              Decisões mais fundamentadas.
            </span>
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)] sm:text-base">
            Plataforma brasileira de conhecimento clínico e terapêutico
            desenhada para estudantes de Medicina, internos, residentes, médicos
            generalistas e especialistas. Informação médica organizada em blocos
            estruturados, farmacologia independente, prescrições copiáveis e
            rastreabilidade integral por fontes oficiais e científicas.
          </p>

          <div className="pt-1">
            <HeroSearchButton />
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-[var(--color-text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2
                className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
                aria-hidden="true"
              />
              Consulta pública gratuita a conteúdos selecionados
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Shield
                className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
                aria-hidden="true"
              />
              Revisão humana obrigatória e histórico imutável
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock
                className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
                aria-hidden="true"
              />
              Sem armazenamento de dados de pacientes
            </span>
          </div>
        </div>
      </section>

      {/* Especialidades-Piloto & Transparência Editorial */}
      <section aria-labelledby="piloto-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
              Foco Piloto do MVP
            </p>
            <h2
              id="piloto-heading"
              className="text-xl font-bold tracking-tight text-[var(--color-brand-primary)]"
            >
              Especialidades-piloto cadastradas
            </h2>
          </div>
          <Link
            href="/biblioteca"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-brand-accent)] hover:underline"
          >
            Ver todas as {INITIAL_SPECIALTIES.length} especialidades
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {pilotSpecialties.map((specialty) => (
            <Link
              key={specialty.slug}
              href={`/biblioteca/${specialty.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-5 transition-colors hover:border-[var(--color-brand-accent)]"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-accent-foreground)]">
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="rounded-full bg-[var(--color-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)]">
                    {MATURITY_LABELS[specialty.maturity].label}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-semibold text-[var(--color-brand-primary)] group-hover:text-[var(--color-brand-accent)]">
                    {specialty.name}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    Estrutura pronta para receber conteúdos-piloto revisados com
                    fontes primárias nas Etapas 1.3–1.5 (doenças, farmacologia,
                    protocolos e prescrições).
                  </p>
                </div>

                {specialty.plannedFocusTopics && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {specialty.plannedFocusTopics.map((topic) => (
                      <span
                        key={topic}
                        className="rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)]"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-3 text-xs font-medium text-[var(--color-brand-accent)]">
                <span>Abrir estrutura</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Arquitetura dos 8 Módulos */}
      <section aria-labelledby="modulos-heading" className="space-y-4">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
            Visão Estrutural Preservada
          </p>
          <h2
            id="modulos-heading"
            className="text-xl font-bold tracking-tight text-[var(--color-brand-primary)]"
          >
            Os {PLATFORM_MODULES.length} módulos integrados do CLINBASE
          </h2>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {PLATFORM_MODULES.map((mod) => {
            const cardInner = (
              <div className="flex h-full flex-col justify-between rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-4 transition-colors hover:border-[var(--color-border-strong)]">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tabular-clinical font-mono text-[11px] font-semibold text-[var(--color-brand-accent)]">
                      {mod.code}
                    </span>
                    <span className="rounded bg-[var(--color-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-text-secondary)]">
                      {mod.phaseLabel}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                    {mod.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {mod.summary}
                  </p>
                </div>
              </div>
            );

            return mod.href ? (
              <Link key={mod.code} href={mod.href} className="block h-full">
                {cardInner}
              </Link>
            ) : (
              <div key={mod.code} className="h-full">
                {cardInner}
              </div>
            );
          })}
        </div>
      </section>

      {/* Estados de Maturidade Editorial */}
      <section
        aria-labelledby="maturidade-heading"
        className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-5 sm:p-6"
      >
        <div className="flex items-center gap-2.5">
          <FileSearch
            className="h-4 w-4 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <h2
            id="maturidade-heading"
            className="text-sm font-semibold text-[var(--color-brand-primary)]"
          >
            Governança clínica: diferenciação de maturidade de conteúdo
          </h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          Nenhum conteúdo clínico é apresentado como validado apenas por estar
          cadastrado. Toda informação terapêutica exige fonte identificável,
          data e revisão humana qualificada antes da publicação.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(MATURITY_LABELS).map(([key, meta]) => (
            <div
              key={key}
              className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] p-3"
            >
              <div className="flex items-center gap-1.5">
                <Sparkles
                  className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {meta.label}
                </p>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                {meta.description}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
