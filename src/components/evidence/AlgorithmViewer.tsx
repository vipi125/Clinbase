"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  ExternalLink,
  Maximize2,
  Printer,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  ALGORITHM_ORIGIN_LABELS,
  CLINBASE_ADAPTATION_DISCLAIMER,
  type AlgorithmOriginType,
} from "@/services/evidence/constants";

export interface AlgorithmDisplayItem {
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly specialtyName?: string | null;
  readonly originType: AlgorithmOriginType;
  readonly sourceTitle: string;
  readonly sourceInstitution: string;
  readonly sourceUrl?: string | null;
  readonly sourceLocationNote: string | null;
  readonly versionLabel: string | null;
  readonly publishedDate: string | null;
  readonly lastVerifiedAt: string | null;
  readonly licenseNote: string | null;
  readonly allowDownloadPrint: boolean;
  readonly externalUrl: string | null;
  readonly diagramDefinition: string | null;
}

function sanitizeSafeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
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

function StructuredDiagramPreview({
  definition,
  zoomPercent,
}: {
  readonly definition: string;
  readonly zoomPercent: number;
}) {
  const lines = definition
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div
      style={{
        transform: `scale(${zoomPercent / 100})`,
        transformOrigin: "top left",
      }}
      className="min-w-full space-y-2 transition-transform"
    >
      {lines.map((line, index) => (
        <div
          key={`${index}-${line.slice(0, 24)}`}
          className="border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-canvas)] px-3.5 py-2 text-xs leading-relaxed text-[var(--color-text-primary)]"
        >
          <span className="tabular-clinical mr-2 font-mono text-[11px] text-[var(--color-text-muted)]">
            {String(index + 1).padStart(2, "0")}
          </span>
          <span>{line}</span>
        </div>
      ))}
    </div>
  );
}

export function AlgorithmViewer({
  algorithms,
}: {
  readonly algorithms: readonly AlgorithmDisplayItem[];
}) {
  const [activeAlgorithm, setActiveAlgorithm] =
    useState<AlgorithmDisplayItem | null>(null);
  const [zoomPercent, setZoomPercent] = useState(100);

  if (algorithms.length === 0) {
    return null;
  }

  function openModal(alg: AlgorithmDisplayItem) {
    setZoomPercent(100);
    setActiveAlgorithm(alg);
  }

  function handlePrint() {
    if (!activeAlgorithm?.allowDownloadPrint) return;
    if (typeof window !== "undefined" && typeof window.print === "function") {
      window.print();
    }
  }

  return (
    <div className="space-y-4">
      <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
        {algorithms.map((alg) => {
          const isAdaptation = alg.originType === "clinbase_editorial_adaptation";
          const safeExternal = sanitizeSafeUrl(alg.externalUrl ?? alg.sourceUrl);
          const verifiedLabel = formatDatePtBr(alg.lastVerifiedAt);

          return (
            <article key={alg.id} className="space-y-2.5 py-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="font-mono text-[11px] font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">
                    {ALGORITHM_ORIGIN_LABELS[alg.originType]}
                    {alg.specialtyName ? ` · ${alg.specialtyName}` : ""}
                  </p>
                  <h3 className="font-[family-name:var(--font-display)] text-base font-semibold text-[var(--color-brand-primary)]">
                    {alg.title}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {alg.originType !== "external_link" && (
                    <button
                      type="button"
                      onClick={() => openModal(alg)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                    >
                      <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Ampliar algoritmo
                    </button>
                  )}

                  {safeExternal && (
                    <a
                      href={safeExternal}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border-subtle)] px-3 text-xs font-medium text-[var(--color-brand-accent-foreground)] hover:bg-[var(--color-surface-subtle)]"
                    >
                      Abrir documento original
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              {isAdaptation && (
                <div
                  role="note"
                  className="flex items-start gap-2 border-l-2 border-amber-600 bg-amber-50/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:border-amber-400 dark:bg-amber-950/25 dark:text-amber-100"
                >
                  <AlertCircle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <p>{CLINBASE_ADAPTATION_DISCLAIMER}</p>
                </div>
              )}

              {alg.description && (
                <p className="max-w-3xl leading-relaxed text-[var(--color-text-secondary)]">
                  {alg.description}
                </p>
              )}

              <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                <div>
                  <dt className="inline font-medium text-[var(--color-text-secondary)]">
                    Fonte:{" "}
                  </dt>
                  <dd className="inline">
                    {alg.sourceTitle} ({alg.sourceInstitution})
                  </dd>
                </div>
                {alg.versionLabel && (
                  <div>
                    <dt className="inline font-medium text-[var(--color-text-secondary)]">
                      Versão:{" "}
                    </dt>
                    <dd className="inline">{alg.versionLabel}</dd>
                  </div>
                )}
                {alg.sourceLocationNote && (
                  <div>
                    <dt className="inline font-medium text-[var(--color-text-secondary)]">
                      Localização:{" "}
                    </dt>
                    <dd className="inline">{alg.sourceLocationNote}</dd>
                  </div>
                )}
                {verifiedLabel && (
                  <div className="tabular-clinical">
                    <dt className="inline font-medium text-[var(--color-text-secondary)]">
                      Última verificação documental:{" "}
                    </dt>
                    <dd className="inline">{verifiedLabel}</dd>
                  </div>
                )}
                {alg.licenseNote && (
                  <div>
                    <dt className="inline font-medium text-[var(--color-text-secondary)]">
                      Licença:{" "}
                    </dt>
                    <dd className="inline">{alg.licenseNote}</dd>
                  </div>
                )}
              </dl>
            </article>
          );
        })}
      </div>

      {/* Modal de visualizacao ampliada com zoom e controle de impressao */}
      {activeAlgorithm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="algorithm-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-5 py-3.5">
              <div>
                <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                  {ALGORITHM_ORIGIN_LABELS[activeAlgorithm.originType]}
                </p>
                <h2
                  id="algorithm-modal-title"
                  className="font-[family-name:var(--font-display)] text-base font-semibold text-[var(--color-brand-primary)]"
                >
                  {activeAlgorithm.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoomPercent((z) => Math.max(75, z - 25))}
                  aria-label="Reduzir zoom"
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-subtle)]"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomPercent(100)}
                  className="tabular-clinical inline-flex h-8 items-center rounded border border-[var(--color-border-subtle)] px-2 font-mono text-xs hover:bg-[var(--color-surface-subtle)]"
                >
                  {zoomPercent}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoomPercent((z) => Math.min(200, z + 25))}
                  aria-label="Ampliar zoom"
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-subtle)]"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                {activeAlgorithm.allowDownloadPrint && (
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="inline-flex h-8 items-center gap-1.5 rounded border border-[var(--color-border-strong)] px-2.5 text-xs font-medium hover:bg-[var(--color-surface-subtle)]"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Imprimir
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveAlgorithm(null)}
                  aria-label="Fechar visualizador de algoritmo"
                  className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--color-border-subtle)] hover:bg-[var(--color-surface-subtle)]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {activeAlgorithm.originType === "clinbase_editorial_adaptation" && (
              <div className="border-b border-[var(--color-border-subtle)] bg-amber-50/70 px-5 py-2 text-xs font-medium text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                {CLINBASE_ADAPTATION_DISCLAIMER}
              </div>
            )}

            <div className="min-h-[260px] flex-1 overflow-auto bg-[var(--color-surface-card)] p-5">
              {activeAlgorithm.diagramDefinition ? (
                <StructuredDiagramPreview
                  definition={activeAlgorithm.diagramDefinition}
                  zoomPercent={zoomPercent}
                />
              ) : (
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Este algoritmo é disponibilizado por consulta ao documento
                  original oficial.
                </p>
              )}
            </div>

            <div className="space-y-1 border-t border-[var(--color-border-subtle)] px-5 py-3 text-[11px] text-[var(--color-text-muted)]">
              <p>
                <strong className="text-[var(--color-text-secondary)]">
                  Fonte:
                </strong>{" "}
                {activeAlgorithm.sourceTitle} ·{" "}
                {activeAlgorithm.sourceInstitution}
                {activeAlgorithm.sourceLocationNote
                  ? ` · ${activeAlgorithm.sourceLocationNote}`
                  : ""}
              </p>
              {!activeAlgorithm.allowDownloadPrint && (
                <p>
                  Download e impressão desabilitados conforme restrição de
                  licença da fonte original.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
