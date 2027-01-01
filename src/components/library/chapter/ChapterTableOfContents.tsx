import React from "react";
import { List } from "lucide-react";

export interface TocEntry {
  readonly id: string;
  readonly label: string;
}

export interface ChapterTableOfContentsProps {
  readonly entries: readonly TocEntry[];
  readonly variant: "mobile" | "desktop";
}

export function ChapterTableOfContents({
  entries,
  variant,
}: ChapterTableOfContentsProps) {
  if (entries.length === 0) {
    return null;
  }

  if (variant === "mobile") {
    return (
      <details className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-4 py-3 xl:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-[var(--color-brand-primary)]">
          <span className="inline-flex items-center gap-2">
            <List
              className="h-3.5 w-3.5 text-[var(--color-brand-accent)]"
              aria-hidden="true"
            />
            Índice do capítulo ({entries.length})
          </span>
          <span className="text-[11px] font-normal text-[var(--color-text-muted)]">
            Expandir / recolher
          </span>
        </summary>
        <nav
          aria-label="Índice do capítulo"
          className="mt-3 border-t border-[var(--color-border-subtle)] pt-3"
        >
          <ol className="space-y-1.5">
            {entries.map((entry, idx) => (
              <li key={entry.id}>
                <a
                  href={`#${entry.id}`}
                  className="flex items-baseline gap-2 py-0.5 text-xs text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
                >
                  <span className="tabular-clinical font-mono text-[10px] text-[var(--color-text-muted)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{entry.label}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </details>
    );
  }

  return (
    <aside
      aria-label="Índice do capítulo"
      className="hidden xl:sticky xl:top-20 xl:block xl:self-start"
    >
      <div className="space-y-3 border-l border-[var(--color-border-subtle)] pl-4">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Neste capítulo
        </p>
        <nav aria-label="Seções do capítulo">
          <ol className="space-y-1.5">
            {entries.map((entry, idx) => (
              <li key={entry.id}>
                <a
                  href={`#${entry.id}`}
                  className="flex items-baseline gap-2 py-0.5 text-xs leading-snug text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
                >
                  <span className="tabular-clinical font-mono text-[10px] text-[var(--color-text-muted)]">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span>{entry.label}</span>
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </aside>
  );
}
