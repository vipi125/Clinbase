import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Info } from "lucide-react";
import {
  INITIAL_SPECIALTIES,
  MATURITY_LABELS,
  PLATFORM_MODULES,
  type DynamicSpecialtyNavItem,
} from "@/domain/navigation";

export interface HomePageViewProps {
  readonly specialties?: readonly DynamicSpecialtyNavItem[];
  readonly totalPublishedChapters?: number;
  readonly databaseUnavailable?: boolean;
}

const FALLBACK_SPECIALTIES: readonly DynamicSpecialtyNavItem[] =
  INITIAL_SPECIALTIES.map((s) => ({
    slug: s.slug,
    name: s.name,
    publishedChapterCount: 0,
    maturity: s.maturity,
    isPilot: s.isPilot,
    plannedFocusTopics: s.plannedFocusTopics,
  }));

export function HomePageView({
  specialties,
  totalPublishedChapters = 0,
  databaseUnavailable = false,
}: HomePageViewProps) {
  const activeSpecialties =
    specialties && specialties.length > 0 ? specialties : FALLBACK_SPECIALTIES;
  const publishedSpecialties = activeSpecialties.filter(
    (item) => item.publishedChapterCount > 0,
  );
  const curatingSpecialties = activeSpecialties.filter(
    (item) => item.publishedChapterCount === 0,
  );
  const maturityEntries = Object.entries(MATURITY_LABELS);

  return (
    <div className="space-y-12 pb-4">
      {/* Abertura Editorial (Proposta A — limpa, sem card SaaS encaixotado) */}
      <header className="space-y-5 border-b border-[var(--color-border-subtle)] pb-8 pt-1">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--color-brand-accent)] uppercase">
          Plataforma brasileira de conhecimento clínico e terapêutico
        </p>

        <h1 className="max-w-3xl text-3xl font-bold tracking-[-0.025em] leading-[1.14] text-[var(--color-brand-primary)] sm:text-[40px]">
          Conhecimento clínico.
          <br />
          Decisões mais fundamentadas.
        </h1>

        <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--color-text-secondary)]">
          Base integrada para estudantes de Medicina, internos, residentes,
          generalistas e especialistas — reunindo biblioteca clínica
          estruturada, farmacologia brasileira, prescrições, acesso ao SUS e
          documentos médicos com rastreabilidade editorial.
        </p>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[var(--color-text-muted)]">
          <span>Consulta pública a conteúdos selecionados</span>
          <span aria-hidden="true" className="opacity-40">
            ·
          </span>
          <span>Revisão humana obrigatória</span>
          <span aria-hidden="true" className="opacity-40">
            ·
          </span>
          <span>Zero armazenamento de dados de pacientes</span>
        </div>
      </header>

      {/* Seção 1 — Biblioteca Clínica Dinâmica (conectada ao PostgreSQL real, sem hierarquia artificial de piloto) */}
      <section aria-labelledby="biblioteca-home-heading" className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              Biblioteca Clínica
            </p>
            <h2
              id="biblioteca-home-heading"
              className="mt-1 text-lg font-semibold tracking-[-0.015em] text-[var(--color-brand-primary)] sm:text-xl"
            >
              Especialidades e acervo publicado
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Todas as{" "}
              <span className="tabular-clinical font-medium text-[var(--color-text-primary)]">
                {activeSpecialties.length}
              </span>{" "}
              especialidades ativas possuem igual peso editorial. Capítulos em
              elaboração ou revisão clínica permanecem fora da consulta pública
              até aprovação formal.
            </p>
          </div>

          <Link
            href="/biblioteca"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent)] transition-opacity hover:opacity-80"
          >
            Explorar biblioteca completa
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {databaseUnavailable && (
          <div
            role="status"
            className="flex items-start gap-2.5 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              A contagem em tempo real de capítulos publicados está
              temporariamente indisponível. O índice de especialidades permanece
              acessível abaixo.
            </p>
          </div>
        )}

        {/* Especialidades que já possuem capítulos publicados */}
        {publishedSpecialties.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
                Com conteúdo publicado ({publishedSpecialties.length}{" "}
                {publishedSpecialties.length === 1
                  ? "especialidade"
                  : "especialidades"}
                {" · "}
                <span className="tabular-clinical">
                  {totalPublishedChapters}
                </span>{" "}
                {totalPublishedChapters === 1
                  ? "capítulo publicado"
                  : "capítulos publicados"}
                )
              </h3>
            </div>

            <div className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] md:grid-cols-2 md:divide-y-0">
              {publishedSpecialties.map((specialty, index) => {
                const isRightCol = index % 2 === 1;
                const isSecondRow = index >= 2;
                return (
                  <Link
                    key={specialty.slug}
                    href={`/biblioteca/${specialty.slug}`}
                    className={`group flex flex-col justify-between gap-3 py-5 transition-colors hover:bg-[var(--color-surface-card)]/70 ${
                      isRightCol
                        ? "md:border-l md:border-[var(--color-border-subtle)] md:pl-7"
                        : "md:pr-7"
                    } ${
                      isSecondRow
                        ? "md:border-t md:border-[var(--color-border-subtle)]"
                        : ""
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3">
                        <h4 className="text-base font-semibold text-[var(--color-brand-primary)] transition-colors group-hover:text-[var(--color-brand-accent)]">
                          {specialty.name}
                        </h4>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[var(--color-brand-accent)]">
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-[var(--color-brand-accent)]"
                          />
                          {MATURITY_LABELS.published.label}
                        </span>
                      </div>
                      <p className="tabular-clinical text-xs text-[var(--color-text-secondary)]">
                        {specialty.publishedChapterCount}{" "}
                        {specialty.publishedChapterCount === 1
                          ? "capítulo clínico publicado com snapshot revisado e referências rastreáveis."
                          : "capítulos clínicos publicados com snapshot revisado e referências rastreáveis."}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                      <span>Ler capítulos publicados</span>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-brand-accent)]"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Índice compacto e equilibrado das demais especialidades cadastradas */}
        {curatingSpecialties.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
              {publishedSpecialties.length > 0
                ? `Especialidades cadastradas em curadoria (${curatingSpecialties.length})`
                : `Especialidades cadastradas (${curatingSpecialties.length})`}
            </h3>

            <ul className="grid gap-x-6 gap-y-1 border-t border-[var(--color-border-subtle)] pt-3 sm:grid-cols-2 lg:grid-cols-3">
              {curatingSpecialties.map((specialty) => (
                <li key={specialty.slug}>
                  <Link
                    href={`/biblioteca/${specialty.slug}`}
                    className="group flex items-center justify-between gap-2 rounded-md py-1.5 text-xs text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
                  >
                    <span className="truncate font-medium">
                      {specialty.name}
                    </span>
                    <span className="shrink-0 text-[10px] text-[var(--color-text-muted)]">
                      Cadastrada
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Seção 2 — Índice Editorial dos 8 Módulos (2 colunas limpas) */}
      <section aria-labelledby="modulos-heading" className="space-y-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Arquitetura da Plataforma
          </p>
          <h2
            id="modulos-heading"
            className="mt-1 text-lg font-semibold tracking-[-0.015em] text-[var(--color-brand-primary)] sm:text-xl"
          >
            Os {PLATFORM_MODULES.length} módulos integrados do CLINBASE
          </h2>
        </div>

        <ol className="grid gap-x-10 border-t border-[var(--color-border-subtle)] md:grid-cols-2">
          {PLATFORM_MODULES.map((mod) => {
            const inner = (
              <div className="flex items-start gap-4 border-b border-[var(--color-border-subtle)] py-4">
                <span className="tabular-clinical mt-0.5 shrink-0 font-mono text-xs font-semibold text-[var(--color-brand-accent)]">
                  {mod.code}
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent)]">
                      {mod.title}
                    </h3>
                    <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">
                      {mod.href ? (
                        <span className="inline-flex items-center gap-1 text-[var(--color-text-secondary)] group-hover:text-[var(--color-brand-accent)]">
                          {mod.phaseLabel}
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </span>
                      ) : (
                        mod.phaseLabel
                      )}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {mod.summary}
                  </p>
                </div>
              </div>
            );

            return (
              <li key={mod.code}>
                {mod.href ? (
                  <Link href={mod.href} className="group block">
                    {inner}
                  </Link>
                ) : (
                  <div>{inner}</div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {/* Seção 3 — Governança Clínica: 4 Estados de Maturidade */}
      <section
        aria-labelledby="maturidade-heading"
        className="space-y-4 border-t border-[var(--color-border-subtle)] pt-8"
      >
        <div className="max-w-2xl space-y-1.5">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Governança Editorial
          </p>
          <h2
            id="maturidade-heading"
            className="text-base font-semibold text-[var(--color-brand-primary)]"
          >
            Diferenciação de maturidade do conteúdo clínico
          </h2>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Nenhum conteúdo é apresentado como validado apenas por estar
            cadastrado. Toda informação terapêutica exige fonte identificável,
            data e revisão humana qualificada antes da publicação.
          </p>
        </div>

        <ol className="grid gap-5 pt-2 sm:grid-cols-2 lg:grid-cols-4">
          {maturityEntries.map(([key, meta], index) => {
            const isPublished = key === "published";
            return (
              <li
                key={key}
                className={`border-t-2 pt-3 ${
                  isPublished
                    ? "border-[var(--color-brand-accent)]"
                    : "border-[var(--color-border-subtle)]"
                }`}
              >
                <div className="flex items-baseline gap-2">
                  <span className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
                    0{index + 1}
                  </span>
                  <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                    {meta.label}
                  </p>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {meta.description}
                </p>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
