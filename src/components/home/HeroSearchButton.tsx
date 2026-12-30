"use client";

import React from "react";
import { Search } from "lucide-react";

export function HeroSearchButton() {
  function openGlobalSearch() {
    window.dispatchEvent(new CustomEvent("clinbase:open-search"));
  }

  return (
    <button
      type="button"
      onClick={openGlobalSearch}
      className="flex h-12 w-full max-w-2xl items-center justify-between gap-3 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 text-left text-sm text-[var(--color-text-muted)] shadow-xs transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-text-secondary)]"
    >
      <span className="flex min-w-0 items-center gap-3">
        <Search
          className="h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
          aria-hidden="true"
        />
        <span className="truncate">
          Explorar especialidades cadastradas ou testar busca global...
        </span>
      </span>
      <kbd className="tabular-clinical hidden shrink-0 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--color-text-secondary)] sm:inline-block">
        Ctrl + K
      </kbd>
    </button>
  );
}
