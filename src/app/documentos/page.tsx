import React from "react";
import Link from "next/link";
import { ArrowLeft, BookOpenCheck, ClipboardCheck, ShieldCheck } from "lucide-react";
import { MEDICAL_DOCUMENT_AREAS } from "@/domain/navigation";

export const metadata = {
  title: "Documentos Médicos",
};

export default function DocumentosMedicosPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
          Módulo 08 · Documentos e Formulários Médicos
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-brand-primary)] sm:text-3xl">
            Documentos médicos
          </h1>
          <span className="rounded-full bg-[var(--color-surface-subtle)] px-3 py-1 text-xs font-medium text-[var(--color-text-secondary)]">
            Em preparação · Etapa 1.8
          </span>
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Área dedicada a orientar o preenchimento correto de documentos
          assistenciais brasileiros com base em normas vigentes (ANVISA, CFM e
          Ministério da Saúde). Quando implementado na Etapa 1.8, cada documento
          oferecerá <strong>Modo de Aprendizagem</strong> e{" "}
          <strong>Modo de Preenchimento</strong> local no navegador.
        </p>
      </div>

      {/* Quatro áreas estruturais do módulo */}
      <section aria-labelledby="areas-documentos-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="areas-documentos-heading"
            className="text-sm font-semibold tracking-wide text-[var(--color-text-primary)] uppercase"
          >
            Áreas estruturais do módulo ({MEDICAL_DOCUMENT_AREAS.length})
          </h2>
          <span className="text-xs text-[var(--color-text-muted)]">
            Formulários funcionais e guias oficiais serão publicados na Etapa 1.8
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {MEDICAL_DOCUMENT_AREAS.map((area) => (
            <article
              key={area.id}
              className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-accent-foreground)]">
                      <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="tabular-clinical font-mono text-xs font-semibold text-[var(--color-brand-accent)]">
                      Área {area.number}
                    </span>
                  </div>
                  <span className="rounded-full bg-[var(--color-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)]">
                    {area.statusLabel}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-semibold text-[var(--color-brand-primary)]">
                    {area.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {area.description}
                  </p>
                </div>

                <ul className="space-y-1.5 border-t border-[var(--color-border-subtle)] pt-3 text-xs text-[var(--color-text-secondary)]">
                  {area.scopeHighlights.map((highlight) => (
                    <li key={highlight} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-brand-accent)]"
                      />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Nota transparente de governança e privacidade */}
      <section className="rounded-2xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <BookOpenCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
                Modelos oficiais versionados
              </h2>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                Documentos controlados e oficiais (como Declaração de Óbito e
                receituários controlados) seguirão rigorosamente as versões
                vigentes dos órgãos oficiais, sem geração de PDFs informais
                substitutivos.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
                Privacidade e Zero PHI no servidor
              </h2>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                O futuro Modo de Preenchimento funcionará exclusivamente na
                memória local do navegador, sem envio ou armazenamento de dados
                de pacientes no servidor do CLINBASE.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 border-t border-[var(--color-border-subtle)] pt-4">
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
