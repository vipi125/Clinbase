import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { PrescriptionBuilderClient } from "@/components/prescriptions/PrescriptionBuilderClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Prescrição Médica Estruturada · CLINBASE",
  description:
    "Estruturador clínico de prescrições integrado ao catálogo farmacológico brasileiro oficial (ANVISA/CMED/RENAME), com execução local sem persistência de dados de pacientes.",
};

export default async function PrescricoesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawSlug = sp.medicamento;
  const initialIngredientSlug =
    typeof rawSlug === "string" && rawSlug.trim().length > 0
      ? rawSlug.trim().toLowerCase()
      : null;

  return (
    <div className="space-y-8 pb-10">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[var(--color-brand-accent)] uppercase">
            Módulo 03 · Prescrição Médica Estruturada
          </p>
          <Link
            href="/medicamentos"
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent)] hover:underline"
          >
            Consultar catálogo farmacológico
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
          Prescrição Médica Estruturada
        </h1>

        <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Monte, revise, copie e imprima prescrições estruturadas a partir de
          apresentações oficiais confirmadas pela ANVISA, com alertas de
          dispensação, status SUS/RENAME e execução 100% local no navegador.
        </p>
      </header>

      <PrescriptionBuilderClient initialIngredientSlug={initialIngredientSlug} />
    </div>
  );
}
