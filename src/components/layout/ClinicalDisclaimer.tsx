import React from "react";
import { ShieldCheck } from "lucide-react";

export function ClinicalDisclaimer() {
  return (
    <footer
      aria-label="Aviso legal clínico"
      className="mt-auto border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-4 py-4 sm:px-6 lg:px-10"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-2 text-xs leading-relaxed text-[var(--color-text-secondary)] sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
          <p className="max-w-3xl">
            <strong className="font-medium text-[var(--color-text-primary)]">
              Aviso legal clínico:
            </strong>{" "}
            O <strong className="font-medium">CLINBASE</strong> é uma plataforma
            de consulta e apoio informacional destinada a estudantes e
            profissionais de Medicina. Não substitui o julgamento clínico do
            médico assistente, não realiza diagnóstico automatizado e não
            armazena dados de pacientes.
          </p>
        </div>
        <p className="shrink-0 font-[family-name:var(--font-display)] text-[11px] tracking-[0.06em] text-[var(--color-text-muted)] uppercase sm:text-right">
          CLINBASE
        </p>
      </div>
    </footer>
  );
}
