import React from "react";
import { ShieldCheck } from "lucide-react";

export function ClinicalDisclaimer() {
  return (
    <footer
      aria-label="Aviso legal clínico"
      className="mt-auto border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-4 py-4 sm:px-6 lg:px-8"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-2 text-xs leading-relaxed text-[var(--color-text-secondary)] sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <p>
            <strong className="font-semibold text-[var(--color-text-primary)]">
              Aviso legal clínico:
            </strong>{" "}
            O <strong>CLINBASE</strong> é uma plataforma de consulta e apoio
            informacional destinada a estudantes e profissionais de Medicina.
            Não substitui o julgamento clínico do médico assistente, não realiza
            diagnóstico automatizado e não armazena dados de pacientes.
          </p>
        </div>
        <p className="shrink-0 text-[11px] text-[var(--color-text-muted)] sm:text-right">
          CLINBASE · Etapa 1.1 (Casca Visual)
        </p>
      </div>
    </footer>
  );
}
