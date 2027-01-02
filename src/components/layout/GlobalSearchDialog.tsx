"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, Info, Search, X } from "lucide-react";
import {
  INITIAL_SPECIALTIES,
  MATURITY_LABELS,
  type DynamicSpecialtyNavItem,
} from "@/domain/navigation";
import {
  resolveAmbiguousAcronym,
  type AmbiguousAcronymEntry,
} from "@/services/library/ambiguous-acronyms";

export interface GlobalSearchDialogProps {
  open: boolean;
  onClose: () => void;
  specialties?: readonly DynamicSpecialtyNavItem[];
}

export interface PublishedChapterSearchHit {
  readonly diseaseId: string;
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly icd10Codes: readonly string[];
}

export interface PharmacologySearchHit {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly sampleCommercialNames: readonly string[];
  readonly presentationsCount: number;
  readonly renameComponents: readonly string[];
}

type SearchScopeFilter =
  | "all"
  | "diseases"
  | "medications"
  | "protocols"
  | "prescriptions"
  | "documents";

interface SearchScopeTab {
  readonly id: SearchScopeFilter;
  readonly label: string;
  readonly description: string;
  readonly coverage: "live" | "partial" | "pending";
}

const SEARCH_SCOPE_TABS: readonly SearchScopeTab[] = [
  {
    id: "all",
    label: "Todos",
    description: "Busca unificada em todas as categorias disponíveis",
    coverage: "live",
  },
  {
    id: "diseases",
    label: "Doenças",
    description: "Capítulos clínicos publicados e especialidades cadastradas",
    coverage: "live",
  },
  {
    id: "medications",
    label: "Medicamentos",
    description: "Princípios ativos, nomes comerciais, ANVISA, CMED e RENAME",
    coverage: "live",
  },
  {
    id: "protocols",
    label: "Protocolos",
    description: "Diretrizes e linhas terapêuticas (cobertura editorial em expansão)",
    coverage: "partial",
  },
  {
    id: "prescriptions",
    label: "Prescrições",
    description: "Construtor estruturado e modelos por contexto assistencial",
    coverage: "partial",
  },
  {
    id: "documents",
    label: "Documentos",
    description: "Orientações oficiais para documentos médicos (em preparação)",
    coverage: "pending",
  },
];

interface NavigableSearchItem {
  readonly key: string;
  readonly href: string;
}

function normalizeQuery(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function deduplicateById<T>(
  items: readonly T[],
  getId: (item: T) => string,
): readonly T[] {
  const seen = new Set<string>();
  const unique: T[] = [];
  for (const item of items) {
    const id = getId(item);
    if (!seen.has(id)) {
      seen.add(id);
      unique.push(item);
    }
  }
  return unique;
}

const FALLBACK_SPECIALTIES: readonly DynamicSpecialtyNavItem[] =
  INITIAL_SPECIALTIES.map((s) => ({
    slug: s.slug,
    name: s.name,
    publishedChapterCount: 0,
    maturity: s.maturity,
    isPilot: s.isPilot,
    plannedFocusTopics: s.plannedFocusTopics,
  }));

export function GlobalSearchDialog({
  open,
  onClose,
  specialties,
}: GlobalSearchDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestSeqRef = useRef(0);
  const titleId = useId();
  const listboxId = useId();

  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScopeFilter>("all");
  const [publishedChapters, setPublishedChapters] = useState<
    readonly PublishedChapterSearchHit[]
  >([]);
  const [matchedMedications, setMatchedMedications] = useState<
    readonly PharmacologySearchHit[]
  >([]);
  const [serverAmbiguousAcronym, setServerAmbiguousAcronym] =
    useState<AmbiguousAcronymEntry | null>(null);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const effectiveSpecialties =
    specialties && specialties.length > 0 ? specialties : FALLBACK_SPECIALTIES;

  const localAmbiguousAcronym = useMemo(
    () => resolveAmbiguousAcronym(query),
    [query],
  );
  const ambiguousAcronym = serverAmbiguousAcronym ?? localAmbiguousAcronym;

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

    const currentSeq = ++requestSeqRef.current;
    const controller = new AbortController();
    const trimmed = query.trim();

    const timer = setTimeout(async () => {
      setLoadingRemote(true);
      setRemoteError(null);

      try {
        const shouldQueryLibrary =
          scope === "all" || scope === "diseases" || scope === "protocols";
        const shouldQueryPharma =
          (scope === "all" || scope === "medications") && trimmed.length >= 2;

        const [libRes, pharmaRes] = await Promise.all([
          shouldQueryLibrary
            ? fetch(
                `/api/library/search?q=${encodeURIComponent(trimmed)}&limit=6`,
                { signal: controller.signal },
              )
            : Promise.resolve(null),
          shouldQueryPharma
            ? fetch(
                `/api/pharmacology/search?q=${encodeURIComponent(trimmed)}&limit=6`,
                { signal: controller.signal },
              )
            : Promise.resolve(null),
        ]);

        // Descarta respostas obsoletas (race condition ao digitar rapido)
        if (currentSeq !== requestSeqRef.current) {
          return;
        }

        let anyServiceUnavailable = false;

        if (libRes) {
          if (libRes.ok) {
            const data = (await libRes.json()) as {
              chapters?: PublishedChapterSearchHit[];
              ambiguousAcronym?: AmbiguousAcronymEntry | null;
            };
            const list = Array.isArray(data.chapters) ? data.chapters : [];
            setPublishedChapters(deduplicateById(list, (item) => item.diseaseId));
            setServerAmbiguousAcronym(data.ambiguousAcronym ?? null);
          } else {
            setPublishedChapters([]);
            setServerAmbiguousAcronym(null);
            anyServiceUnavailable = true;
          }
        } else {
          setPublishedChapters([]);
          setServerAmbiguousAcronym(null);
        }

        if (pharmaRes) {
          if (pharmaRes.ok) {
            const pData = (await pharmaRes.json()) as {
              items?: PharmacologySearchHit[];
            };
            const list = Array.isArray(pData.items) ? pData.items : [];
            setMatchedMedications(deduplicateById(list, (item) => item.id));
          } else {
            setMatchedMedications([]);
            anyServiceUnavailable = true;
          }
        } else {
          setMatchedMedications([]);
        }

        if (anyServiceUnavailable) {
          setRemoteError(
            "Parte da consulta ao acervo está temporariamente indisponível. O índice de especialidades permanece acessível.",
          );
        }
      } catch (err) {
        if (currentSeq !== requestSeqRef.current) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setPublishedChapters([]);
        setMatchedMedications([]);
        setRemoteError(
          "Não foi possível consultar o banco clínico agora. Verifique a conexão e tente novamente.",
        );
      } finally {
        if (currentSeq === requestSeqRef.current) {
          setLoadingRemote(false);
        }
      }
    }, 160);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, scope]);

  const matchedSpecialties = useMemo(() => {
    if (scope !== "all" && scope !== "diseases") {
      return [];
    }
    const normalized = normalizeQuery(query);
    if (!normalized) {
      const publishedFirst = effectiveSpecialties.filter(
        (item) => item.publishedChapterCount > 0,
      );
      if (publishedFirst.length > 0) {
        return publishedFirst.slice(0, 6);
      }
      return effectiveSpecialties.slice(0, 6);
    }

    return effectiveSpecialties.filter((item) => {
      const inName = normalizeQuery(item.name).includes(normalized);
      const inSlug = normalizeQuery(item.slug).includes(normalized);
      const inTopics = (item.plannedFocusTopics ?? []).some((topic) =>
        normalizeQuery(topic).includes(normalized),
      );
      return inName || inSlug || inTopics;
    });
  }, [effectiveSpecialties, query, scope]);

  const showChapters =
    (scope === "all" || scope === "diseases" || scope === "protocols") &&
    publishedChapters.length > 0;
  const showMedications =
    (scope === "all" || scope === "medications") &&
    matchedMedications.length > 0;
  const showSpecialties =
    (scope === "all" || scope === "diseases") && matchedSpecialties.length > 0;

  const navigableItems = useMemo<readonly NavigableSearchItem[]>(() => {
    const items: NavigableSearchItem[] = [];
    if (showChapters) {
      for (const ch of publishedChapters) {
        items.push({
          key: `chapter:${ch.diseaseId}`,
          href: `/biblioteca/${ch.specialtySlug}/${ch.slug}`,
        });
      }
    }
    if (showMedications) {
      for (const med of matchedMedications) {
        items.push({
          key: `med:${med.id}`,
          href: `/medicamentos/${med.slug}`,
        });
      }
    }
    if (showSpecialties) {
      for (const spec of matchedSpecialties) {
        items.push({
          key: `spec:${spec.slug}`,
          href: `/biblioteca/${spec.slug}`,
        });
      }
    }
    return items;
  }, [
    showChapters,
    showMedications,
    showSpecialties,
    publishedChapters,
    matchedMedications,
    matchedSpecialties,
  ]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [query, scope, publishedChapters, matchedMedications, matchedSpecialties]);

  function handleClose() {
    requestSeqRef.current += 1;
    setQuery("");
    setScope("all");
    setRemoteError(null);
    setActiveIndex(-1);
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
      return;
    }

    if (navigableItems.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev < navigableItems.length - 1 ? prev + 1 : 0,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        prev > 0 ? prev - 1 : navigableItems.length - 1,
      );
    } else if (event.key === "Enter" && activeIndex >= 0) {
      const selected = navigableItems[activeIndex];
      if (selected) {
        event.preventDefault();
        handleClose();
        router.push(selected.href);
      }
    }
  }

  const activeKey =
    activeIndex >= 0 && activeIndex < navigableItems.length
      ? navigableItems[activeIndex]?.key
      : undefined;

  const hasAnyResult = showChapters || showMedications || showSpecialties;
  const trimmedQuery = query.trim();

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
            aria-controls={listboxId}
            aria-activedescendant={activeKey ? `search-opt-${activeKey}` : undefined}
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

        {/* Categorias de escopo da busca (arquitetura extensível) */}
        <div
          role="tablist"
          aria-label="Categorias da busca médica"
          className="flex flex-wrap items-center gap-1.5 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-4 py-2 text-[11px]"
        >
          {SEARCH_SCOPE_TABS.map((tab) => {
            const isSelected = scope === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                title={tab.description}
                onClick={() => setScope(tab.id)}
                className={`rounded-md px-2 py-1 font-medium transition-colors ${
                  isSelected
                    ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                    : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Área de resultados */}
        <div
          id={listboxId}
          className="max-h-[min(64vh,460px)] overflow-y-auto px-2 py-3"
        >
          {/* Aviso explícito de sigla ambígua — nunca trata sigla ambígua como inequívoca */}
          {ambiguousAcronym && (
            <div
              role="region"
              aria-label={`Desambiguação da sigla ${ambiguousAcronym.acronym}`}
              className="mx-2 mb-3 rounded-lg border-l-2 border-amber-600 bg-amber-50/70 px-3 py-2.5 text-xs dark:border-amber-400 dark:bg-amber-950/30"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="font-semibold text-[var(--color-text-primary)]">
                    Sigla ambígua: &ldquo;{ambiguousAcronym.acronym}&rdquo;
                  </p>
                  <p className="text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    {ambiguousAcronym.note}
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {ambiguousAcronym.interpretations.map((interp) => (
                      <button
                        key={`${ambiguousAcronym.normalizedKey}-${interp.fullName}`}
                        type="button"
                        onClick={() => setQuery(interp.suggestedQuery)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-2 py-1 text-left text-[11px] text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]"
                      >
                        <span className="font-medium">{interp.fullName}</span>
                        <span className="text-[var(--color-text-muted)]">
                          ({interp.specialtyName})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Estado de erro / indisponibilidade parcial */}
          {remoteError && (
            <div
              role="status"
              className="mx-2 mb-3 flex items-start gap-2 rounded-lg border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 py-2 text-xs text-[var(--color-text-secondary)]"
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <p>{remoteError}</p>
            </div>
          )}

          {/* Estado de carregamento explícito */}
          {loadingRemote && (
            <div
              role="status"
              aria-live="polite"
              className="mx-2.5 mb-2 text-[11px] text-[var(--color-text-muted)]"
            >
              Consultando acervo publicado e catálogo farmacológico...
            </div>
          )}

          {/* Categoria 1: Doenças / Capítulos clínicos publicados */}
          {showChapters && (
            <div className="mb-3 border-b border-[var(--color-border-subtle)] pb-2.5">
              <div className="mb-1.5 flex items-center justify-between px-2.5">
                <p className="text-[11px] font-semibold tracking-wider text-[var(--color-brand-accent)] uppercase">
                  Capítulos clínicos publicados ({publishedChapters.length})
                </p>
                <span className="text-[11px] text-[var(--color-text-muted)]">
                  Snapshot revisado
                </span>
              </div>
              <ul className="divide-y divide-[var(--color-border-subtle)]/60">
                {publishedChapters.map((chapter) => {
                  const optKey = `chapter:${chapter.diseaseId}`;
                  const isHighlighted = activeKey === optKey;
                  return (
                    <li key={chapter.diseaseId} id={`search-opt-${optKey}`}>
                      <Link
                        href={`/biblioteca/${chapter.specialtySlug}/${chapter.slug}`}
                        onClick={handleClose}
                        className={`group flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors ${
                          isHighlighted
                            ? "bg-[var(--color-brand-accent-soft)]"
                            : "hover:bg-[var(--color-surface-canvas)]"
                        }`}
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
                  );
                })}
              </ul>
            </div>
          )}

          {/* Categoria 2: Farmacologia Brasileira (renderizada exatamente uma vez — corrige F-19) */}
          {showMedications && (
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
                {matchedMedications.map((med) => {
                  const optKey = `med:${med.id}`;
                  const isHighlighted = activeKey === optKey;
                  return (
                    <li key={med.id} id={`search-opt-${optKey}`}>
                      <Link
                        href={`/medicamentos/${med.slug}`}
                        onClick={handleClose}
                        className={`group flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors ${
                          isHighlighted
                            ? "bg-[var(--color-brand-accent-soft)]"
                            : "hover:bg-[var(--color-surface-canvas)]"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--color-brand-primary)] group-hover:text-[var(--color-brand-accent)]">
                            {med.displayName}
                          </p>
                          <p className="tabular-clinical truncate text-xs text-[var(--color-text-muted)]">
                            {med.sampleCommercialNames.length > 0
                              ? `${med.sampleCommercialNames.slice(0, 3).join(", ")} · `
                              : ""}
                            {med.presentationsCount} apres.
                            {med.renameComponents.length > 0
                              ? " · RENAME 2024"
                              : ""}
                          </p>
                        </div>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Categorias em expansão / cobertura transparente (sem resultados fictícios) */}
          {scope === "protocols" && !showChapters && !loadingRemote && (
            <div className="mx-2.5 my-2 rounded-lg border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <p className="font-semibold text-[var(--color-text-primary)]">
                Protocolos e diretrizes
              </p>
              <p className="mt-1">
                Linhas terapêuticas e diretrizes rastreadas são exibidas dentro
                dos capítulos clínicos publicados e no catálogo de{" "}
                <Link
                  href="/evidencias"
                  onClick={handleClose}
                  className="font-medium text-[var(--color-brand-accent)] underline-offset-2 hover:underline"
                >
                  Fontes e Evidências
                </Link>
                . Protocolos independentes adicionais estão em curadoria.
              </p>
            </div>
          )}

          {scope === "prescriptions" && (
            <div className="mx-2.5 my-2 rounded-lg border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <p className="font-semibold text-[var(--color-text-primary)]">
                Prescrições e modelos estruturados
              </p>
              <p className="mt-1">
                Modelos pré-prontos de prescrição ainda aguardam revisão clínica
                humana antes da publicação. Você pode estruturar prescrições
                zero-PHI no{" "}
                <Link
                  href="/prescricoes"
                  onClick={handleClose}
                  className="font-medium text-[var(--color-brand-accent)] underline-offset-2 hover:underline"
                >
                  Construtor de Prescrições
                </Link>
                .
              </p>
            </div>
          )}

          {scope === "documents" && (
            <div className="mx-2.5 my-2 rounded-lg border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <p className="font-semibold text-[var(--color-text-primary)]">
                Documentos médicos — Em preparação
              </p>
              <p className="mt-1">
                As orientações oficiais versionadas para receituários, atestados,
                LME/CEAF e Declaração de Óbito ainda estão em preparação
                editorial.{" "}
                <Link
                  href="/documentos"
                  onClick={handleClose}
                  className="font-medium text-[var(--color-brand-accent)] underline-offset-2 hover:underline"
                >
                  Ver escopo previsto
                </Link>
                .
              </p>
            </div>
          )}

          {/* Especialidades ativas cadastradas */}
          {(scope === "all" || scope === "diseases") && (
            <>
              <div className="mb-1.5 flex items-center justify-between px-2.5">
                <p className="text-[11px] font-medium tracking-wider text-[var(--color-text-muted)] uppercase">
                  {trimmedQuery
                    ? `Especialidades correspondentes (${matchedSpecialties.length})`
                    : "Especialidades da Biblioteca"}
                </p>
                <span className="tabular-clinical text-[11px] text-[var(--color-text-muted)]">
                  {effectiveSpecialties.length} especialidades ativas
                </span>
              </div>

              {showSpecialties && (
                <ul className="divide-y divide-[var(--color-border-subtle)]/60">
                  {matchedSpecialties.map((specialty) => {
                    const optKey = `spec:${specialty.slug}`;
                    const isHighlighted = activeKey === optKey;
                    const hasPublished = specialty.publishedChapterCount > 0;
                    return (
                      <li key={specialty.slug} id={`search-opt-${optKey}`}>
                        <Link
                          href={`/biblioteca/${specialty.slug}`}
                          onClick={handleClose}
                          className={`group flex items-center justify-between gap-3 rounded-lg px-2.5 py-2.5 transition-colors ${
                            isHighlighted
                              ? "bg-[var(--color-brand-accent-soft)]"
                              : "hover:bg-[var(--color-surface-canvas)]"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[var(--color-text-primary)] group-hover:text-[var(--color-brand-accent)]">
                              {specialty.name}
                            </p>
                            <p className="tabular-clinical truncate text-xs text-[var(--color-text-muted)]">
                              {hasPublished
                                ? `${specialty.publishedChapterCount} ${
                                    specialty.publishedChapterCount === 1
                                      ? "capítulo publicado"
                                      : "capítulos publicados"
                                  }`
                                : MATURITY_LABELS[specialty.maturity].label}
                            </p>
                          </div>
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-brand-accent)]"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}

          {/* Estado vazio claro e honesto */}
          {!hasAnyResult &&
            !loadingRemote &&
            scope !== "prescriptions" &&
            scope !== "documents" &&
            !(scope === "protocols" && !trimmedQuery) && (
              <div className="mx-2.5 my-3 rounded-lg border border-dashed border-[var(--color-border-subtle)] px-4 py-5 text-center text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {trimmedQuery ? (
                  <>
                    Nenhum resultado publicado encontrado para{" "}
                    <strong className="font-medium text-[var(--color-text-primary)]">
                      &ldquo;{trimmedQuery}&rdquo;
                    </strong>
                    . Capítulos em rascunho ou revisão clínica não aparecem na
                    busca pública até aprovação formal.
                  </>
                ) : (
                  <>
                    Digite pelo menos 2 caracteres para pesquisar doenças
                    publicadas, princípios ativos ou nomes comerciais.
                  </>
                )}
              </div>
            )}
        </div>

        {/* Rodapé discreto de atalhos */}
        <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-4 py-2 text-[11px] text-[var(--color-text-muted)]">
          <span>↑↓ navegar · Enter abrir · Esc fechar</span>
          <span className="tabular-clinical font-mono">Ctrl + K</span>
        </div>
      </div>
    </dialog>
  );
}
