"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search, X } from "lucide-react";
import {
  INITIAL_SPECIALTIES,
  MATURITY_LABELS,
  SEARCH_CATEGORIES,
} from "@/domain/navigation";

export interface GlobalSearchDialogProps {
  open: boolean;
  onClose: () => void;
}

interface PublishedChapterSearchHit {
  readonly diseaseId: string;
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly icd10Codes: readonly string[];
}

interface PharmacologySearchHit {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly sampleCommercialNames: readonly string[];
  readonly presentationsCount: number;
  readonly renameComponents: readonly string[];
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
  const [publishedChapters, setPublishedChapters] = useState<
    readonly PublishedChapterSearchHit[]
  >([]);
  const [matchedMedications, setMatchedMedications] = useState<
    readonly PharmacologySearchHit[]
  >([]);
  const [loadingChapters, setLoadingChapters] = useState(false);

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

  useEffect(() => {
    if (!open || typeof fetch !== "function") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingChapters(true);
      try {
        const trimmed = query.trim();
        const [libRes, pharmaRes] = await Promise.all([
          fetch(`/api/library/search?q=${encodeURIComponent(trimmed)}&limit=5`, {
            signal: controller.signal,
          }),
          trimmed.length >= 2
            ? fetch(
                `/api/pharmacology/search?q=${encodeURIComponent(trimmed)}&limit=5`,
                { signal: controller.signal },
              )
            : Promise.resolve(null),
        ]);

        if (libRes.ok) {
          const data = (await libRes.json()) as {
            chapters?: PublishedChapterSearchHit[];
          };
          setPublishedChapters(Array.isArray(data.chapters) ? data.chapters : []);
        } else {
          setPublishedChapters([]);
        }

        if (pharmaRes && pharmaRes.ok) {
          const pData = (await pharmaRes.json()) as {
            items?: PharmacologySearchHit[];
          };
          setMatchedMedications(Array.isArray(pData.items) ? pData.items : []);
        } else if (trimmed.length < 2) {
          setMatchedMedications([]);
        }
      } catch {
        // Degradacao silenciosa em testes ou offline: mantem filtro local de especialidades
      } finally {
        setLoadingChapters(false);
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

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
      className="clinbase-dialog fixed inset-0 m-auto w-[min(640px,calc(100vw-2rem))] overflow-visible"
    >
      <div className="overflow-hidden rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] shadow-2xl">
        {/* Campo de busca */}
        <div className="flex items-center gap-3 border-b border-[var(--color-border-subtle)] px-4 py-3">
          <Search
            className="h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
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
            placeholder="Pesquisar doenças, medicamentos, princípios ativos, nomes comerciais ou siglas..."
            aria-label="Campo de busca global do CLINBASE"
            className="w-full bg-transparent text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Fechar busca global"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Categorias de escopo da busca */}
        <div
          aria-label="Categorias da busca médica"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-4 py-2 text-[11px] text-[var(--color-text-muted)]"
        >
          <span className="font-medium text-[var(--color-text-secondary)]">
            Escopo:
          </span>
          {SEARCH_CATEGORIES.map((category, index) => (
            <React.Fragment key={category.id}>
              <span title={category.description}>{category.label}</span>
              {index < SEARCH_CATEGORIES.length - 1 && (
                <span aria-hidden="true" className="opacity-40">
                  ·
                </span>
              )}
            </React.Fragment>
          ))}
        </div>

        {/* Resultados */}
        <div className="max-h-[min(64vh,440px)] overflow-y-auto px-2 py-3">
          {publishedChapters.length > 0 && (
            <div className="mb-3 border-b border-[var(--color-border-subtle)] pb-2.5">
              {matchedMedications.length > 0 && (
            <div className="mb-3 border-b border-[var(--color-border-subtle)] pb-2.5">
              <div className="mb-1.5 flex items-center justify-between px-2.5">
                <p className="text-[11px] font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
                  Farmacologia Brasileira — Princípios ativos ({matchedMedications.length})
                </p>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  ANVISA / CMED / RENAME
                </span>
              </div>
              <ul className="divide-y divide-[var(--color-border-subtle)]/60">
                {matchedMedications.map((med) => (
                  <li key={med.id}>
                    <Link
                      href={`/medicamentos/${med.slug}`}
                      onClick={handleClose}
                      className="group flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-[var(--color-surface-canvas)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-brand-primary)] group-hover:text-[var(--color-brand-accent)]">
                          {med.displayName}
                        </p>
                        <p className="truncate text-xs text-[var(--color-text-muted)]">
                          {med.sampleCommercialNames.slice(0, 3).join(", ")} ·{" "}
                          {med.presentationsCount} apres.
                          {med.renameComponents.length > 0 ? " · RENAME 2024" : ""}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mb-1.5 flex items-center justify-between px-2.5">
                <p className="text-[11px] font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
                  Capítulos clínicos publicados ({publishedChapters.length})
                </p>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  Snapshot revisado
                </span>
              </div>
              <ul className="divide-y divide-[var(--color-border-subtle)]/60">
                {publishedChapters.map((chapter) => (
                  <li key={chapter.diseaseId}>
                    <Link
                      href={`/biblioteca/${chapter.specialtySlug}/${chapter.slug}`}
                      onClick={handleClose}
                      className="group flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-[var(--color-surface-canvas)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-brand-primary)] group-hover:text-[var(--color-brand-accent)]">
                          {chapter.name}
                        </p>
                        <p className="truncate text-xs text-[var(--color-text-muted)]">
                          {chapter.specialtyName}
                          {chapter.icd10Codes.length > 0
                            ? ` · CID-10: ${chapter.icd10Codes.slice(0, 3).join(", ")}`
                            : ""}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {matchedMedications.length > 0 && (
            <div className="mb-3 border-b border-[var(--color-border-subtle)] pb-2.5">
              <div className="mb-1.5 flex items-center justify-between px-2.5">
                <p className="text-[11px] font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
                  Farmacologia Brasileira — Princípios ativos ({matchedMedications.length})
                </p>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  ANVISA / CMED / RENAME
                </span>
              </div>
              <ul className="divide-y divide-[var(--color-border-subtle)]/60">
                {matchedMedications.map((med) => (
                  <li key={med.id}>
                    <Link
                      href={`/medicamentos/${med.slug}`}
                      onClick={handleClose}
                      className="group flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-[var(--color-surface-canvas)]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-brand-primary)] group-hover:text-[var(--color-brand-accent)]">
                          {med.displayName}
                        </p>
                        <p className="truncate text-xs text-[var(--color-text-muted)]">
                          {med.sampleCommercialNames.slice(0, 3).join(", ")} ·{" "}
                          {med.presentationsCount} apres.
                          {med.renameComponents.length > 0 ? " · RENAME 2024" : ""}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <p className="text-[11px] font-medium tracking-wider text-[var(--color-text-muted)] uppercase">
              {query.trim()
                ? `Especialidades correspondentes (${matchedSpecialties.length})`
                : "Especialidades em destaque"}
            </p>
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {loadingChapters
                ? "Consultando capítulos publicados..."
                : "29 especialidades cadastradas"}
            </span>
          </div>

          {matchedSpecialties.length === 0 &&
          publishedChapters.length === 0 &&
          matchedMedications.length === 0 ? (
            <div className="mx-2.5 my-3 rounded-lg border border-dashed border-[var(--color-border-subtle)] px-4 py-5 text-center text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Nenhum capítulo publicado ou especialidade encontrado para{" "}
              <strong className="font-medium text-[var(--color-text-primary)]">
                &ldquo;{query}&rdquo;
              </strong>
              . Capítulos em elaboração ou revisão clínica não aparecem na busca
              pública até aprovação formal.
            </div>
          ) : matchedSpecialties.length > 0 ? (
            <ul className="divide-y divide-[var(--color-border-subtle)]/60">
              {matchedSpecialties.map((specialty) => (
                <li key={specialty.slug}>
                  <Link
                    href={`/biblioteca/${specialty.slug}`}
                    onClick={handleClose}
                    className="group flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors hover:bg-[var(--color-surface-canvas)]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent)]">
                        {specialty.name}
                      </p>
                      <p className="truncate text-xs text-[var(--color-text-muted)]">
                        {MATURITY_LABELS[specialty.maturity].label}
                        {specialty.plannedFocusTopics &&
                        specialty.plannedFocusTopics.length > 0
                          ? ` · ${specialty.plannedFocusTopics.slice(0, 3).join(", ")}`
                          : ""}
                      </p>
                    </div>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {/* Rodapé discreto de atalhos */}
        <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-4 py-2 text-[11px] text-[var(--color-text-muted)]">
          <span>Esc para fechar</span>
          <span className="tabular-clinical font-mono">Ctrl + K</span>
        </div>
      </div>
    </dialog>
  );
}
