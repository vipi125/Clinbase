import React from "react";
import Link from "next/link";
import { FileText, ShieldCheck } from "lucide-react";
import { LibraryUnavailableState } from "@/components/library/LibraryUnavailableState";
import { PharmacologyCatalogClient } from "@/components/pharmacology/PharmacologyCatalogClient";
import { loadPharmacologyCatalogForCurrentActor } from "@/services/pharmacology";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Farmacologia Brasileira · CLINBASE",
  description:
    "Catálogo farmacológico brasileiro com princípios ativos (DCB), apresentações confirmadas ANVISA, restrições de dispensação, RENAME/SUS e tetos regulatórios CMED.",
};

export default async function MedicamentosPage() {
  const initialData = await loadPharmacologyCatalogForCurrentActor({
    limit: 30,
  });

  if (initialData.status === "unavailable") {
    return (
      <LibraryUnavailableState
        heading="Farmacologia Brasileira"
        backHref="/"
        backLabel="Voltar para o início"
      />
    );
  }

  return (
    <div className="space-y-8 pb-8">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--color-brand-accent)] uppercase">
            Módulo 02 · Farmacologia Brasileira
          </p>
          <Link
            href="/prescricoes"
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Abrir Prescrição Estruturada
          </Link>
        </div>

        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
          Catálogo Farmacológico Brasileiro
        </h1>

        <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Consulte princípios ativos oficiais (DCB/ANVISA), apresentações
          comerciais confirmadas por número de registro, restrições de
          dispensação, presença na RENAME 2024 e tetos regulatórios CMED (PF,
          PMC e PMVG) com separação explícita entre dado regulatório e revisão
          clínica.
        </p>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-[var(--color-text-muted)]">
          <span className="tabular-clinical">
            <strong className="font-semibold text-[var(--color-text-primary)]">
              {initialData.totalActiveIngredients}
            </strong>{" "}
            princípios ativos reconciliados
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-clinical">
            <strong className="font-semibold text-[var(--color-text-primary)]">
              {initialData.totalRegulatoryProducts}
            </strong>{" "}
            apresentações oficiais ANVISA/CMED
          </span>
          <span aria-hidden="true">·</span>
          <span className="tabular-clinical">
            <strong className="font-semibold text-[var(--color-text-primary)]">
              {initialData.totalRenameEntries}
            </strong>{" "}
            registros RENAME 2024 (2ª ed.)
          </span>
        </div>

        <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <p>
            A CLINBASE distingue rigorosamente{" "}
            <strong>princípio ativo</strong>,{" "}
            <strong>nome comercial confirmado</strong>,{" "}
            <strong>registro ANVISA</strong>,{" "}
            <strong>inclusão na RENAME/SUS</strong>,{" "}
            <strong>teto regulatório CMED</strong> e{" "}
            <strong>esquema posológico revisado</strong>. Nenhuma dose é
            inferida automaticamente a partir de concentração ou embalagem.
          </p>
        </div>
      </header>

      <PharmacologyCatalogClient initialData={initialData} />
    </div>
  );
}
