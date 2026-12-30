import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookMarked,
  ClipboardList,
  FileCheck2,
  FileText,
} from "lucide-react";
import {
  MEDICAL_DOCUMENT_AREAS,
  type MedicalDocumentAreaMeta,
} from "@/domain/navigation";

export const metadata = {
  title: "Documentos Médicos",
};

const AREA_ICONS: Record<
  MedicalDocumentAreaMeta["id"],
  React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>
> = {
  prescriptions_recipes: FileText,
  certificates_declarations: FileCheck2,
  medication_reports_lme_judicial: ClipboardList,
  death_certificate: BookMarked,
};

export default function DocumentosMedicosPage() {
  return (
    <div className="space-y-10 pb-4">
      {/* Cabeçalho Editorial */}
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-7">
        <p className="text-[11px] font-semibold tracking-[0.14em] text-[var(--color-brand-accent)] uppercase">
          Módulo 08 · Documentos e Formulários Médicos
        </p>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
            Documentos médicos
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[var(--color-border-strong)]"
            />
            Acervo normativo em curadoria
          </span>
        </div>

        <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Área dedicada a orientar o preenchimento correto de documentos
          assistenciais brasileiros com base em normas vigentes da ANVISA, do
          CFM e do Ministério da Saúde. Cada documento reunirá{" "}
          <strong className="font-medium text-[var(--color-text-primary)]">
            Modo de Aprendizagem
          </strong>{" "}
          (finalidade, requisitos legais e erros frequentes) e{" "}
          <strong className="font-medium text-[var(--color-text-primary)]">
            Modo de Preenchimento
          </strong>{" "}
          local no navegador.
        </p>
      </header>

      {/* Catálogo das 4 Áreas Estruturais */}
      <section aria-labelledby="areas-documentos-heading" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="areas-documentos-heading"
            className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
          >
            Áreas do módulo ({MEDICAL_DOCUMENT_AREAS.length})
          </h2>
          <span className="text-xs text-[var(--color-text-muted)]">
            Sem formulários ativos nesta versão
          </span>
        </div>

        <div className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] md:grid-cols-2 md:divide-y-0">
          {MEDICAL_DOCUMENT_AREAS.map((area, index) => {
            const Icon = AREA_ICONS[area.id];
            const isRightCol = index % 2 === 1;
            const isSecondRow = index >= 2;

            return (
              <article
                key={area.id}
                className={`flex flex-col justify-between gap-4 py-6 ${
                  isRightCol
                    ? "md:border-l md:border-[var(--color-border-subtle)] md:pl-7"
                    : "md:pr-7"
                } ${
                  isSecondRow
                    ? "md:border-t md:border-[var(--color-border-subtle)]"
                    : ""
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-[var(--color-brand-accent)]">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden={true} />
                      <span className="tabular-clinical font-mono text-xs font-semibold">
                        {area.number}
                      </span>
                    </div>
                    <span className="text-[11px] text-[var(--color-text-muted)]">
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

                  <ul className="space-y-1 pt-1 text-xs text-[var(--color-text-muted)]">
                    {area.scopeHighlights.map((highlight) => (
                      <li key={highlight} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--color-border-strong)]"
                        />
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Governança e Privacidade (faixa limpa sem card pesado) */}
      <section
        aria-label="Diretrizes de governança e privacidade documental"
        className="space-y-5"
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-1.5 border-t border-[var(--color-border-subtle)] pt-4">
            <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
              Modelos oficiais versionados
            </h2>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Documentos oficiais controlados — como Declaração de Óbito e
              receituários controlados — seguirão exclusivamente as versões
              vigentes publicadas pelos órgãos oficiais, sem geração de PDFs
              informais substitutivos.
            </p>
          </div>

          <div className="space-y-1.5 border-t border-[var(--color-border-subtle)] pt-4">
            <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
              Privacidade e Zero dados de pacientes no servidor
            </h2>
            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              O futuro Modo de Preenchimento operará exclusivamente na memória
              local do navegador do profissional, sem transmissão ou
              armazenamento de dados de pacientes no CLINBASE.
            </p>
          </div>
        </div>

        <div>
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
