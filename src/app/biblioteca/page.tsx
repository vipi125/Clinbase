import React from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { MATURITY_LABELS } from "@/domain/navigation";
import { loadLibraryOverviewForCurrentActor } from "@/services/library";
import { LibraryUnavailableState } from "@/components/library/LibraryUnavailableState";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Biblioteca Clínica",
};

function formatPublishedCount(count: number): string {
  if (count === 0) {
    return "Nenhum capítulo publicado";
  }
  if (count === 1) {
    return "1 capítulo publicado";
  }
  return `${count} capítulos publicados`;
}

export default async function BibliotecaPage() {
  const result = await loadLibraryOverviewForCurrentActor();

  if (result.status === "unavailable") {
    return <LibraryUnavailableState heading="Biblioteca Clínica" />;
  }

  const pilots = result.specialties.filter((specialty) => specialty.isPilot);
  const others = result.specialties.filter((specialty) => !specialty.isPilot);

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
          Catálogo estruturado por especialidade médica. Cada capítulo só é
          exibido após revisão clínica qualificada e vinculação de fontes
          científicas verificáveis.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-1 text-xs text-[var(--color-text-muted)]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="tabular-clinical">
              {result.specialties.length} especialidades ativas
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-clinical">
              {formatPublishedCount(result.totalPublishedChapters)}
            </span>
          </div>

          {result.accessLevel === "anonymous" ? (
            <p className="text-xs text-[var(--color-text-secondary)]">
              Visualizando conteúdos abertos.{" "}
              <Link
                href="/entrar?next=%2Fbiblioteca"
                className="font-medium text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
              >
                Entrar gratuitamente
              </Link>{" "}
              para acesso completo.
            </p>
          ) : (
            <p className="text-xs text-[var(--color-text-secondary)]">
              Sessão autenticada · Acesso completo aos conteúdos validados
            </p>
          )}
        </div>
      </header>

      {result.specialties.length === 0 ? (
        <section className="border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Nenhuma especialidade ativa cadastrada
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            A estrutura taxonômica da Biblioteca Clínica ainda não possui
            especialidades habilitadas para consulta.
          </p>
        </section>
      ) : (
        <>
          {/* Frentes iniciais de validacao de conteudo */}
          {pilots.length > 0 && (
            <section
              aria-labelledby="piloto-bib-heading"
              className="space-y-4"
            >
              <div className="space-y-1">
                <h2
                  id="piloto-bib-heading"
                  className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
                >
                  Frentes iniciais de conteúdo ({pilots.length})
                </h2>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Áreas selecionadas apenas para validação inicial de curadoria.
                  Todas as {result.specialties.length} especialidades cadastradas
                  têm igual estrutura, podem receber capítulos e estão livres
                  para seleção no seu perfil.
                </p>
              </div>

              <div className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] md:grid-cols-2 md:divide-y-0">
                {pilots.map((specialty, index) => {
                  const isRightCol = index % 2 === 1;
                  const isSecondRow = index >= 2;
                  const maturity = MATURITY_LABELS[specialty.maturity];

                  return (
                    <Link
                      key={specialty.id}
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
                        <span className="shrink-0 text-[11px] text-[var(--color-text-muted)]">
                          {maturity.label}
                        </span>
                      </div>

                      <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {specialty.description ??
                          (specialty.publishedChapterCount > 0
                            ? "Capítulos clínicos revisados disponíveis para consulta estruturada."
                            : "Área de validação inicial em preparação editorial.")}
                      </p>

                      <div className="flex items-center justify-between gap-3 pt-1 text-xs">
                        <span className="tabular-clinical text-[var(--color-text-muted)]">
                          {formatPublishedCount(
                            specialty.publishedChapterCount,
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[var(--color-text-muted)] group-hover:text-[var(--color-brand-accent)]">
                          {specialty.publishedChapterCount > 0
                            ? "Abrir capítulos"
                            : "Abrir estrutura"}
                          <ArrowUpRight
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Demais especialidades */}
          {others.length > 0 && (
            <section
              aria-labelledby="outras-bib-heading"
              className="space-y-4"
            >
              <h2
                id="outras-bib-heading"
                className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
              >
                Outras especialidades cadastradas ({others.length})
              </h2>

              <ul className="grid border-t border-[var(--color-border-subtle)] sm:grid-cols-2 lg:grid-cols-3">
                {others.map((specialty) => (
                  <li
                    key={specialty.id}
                    className="border-b border-[var(--color-border-subtle)]"
                  >
                    <Link
                      href={`/biblioteca/${specialty.slug}`}
                      className="group flex items-center justify-between gap-3 px-1 py-3 text-sm transition-colors hover:text-[var(--color-brand-accent)] sm:pr-5"
                    >
                      <span className="min-w-0 truncate font-medium text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent)]">
                        {specialty.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {specialty.publishedChapterCount > 0 && (
                          <span className="tabular-clinical font-mono text-[11px] text-[var(--color-brand-accent)]">
                            {specialty.publishedChapterCount}
                          </span>
                        )}
                        <ArrowRight
                          className="h-3.5 w-3.5 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                          aria-hidden="true"
                        />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
