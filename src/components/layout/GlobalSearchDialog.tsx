"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Search, X } from "lucide-react";
import {
  INITIAL_SPECIALTIES,
  MATURITY_LABELS,
  SEARCH_CATEGORIES,
} from "@/domain/navigation";

export interface GlobalSearchDialogProps {
  open: boolean;
  onClose: () => void;
}

function normalizeQuery(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function GlobalSearchDialog({ open, onClose }: GlobalSearchDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const [query, setQuery] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open && typeof dialog.showModal === "function") {
        dialog.showModal();
      }
      inputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const matchedSpecialties = useMemo(() => {
    const normalized = normalizeQuery(query);
    if (!normalized) {
      return INITIAL_SPECIALTIES.filter((item) => item.isPilot);
    }

    return INITIAL_SPECIALTIES.filter((item) => {
      const inName = normalizeQuery(item.name).includes(normalized);
      const inTopics = (item.plannedFocusTopics ?? []).some((topic) =>
        normalizeQuery(topic).includes(normalized),
      );
      return inName || inTopics;
    });
  }, [query]);

  function handleClose() {
    setQuery("");
    onClose();
  }

  function handleBackdropPointerDown(
    event: React.PointerEvent<HTMLDialogElement>,
  ) {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (event.target === dialog) {
      handleClose();
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDialogElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      handleClose();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={handleClose}
      onKeyDown={handleKeyDown}
      onPointerDown={handleBackdropPointerDown}
      {...({ closedby: "any" } as Record<string, string>)}
      className="clinbase-dialog fixed inset-0 m-auto w-[min(680px,calc(100vw-2rem))] overflow-visible"
    >
      <div className="overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] shadow-2xl">
        <div className="flex items-center gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
          <Search
            className="h-5 w-5 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <h1 id={titleId} className="sr-only">
            Busca médica global do CLINBASE
          </h1>
          <input
            ref={inputRef}
            type="text"
            role="searchbox"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Pesquisar especialidades, doenças, princípios ativos, nomes comerciais ou siglas..."
            aria-label="Campo de busca global do CLINBASE"
            className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none sm:text-base"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar busca global"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[min(70vh,520px)] space-y-5 overflow-y-auto p-4 sm:p-5">
          <section aria-label="Categorias da busca médica">
            <p className="mb-2.5 text-[11px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
              Categorias planejadas (Busca Híbrida · Etapa 1.7)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SEARCH_CATEGORIES.map((category) => (
                <span
                  key={category.id}
                  title={category.description}
                  className="inline-flex items-center rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)]"
                >
                  {category.label}
                </span>
              ))}
            </div>
          </section>

          <section aria-label="Especialidades cadastradas">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                {query.trim()
                  ? `Especialidades correspondentes (${matchedSpecialties.length})`
                  : "Especialidades-piloto cadastradas"}
              </p>
              <span className="text-[11px] text-[var(--color-text-muted)]">
                Sem conteúdo clínico publicado ainda
              </span>
            </div>

            {matchedSpecialties.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] p-4 text-sm text-[var(--color-text-secondary)]">
                Nenhuma especialidade correspondente para{" "}
                <strong className="text-[var(--color-text-primary)]">
                  &ldquo;{query}&rdquo;
                </strong>
                . O índice completo de doenças, siglas ambíguas, princípios
                ativos, nomes comerciais e prescrições será conectado na{" "}
                <strong>Etapa 1.7</strong>.
              </div>
            ) : (
              <ul className="space-y-1.5">
                {matchedSpecialties.map((specialty) => (
                  <li key={specialty.slug}>
                    <Link
                      href={`/biblioteca/${specialty.slug}`}
                      onClick={handleClose}
                      className="flex items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 transition-colors hover:border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-canvas)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-accent-foreground)]">
                          <BookOpen className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[var(--color-text-primary)]">
                            {specialty.name}
                          </p>
                          <p className="truncate text-xs text-[var(--color-text-secondary)]">
                            {MATURITY_LABELS[specialty.maturity].label}
                            {specialty.isPilot ? " · Piloto MVP" : ""}
                          </p>
                        </div>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)]">
            <strong className="font-medium text-[var(--color-text-primary)]">
              Transparência da Etapa 1.1:
            </strong>{" "}
            esta busca opera sobre a estrutura taxonômica da casca visual. A
            busca médica híbrida no PostgreSQL (priorização de match exato,
            siglas ambíguas, sinônimos e diferenciação entre princípio ativo e
            nome comercial) será ativada após o banco e a publicação de
            conteúdos validados.
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-4 py-2 text-[11px] text-[var(--color-text-muted)]">
          <span>Pressione Esc para fechar</span>
          <span className="tabular-clinical font-mono">Ctrl + K</span>
        </div>
      </div>
    </dialog>
  );
}
