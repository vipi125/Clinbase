"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileCheck2,
  MapPin,
} from "lucide-react";
import {
  EVIDENCE_CATEGORY_LABELS,
  LOCATION_PRECISION_LABELS,
  SOURCE_VERIFICATION_STATUS_LABELS,
  type EvidenceCategory,
  type LocationPrecision,
  type SourceVerificationStatus,
} from "@/services/evidence/constants";
import {
  formatAbntCitation,
  formatVancouverCitation,
} from "@/services/evidence/citation-formatter";
import {
  SOURCE_TYPE_LABELS,
  type ClinicalSourceType,
} from "@/services/library/snapshot";

export interface EvidenceReferenceDisplayItem {
  readonly id: string;
  readonly title: string;
  readonly institution: string | null;
  readonly author: string | null;
  readonly journalOrPublisher?: string | null;
  readonly volume?: string | null;
  readonly issue?: string | null;
  readonly pages?: string | null;
  readonly publicationYear: number | null;
  readonly sourceType: ClinicalSourceType | null;
  readonly evidenceCategory?: EvidenceCategory | null;
  readonly versionLabel: string | null;
  readonly citationDetail?: string | null;
  readonly doi?: string | null;
  readonly pmid?: string | null;
  readonly pmcid?: string | null;
  readonly nctId?: string | null;
  readonly url?: string | null;
  readonly accessedAt?: string | null;
  readonly verificationStatus?: SourceVerificationStatus | null;
  readonly lastVerifiedAt?: string | null;
  readonly retractionNote?: string | null;
  readonly locationSummary?: string | null;
  readonly locationPrecision?: LocationPrecision | null;
  readonly deepLinkUrl?: string | null;
  readonly locatorInstructions?: string | null;
  readonly abntCitation?: string | null;
  readonly vancouverCitation?: string | null;
}

function formatDatePtBr(iso: string | null | undefined): string | null {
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

export function EvidenceReferencePanel({
  reference,
  indexNumber,
  defaultExpanded = false,
}: {
  readonly reference: EvidenceReferenceDisplayItem;
  readonly indexNumber?: number;
  readonly defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copiedFormat, setCopiedFormat] = useState<"abnt" | "vancouver" | null>(
    null,
  );

  const safeUrl = sanitizeSafeUrl(reference.url);
  const safeDeepLink = sanitizeSafeUrl(reference.deepLinkUrl);

  const citationInput = {
    title: reference.title,
    institution: reference.institution ?? "Instituição não informada",
    authors: reference.author,
    journalOrPublisher: reference.journalOrPublisher,
    volume: reference.volume,
    issue: reference.issue,
    pages: reference.pages,
    publicationYear: reference.publicationYear ?? new Date().getUTCFullYear(),
    versionLabel: reference.versionLabel,
    doi: reference.doi,
    pmid: reference.pmid,
    pmcid: reference.pmcid,
    nctId: reference.nctId,
    url: safeUrl,
    accessedAt: reference.accessedAt,
  };

  const abntText =
    reference.abntCitation && reference.abntCitation.trim().length > 0
      ? reference.abntCitation
      : formatAbntCitation(citationInput);
  const vancouverText =
    reference.vancouverCitation && reference.vancouverCitation.trim().length > 0
      ? reference.vancouverCitation
      : formatVancouverCitation(citationInput);

  async function handleCopy(format: "abnt" | "vancouver", text: string) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedFormat(format);
        setTimeout(() => {
          setCopiedFormat((curr) => (curr === format ? null : curr));
        }, 2000);
      }
    } catch {
      // Silencioso se clipboard estiver bloqueado no navegador
    }
  }

  const verificationStatus = reference.verificationStatus ?? null;
  const isAlertStatus =
    verificationStatus === "retracted" ||
    verificationStatus === "superseded" ||
    verificationStatus === "verification_failed";

  const sourceTypeLabel = reference.sourceType
    ? SOURCE_TYPE_LABELS[reference.sourceType]
    : null;
  const evidenceCategoryLabel = reference.evidenceCategory
    ? EVIDENCE_CATEGORY_LABELS[reference.evidenceCategory]
    : null;
  const verifiedDateLabel = formatDatePtBr(reference.lastVerifiedAt);
  const accessedDateLabel = formatDatePtBr(reference.accessedAt);
  const authorOrInstitution = [reference.author, reference.institution]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-2 text-xs leading-relaxed">
      <div className="flex items-start gap-3">
        {typeof indexNumber === "number" && (
          <span className="tabular-clinical mt-0.5 shrink-0 font-mono text-[11px] text-[var(--color-text-muted)]">
            {String(indexNumber).padStart(2, "0")}
          </span>
        )}

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="font-semibold text-[var(--color-text-primary)]">
              {reference.title}
            </p>
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              aria-expanded={expanded}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
            >
              {expanded ? "Ocultar citações" : "ABNT / Vancouver e detalhes"}
              {expanded ? (
                <ChevronUp className="h-3 w-3" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3 w-3" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[var(--color-text-secondary)]">
            {authorOrInstitution && <span>{authorOrInstitution}</span>}
            {reference.journalOrPublisher &&
              reference.journalOrPublisher !== reference.institution && (
                <span>{reference.journalOrPublisher}</span>
              )}
            {reference.publicationYear && (
              <span className="tabular-clinical font-mono">
                {reference.publicationYear}
              </span>
            )}
            {evidenceCategoryLabel ? (
              <span className="text-[var(--color-text-muted)]">
                {evidenceCategoryLabel}
              </span>
            ) : (
              sourceTypeLabel && (
                <span className="text-[var(--color-text-muted)]">
                  {sourceTypeLabel}
                </span>
              )
            )}
            {reference.versionLabel && (
              <span className="text-[var(--color-text-muted)]">
                {reference.versionLabel}
              </span>
            )}
          </div>

          {isAlertStatus && (
            <div
              role="alert"
              className="flex items-start gap-2 border-l-2 border-red-600 bg-red-50/70 px-3 py-2 text-[11px] text-red-950 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100"
            >
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Status documental:{" "}
                  {SOURCE_VERIFICATION_STATUS_LABELS[verificationStatus]}
                </p>
                {reference.retractionNote && <p>{reference.retractionNote}</p>}
              </div>
            </div>
          )}

          {(reference.locationSummary || reference.citationDetail) && (
            <div className="flex items-start gap-1.5 text-[11px] text-[var(--color-text-secondary)]">
              <MapPin
                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-brand-accent)]"
                aria-hidden="true"
              />
              <span>
                <strong className="font-medium text-[var(--color-text-primary)]">
                  Localização na fonte:
                </strong>{" "}
                {reference.locationSummary ?? reference.citationDetail}
                {reference.locationPrecision && (
                  <span className="text-[var(--color-text-muted)]">
                    {" "}
                    ({LOCATION_PRECISION_LABELS[reference.locationPrecision]})
                  </span>
                )}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-[var(--color-text-muted)]">
            {reference.doi && (
              <span className="tabular-clinical font-mono">
                DOI: {reference.doi}
              </span>
            )}
            {reference.pmid && (
              <span className="tabular-clinical font-mono">
                PMID: {reference.pmid}
              </span>
            )}
            {reference.pmcid && (
              <span className="tabular-clinical font-mono">
                PMCID: {reference.pmcid}
              </span>
            )}
            {reference.nctId && (
              <span className="tabular-clinical font-mono">
                NCT: {reference.nctId}
              </span>
            )}
            {verificationStatus && !isAlertStatus && (
              <span className="inline-flex items-center gap-1">
                <FileCheck2 className="h-3 w-3" aria-hidden="true" />
                {SOURCE_VERIFICATION_STATUS_LABELS[verificationStatus]}
              </span>
            )}
            {verifiedDateLabel ? (
              <span className="tabular-clinical">
                Última verificação documental: {verifiedDateLabel}
              </span>
            ) : (
              accessedDateLabel && (
                <span className="tabular-clinical">
                  Consultado em {accessedDateLabel}
                </span>
              )
            )}
            {safeDeepLink && (
              <a
                href={safeDeepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
              >
                Ir ao trecho original
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
            {safeUrl && (
              <a
                href={safeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
              >
                Abrir fonte original
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>

          {expanded && (
            <div className="mt-2.5 space-y-3 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-3.5 py-3">
              {reference.locatorInstructions && (
                <p className="text-[11px] text-[var(--color-text-secondary)]">
                  <span className="font-semibold text-[var(--color-text-primary)]">
                    Como localizar na fonte:
                  </span>{" "}
                  {reference.locatorInstructions}
                </p>
              )}

              {/* Citacao ABNT */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                    Citação ABNT (NBR 6023)
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy("abnt", abntText)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                  >
                    {copiedFormat === "abnt" ? (
                      <>
                        <Check className="h-3 w-3 text-[var(--color-brand-accent)]" />
                        ABNT copiada
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copiar ABNT
                      </>
                    )}
                  </button>
                </div>
                <p className="select-all text-[11px] text-[var(--color-text-secondary)]">
                  {abntText}
                </p>
              </div>

              {/* Citacao Vancouver */}
              <div className="space-y-1 border-t border-[var(--color-border-subtle)] pt-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                    Citação Vancouver (ICMJE)
                  </p>
                  <button
                    type="button"
                    onClick={() => handleCopy("vancouver", vancouverText)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                  >
                    {copiedFormat === "vancouver" ? (
                      <>
                        <Check className="h-3 w-3 text-[var(--color-brand-accent)]" />
                        Vancouver copiada
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copiar Vancouver
                      </>
                    )}
                  </button>
                </div>
                <p className="select-all text-[11px] text-[var(--color-text-secondary)]">
                  {vancouverText}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
