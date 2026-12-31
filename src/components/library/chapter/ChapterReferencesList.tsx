import React from "react";
import { AlertCircle } from "lucide-react";
import type { ChapterReferenceItem } from "@/services/library/snapshot";
import { EvidenceReferencePanel } from "@/components/evidence/EvidenceReferencePanel";

export interface ChapterReferencesListProps {
  readonly references: readonly ChapterReferenceItem[];
  readonly loadFailed: boolean;
}

export function ChapterReferencesList({
  references,
  loadFailed,
}: ChapterReferencesListProps) {
  return (
    <section
      id="referencias"
      aria-labelledby="referencias-heading"
      className="scroll-mt-20 space-y-4 border-t border-[var(--color-border-subtle)] pt-7"
    >
      <div className="space-y-1">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Rastreabilidade científica
        </p>
        <h2
          id="referencias-heading"
          className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]"
        >
          Referências da versão publicada
        </h2>
      </div>

      {loadFailed ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-3 text-xs text-[var(--color-text-secondary)]"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-secondary)]"
            aria-hidden="true"
          />
          <p>
            Não foi possível carregar os detalhes das referências vinculadas
            neste momento. Recarregue a página em instantes.
          </p>
        </div>
      ) : references.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Nenhuma referência bibliográfica detalhada registrada nesta versão
          publicada.
        </p>
      ) : (
        <ol className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {references.map((ref, idx) => (
            <li key={ref.id} className="py-3.5">
              <EvidenceReferencePanel indexNumber={idx + 1} reference={ref} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
