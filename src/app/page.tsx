import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import {
  INITIAL_SPECIALTIES,
  MATURITY_LABELS,
  PLATFORM_MODULES,
} from "@/domain/navigation";

export default function HomePage() {
  const pilotSpecialties = INITIAL_SPECIALTIES.filter((item) => item.isPilot);
  const maturityEntries = Object.entries(MATURITY_LABELS);

  return (
    <div className="space-y-12 pb-4">
      {/* Abertura Editorial (sem card SaaS encaixotado, sem duplicação de logo/busca) */}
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
          estruturada, farmacologia, prescrições, acesso ao SUS e documentos
          médicos com rastreabilidade editorial.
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

      {/* Seção 1 — Frentes iniciais de validação de conteúdo (todas as 18 especialidades com igual peso estrutural) */}
      <section aria-labelledby="piloto-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              Biblioteca Clínica
            </p>
            <h2
              id="piloto-heading"
              className="mt-1 text-lg font-semibold tracking-[-0.015em] text-[var(--color-brand-primary)] sm:text-xl"
            >
              Áreas de validação inicial
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Todas as {INITIAL_SPECIALTIES.length} especialidades cadastradas
              possuem igual relevância e estão disponíveis na biblioteca e no
              perfil. As quatro áreas abaixo representam apenas a frente inicial
              de validação de curadoria.
            </p>
          </div>

          <Link
            href="/biblioteca"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent)] transition-opacity hover:opacity-80"
          >
            Ver todas as {INITIAL_SPECIALTIES.length} especialidades
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] md:grid-cols-2 md:divide-y-0">
          {pilotSpecialties.map((specialty, index) => {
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
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-base font-semibold text-[var(--color-brand-primary)] transition-colors group-hover:text-[var(--color-brand-accent)]">
                      {specialty.name}
                    </h3>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[var(--color-border-strong)]"
                      />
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
                      Doenças, farmacologia, protocolos terapêuticos e
                      prescrições em preparação editorial.
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
                  <span>Acessar estrutura</span>
                  <ArrowUpRight
                    className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-brand-accent)]"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            );
          })}
        </div>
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

      {/* Seção 3 — Governança Clínica: 4 Estados de Maturidade (faixa limpa, sem card-in-card e sem Sparkles) */}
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
