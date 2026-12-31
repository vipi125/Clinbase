"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Globe2,
  MapPin,
} from "lucide-react";
import {
  BRAZILIAN_ALIGNMENT_LABELS,
  LOCATION_PRECISION_LABELS,
  SOURCE_VERIFICATION_STATUS_LABELS,
} from "@/services/evidence/constants";
import {
  formatAbntCitation,
  formatVancouverCitation,
} from "@/services/evidence/citation-formatter";
import type { ChapterClaimEvidenceItem } from "@/services/library/snapshot";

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

export function ChapterClaimCard({
  claim,
  indexNumber,
  defaultExpanded = true,
}: {
  readonly claim: ChapterClaimEvidenceItem;
  readonly indexNumber?: number;
  readonly defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const primaryLink = claim.links[0] ?? null;
  const primaryStatusLabel = primaryLink?.verificationStatus
    ? SOURCE_VERIFICATION_STATUS_LABELS[primaryLink.verificationStatus]
    : "Fonte não vinculada";
  const hasAnyAlert = claim.links.some(
    (lk) =>
      lk.hasPosteriorUpdateAlert ||
      lk.verificationStatus === "retracted" ||
      lk.verificationStatus === "superseded" ||
      lk.verificationStatus === "verification_failed",
  );

  const app = claim.brazilianApplicability ?? null;
  const appStatusLabel = app
    ? BRAZILIAN_ALIGNMENT_LABELS[app.alignmentStatus]
    : "Aplicabilidade brasileira não registrada";

  async function handleCopy(key: string, text: string) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        setTimeout(() => {
          setCopiedKey((curr) => (curr === key ? null : curr));
        }, 2000);
      }
    } catch {
      // Silencioso se o navegador bloquear clipboard
    }
  }

  return (
    <article
      aria-label="Recomendação clínica com rastreabilidade científica"
      className="space-y-3 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-3.5 text-xs"
    >
      {/* Cabecalho da Recomendacao Clinica */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--color-brand-accent-foreground)] uppercase">
              {typeof indexNumber === "number"
                ? `Recomendação clínica ${String(indexNumber).padStart(2, "0")}`
                : "Recomendação clínica"}
            </span>
            {claim.originalScaleLabel && (
              <span className="tabular-clinical font-mono text-[11px] font-medium text-[var(--color-text-secondary)]">
                · {claim.originalScaleLabel}
              </span>
            )}
            {hasAnyAlert && (
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-amber-800 uppercase dark:text-amber-300">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                Atualização / alerta posterior
              </span>
            )}
          </div>

          <p className="text-[13px] leading-relaxed font-semibold text-[var(--color-text-primary)]">
            {claim.statementText}
          </p>

          {claim.recommendationSummary && (
            <p className="leading-relaxed text-[var(--color-text-secondary)]">
              {claim.recommendationSummary}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-text-primary)]"
        >
          {expanded ? "Recolher rastreabilidade" : "Ver fundamentação e Brasil"}
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Dois paineis estruturados: Fundamentacao cientifica + Aplicabilidade no Brasil */}
      {expanded && (
        <div className="grid gap-5 border-t border-[var(--color-border-subtle)] pt-3.5 lg:grid-cols-2">
          {/* Bloco 1: Fundamentacao cientifica */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
                <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
                Fundamentação científica
              </p>
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                {primaryStatusLabel}
              </span>
            </div>

            {(claim.originalScaleLabel ||
              claim.evidenceQualityLabel ||
              claim.strengthLabel) && (
              <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                {claim.originalScaleLabel && (
                  <div>
                    <dt className="inline font-medium text-[var(--color-text-secondary)]">
                      Classificação original:{" "}
                    </dt>
                    <dd className="inline">{claim.originalScaleLabel}</dd>
                  </div>
                )}
                {claim.evidenceQualityLabel && (
                  <div>
                    <dt className="inline font-medium text-[var(--color-text-secondary)]">
                      Evidência:{" "}
                    </dt>
                    <dd className="inline">{claim.evidenceQualityLabel}</dd>
                  </div>
                )}
                {claim.strengthLabel && (
                  <div>
                    <dt className="inline font-medium text-[var(--color-text-secondary)]">
                      Força:{" "}
                    </dt>
                    <dd className="inline">{claim.strengthLabel}</dd>
                  </div>
                )}
              </dl>
            )}

            {claim.links.length === 0 ? (
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Nenhuma fonte documental vinculada a esta afirmação até o
                momento.
              </p>
            ) : (
              <ul className="space-y-3 divide-y divide-[var(--color-border-subtle)]">
                {claim.links.map((lk, idx) => {
                  const verifiedDate = formatDatePtBr(lk.lastVerifiedAt);
                  const abnt =
                    lk.abntCitation ||
                    formatAbntCitation({
                      title: lk.sourceTitle,
                      institution:
                        lk.sourceInstitution ?? "Instituição não informada",
                      publicationYear:
                        lk.sourcePublicationYear ?? new Date().getUTCFullYear(),
                      versionLabel: lk.sourceVersionLabel,
                      doi: lk.doi,
                      url: lk.sourceUrl,
                    });
                  const vancouver =
                    lk.vancouverCitation ||
                    formatVancouverCitation({
                      title: lk.sourceTitle,
                      institution:
                        lk.sourceInstitution ?? "Instituição não informada",
                      publicationYear:
                        lk.sourcePublicationYear ?? new Date().getUTCFullYear(),
                      doi: lk.doi,
                      pmid: lk.pmid,
                      url: lk.sourceUrl,
                    });
                  const abntKey = `${lk.linkId}-abnt`;
                  const vanKey = `${lk.linkId}-vancouver`;

                  return (
                    <li
                      key={lk.linkId}
                      className={idx > 0 ? "space-y-1.5 pt-3" : "space-y-1.5"}
                    >
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {lk.sourceTitle}
                      </p>

                      <p className="text-[11px] text-[var(--color-text-secondary)]">
                        {[
                          lk.sourceInstitution,
                          lk.sourceVersionLabel,
                          lk.sourcePublicationYear
                            ? String(lk.sourcePublicationYear)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>

                      <p className="flex items-start gap-1.5 text-[11px] text-[var(--color-text-secondary)]">
                        <MapPin
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-brand-accent)]"
                          aria-hidden="true"
                        />
                        <span>
                          <strong className="font-medium text-[var(--color-text-primary)]">
                            Localização:
                          </strong>{" "}
                          {lk.locationSummary}{" "}
                          <span className="text-[var(--color-text-muted)]">
                            ({LOCATION_PRECISION_LABELS[lk.precision]})
                          </span>
                        </span>
                      </p>

                      {lk.locatorInstructions && (
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          Como localizar: {lk.locatorInstructions}
                        </p>
                      )}

                      {lk.excerptNote && (
                        <p className="text-[11px] text-[var(--color-text-muted)] italic">
                          Nota editorial: {lk.excerptNote}
                        </p>
                      )}

                      {(lk.hasPosteriorUpdateAlert ||
                        lk.verificationStatus === "retracted" ||
                        lk.verificationStatus === "superseded") && (
                        <div
                          role="alert"
                          className="flex items-start gap-1.5 border-l-2 border-amber-600 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100"
                        >
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {lk.retractionNote ||
                              "Há alerta posterior de atualização, substituição ou revisão documental para esta fonte."}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[var(--color-text-muted)]">
                        {verifiedDate && (
                          <span className="tabular-clinical">
                            Última verificação documental: {verifiedDate}
                          </span>
                        )}
                        {lk.doi && (
                          <span className="tabular-clinical font-mono">
                            DOI: {lk.doi}
                          </span>
                        )}
                        {lk.pmid && (
                          <span className="tabular-clinical font-mono">
                            PMID: {lk.pmid}
                          </span>
                        )}
                        {lk.deepLinkUrl && (
                          <a
                            href={lk.deepLinkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
                          >
                            Ir ao trecho
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                        {lk.sourceUrl && lk.sourceUrl !== lk.deepLinkUrl && (
                          <a
                            href={lk.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
                          >
                            Fonte original
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCopy(abntKey, abnt)}
                          className="inline-flex items-center gap-1 rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2 py-0.5 text-[11px] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                        >
                          {copiedKey === abntKey ? (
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
                        <button
                          type="button"
                          onClick={() => handleCopy(vanKey, vancouver)}
                          className="inline-flex items-center gap-1 rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2 py-0.5 text-[11px] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                        >
                          {copiedKey === vanKey ? (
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
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Bloco 2: Aplicabilidade no Brasil */}
          <div className="space-y-2.5 border-t border-[var(--color-border-subtle)] pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
                <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                Aplicabilidade no Brasil
              </p>
              <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                {appStatusLabel}
              </span>
            </div>

            {!app ? (
              <p className="text-[11px] leading-relaxed text-[var(--color-text-muted)]">
                A aplicabilidade brasileira específica desta recomendação ainda
                não foi avaliada separadamente. Consulte a seção de
                aplicabilidade geral do capítulo e os documentos vigentes da
                ANVISA/CONITEC.
              </p>
            ) : (
              <dl className="space-y-2 text-[11px]">
                {(app.nationalSourceTitle ||
                  app.brazilianSocietyNote ||
                  app.msProtocolNote) && (
                  <div>
                    <dt className="font-semibold text-[var(--color-text-primary)]">
                      Documento nacional correspondente
                    </dt>
                    <dd className="space-y-0.5 text-[var(--color-text-secondary)]">
                      {app.nationalSourceTitle && (
                        <p>
                          {app.nationalSourceTitle}
                          {app.nationalSourceInstitution
                            ? ` (${app.nationalSourceInstitution}`
                            : ""}
                          {app.nationalSourceVersion
                            ? `, ${app.nationalSourceVersion})`
                            : app.nationalSourceInstitution
                              ? ")"
                              : ""}
                          {app.nationalSourceUrl && (
                            <>
                              {" "}
                              <a
                                href={app.nationalSourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
                              >
                                Abrir
                                <ExternalLink
                                  className="h-2.5 w-2.5"
                                  aria-hidden="true"
                                />
                              </a>
                            </>
                          )}
                        </p>
                      )}
                      {app.brazilianSocietyNote && (
                        <p>Sociedade brasileira: {app.brazilianSocietyNote}</p>
                      )}
                      {app.msProtocolNote && (
                        <p>MS / PCDT: {app.msProtocolNote}</p>
                      )}
                    </dd>
                  </div>
                )}

                {app.anvisaRegulatoryStatus && (
                  <div>
                    <dt className="font-semibold text-[var(--color-text-primary)]">
                      Situação na ANVISA
                    </dt>
                    <dd className="text-[var(--color-text-secondary)]">
                      {app.anvisaRegulatoryStatus}
                    </dd>
                  </div>
                )}

                {(app.susIncorporationStatus || app.susAvailabilityNote) && (
                  <div>
                    <dt className="font-semibold text-[var(--color-text-primary)]">
                      Situação no SUS
                    </dt>
                    <dd className="text-[var(--color-text-secondary)]">
                      {[app.susIncorporationStatus, app.susAvailabilityNote]
                        .filter(Boolean)
                        .join(" · ")}
                    </dd>
                  </div>
                )}

                {app.divergenceSummary && (
                  <div>
                    <dt className="font-semibold text-[var(--color-text-primary)]">
                      Divergências identificadas
                    </dt>
                    <dd className="text-[var(--color-text-secondary)]">
                      {app.divergenceSummary}
                    </dd>
                  </div>
                )}

                {app.lastVerifiedAt && (
                  <p className="tabular-clinical pt-1 text-[10px] text-[var(--color-text-muted)]">
                    Aplicabilidade verificada em{" "}
                    {formatDatePtBr(app.lastVerifiedAt)} · Registro na ANVISA
                    não equivale a incorporação no SUS.
                  </p>
                )}
              </dl>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
