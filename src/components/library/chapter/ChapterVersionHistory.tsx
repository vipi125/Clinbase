import React from "react";
import type { ChapterVersionHistoryItem } from "@/services/library";

export interface ChapterVersionHistoryProps {
  readonly currentVersion: number;
  readonly publishedAt: string;
  readonly lastReviewedAt: string | null;
  readonly history: readonly ChapterVersionHistoryItem[];
}

function formatDatePtBr(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function ChapterVersionHistory({
  currentVersion,
  publishedAt,
  lastReviewedAt,
  history,
}: ChapterVersionHistoryProps) {
  const publishedLabel = formatDatePtBr(publishedAt);
  const reviewedLabel = formatDatePtBr(lastReviewedAt);

  return (
    <section
      id="historico-versao"
      aria-labelledby="historico-versao-heading"
      className="scroll-mt-20 space-y-4 border-t border-[var(--color-border-subtle)] pt-7"
    >
      <div className="space-y-1">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Controle de versão
        </p>
        <h2
          id="historico-versao-heading"
          className="font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight text-[var(--color-brand-primary)]"
        >
          Versão publicada e histórico de revisões
        </h2>
      </div>

      <dl className="grid gap-4 text-xs sm:grid-cols-3">
        <div>
          <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
            Versão vigente
          </dt>
          <dd className="tabular-clinical mt-1 font-mono text-sm font-semibold text-[var(--color-text-primary)]">
            v{currentVersion}
          </dd>
        </div>

        {reviewedLabel && (
          <div>
            <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
              Última revisão clínica
            </dt>
            <dd className="tabular-clinical mt-1 text-sm text-[var(--color-text-primary)]">
              {reviewedLabel}
            </dd>
          </div>
        )}

        {publishedLabel && (
          <div>
            <dt className="font-mono text-[11px] text-[var(--color-text-muted)] uppercase">
              Publicação desta versão
            </dt>
            <dd className="tabular-clinical mt-1 text-sm text-[var(--color-text-primary)]">
              {publishedLabel}
            </dd>
          </div>
        )}
      </dl>

      {history.length > 0 && (
        <details className="border-t border-[var(--color-border-subtle)] pt-3">
          <summary className="cursor-pointer text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline">
            Ver histórico de versões publicadas ({history.length})
          </summary>
          <ol className="mt-3 divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {history.map((item) => (
              <li
                key={item.versionNumber}
                className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-xs"
              >
                <div className="space-y-0.5">
                  <span className="tabular-clinical font-mono font-semibold text-[var(--color-brand-primary)]">
                    v{item.versionNumber}
                  </span>
                  {item.isRestoration && (
                    <span className="ml-2 text-[11px] text-[var(--color-text-muted)]">
                      (restauração revisada)
                    </span>
                  )}
                  <p className="text-[var(--color-text-secondary)]">
                    {item.changeSummary}
                  </p>
                </div>
                <span className="tabular-clinical shrink-0 font-mono text-[11px] text-[var(--color-text-muted)]">
                  {formatDatePtBr(item.publishedAt) ?? ""}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
