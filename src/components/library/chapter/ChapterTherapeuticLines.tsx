import React from "react";
import {
  buildCleanCopyTextForTherapeuticLine,
  THERAPEUTIC_CARE_SETTING_LABELS,
  THERAPEUTIC_LINE_CATEGORY_LABELS,
  type ChapterTherapeuticLineItem,
} from "@/services/library";
import { ChapterMarkdownContent } from "./ChapterMarkdownContent";
import { CopyBlockButton } from "./CopyBlockButton";

export interface ChapterTherapeuticLinesProps {
  readonly lines: readonly ChapterTherapeuticLineItem[];
}

export function ChapterTherapeuticLines({
  lines,
}: ChapterTherapeuticLinesProps) {
  if (lines.length === 0) {
    return null;
  }

  return (
    <section
      id="linhas-terapeuticas"
      aria-labelledby="linhas-terapeuticas-heading"
      className="scroll-mt-20 space-y-5 border-t border-[var(--color-border-subtle)] pt-7"
    >
      <div className="space-y-1">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Conduta estruturada
        </p>
        <h2
          id="linhas-terapeuticas-heading"
          className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]"
        >
          Linhas terapêuticas
        </h2>
      </div>

      <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
        {lines.map((line) => {
          const categoryLabel = THERAPEUTIC_LINE_CATEGORY_LABELS[line.category];
          const settingLabel = line.careSetting
            ? THERAPEUTIC_CARE_SETTING_LABELS[line.careSetting]
            : null;
          const isPrimary = line.category === "first_line";

          return (
            <article key={line.id} className="space-y-3.5 py-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`font-mono font-semibold uppercase tracking-[0.08em] ${
                        isPrimary
                          ? "text-[var(--color-brand-accent)]"
                          : "text-[var(--color-text-muted)]"
                      }`}
                    >
                      {categoryLabel}
                    </span>
                    {settingLabel && (
                      <>
                        <span aria-hidden="true" className="opacity-40">
                          ·
                        </span>
                        <span className="text-[var(--color-text-muted)]">
                          {settingLabel}
                        </span>
                      </>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
                    {line.title}
                  </h3>
                  {line.clinicalCondition && (
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      <span className="font-medium text-[var(--color-text-primary)]">
                        Cenário clínico:
                      </span>{" "}
                      {line.clinicalCondition}
                    </p>
                  )}
                </div>

                <CopyBlockButton
                  textToCopy={buildCleanCopyTextForTherapeuticLine(line)}
                  label="Copiar conduta"
                  ariaLabel={`Copiar linha terapêutica ${line.title}`}
                />
              </div>

              <ChapterMarkdownContent markdown={line.recommendationMd} />

              {line.medications.length > 0 && (
                <div className="space-y-2 border-l-2 border-[var(--color-border-strong)] pl-3.5">
                  <p className="font-mono text-[11px] font-semibold tracking-[0.08em] text-[var(--color-text-muted)] uppercase">
                    Medicamentos registrados nesta linha
                  </p>
                  <ul className="space-y-1.5 text-sm">
                    {line.medications.map((med, idx) => (
                      <li
                        key={`${line.id}-med-${idx}`}
                        className="text-[var(--color-text-secondary)]"
                      >
                        <span className="font-medium text-[var(--color-text-primary)]">
                          {med.medicationName}
                        </span>
                        {med.doseNote && (
                          <span className="tabular-clinical ml-2 font-mono text-xs text-[var(--color-brand-primary)]">
                            {med.doseNote}
                          </span>
                        )}
                        {med.notes && (
                          <span className="block text-xs text-[var(--color-text-muted)]">
                            {med.notes}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {line.contraindicationsNote && (
                <div className="border-l-2 border-[var(--color-brand-primary)] bg-[var(--color-surface-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    Contraindicações e restrições:
                  </span>{" "}
                  {line.contraindicationsNote}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
