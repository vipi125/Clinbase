import React from "react";
import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import {
  BRAZILIAN_ALIGNMENT_LABELS,
  BRAZILIAN_APPLICABILITY_WARNINGS,
  type BrazilianAlignmentStatus,
} from "@/services/evidence/constants";

export interface BrazilianApplicabilityDisplayItem {
  readonly id: string;
  readonly alignmentStatus: BrazilianAlignmentStatus;
  readonly internationalEvidenceNote: string | null;
  readonly internationalRecommendationNote: string | null;
  readonly brazilianSocietyNote: string | null;
  readonly msProtocolNote: string | null;
  readonly anvisaRegulatoryStatus: string | null;
  readonly susIncorporationStatus: string | null;
  readonly susAvailabilityNote: string | null;
  readonly divergenceSummary: string | null;
  readonly nationalSourceTitle?: string | null;
  readonly nationalSourceInstitution?: string | null;
  readonly nationalSourceVersion?: string | null;
  readonly nationalSourceUrl?: string | null;
  readonly lastVerifiedAt: string | null;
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

export function BrazilianApplicabilityBanner({
  assessment,
}: {
  readonly assessment: BrazilianApplicabilityDisplayItem;
}) {
  const warning = BRAZILIAN_APPLICABILITY_WARNINGS[assessment.alignmentStatus];
  const isAligned = assessment.alignmentStatus === "aligned";
  const isHighAttention =
    assessment.alignmentStatus === "divergent" ||
    assessment.alignmentStatus === "not_incorporated_sus" ||
    assessment.alignmentStatus === "outdated_national_document";

  const verifiedDate = formatDatePtBr(assessment.lastVerifiedAt);

  const borderTone = isAligned
    ? "border-[var(--color-brand-accent)] bg-[var(--color-surface-card)]"
    : isHighAttention
      ? "border-amber-600 bg-amber-50/60 dark:border-amber-400 dark:bg-amber-950/25"
      : "border-[var(--color-brand-primary)] bg-[var(--color-surface-card)]";

  const rows: { label: string; value: string | null }[] = [
    {
      label: "Evidência científica internacional",
      value: assessment.internationalEvidenceNote,
    },
    {
      label: "Recomendação em diretriz internacional",
      value: assessment.internationalRecommendationNote,
    },
    {
      label: "Posicionamento de sociedade brasileira",
      value: assessment.brazilianSocietyNote,
    },
    {
      label: "Protocolo do Ministério da Saúde / PCDT",
      value: assessment.msProtocolNote,
    },
    {
      label: "Situação regulatória na ANVISA",
      value: assessment.anvisaRegulatoryStatus,
    },
    {
      label: "Incorporação no SUS (CONITEC / RENAME)",
      value: assessment.susIncorporationStatus,
    },
    {
      label: "Disponibilidade prática / observações locais",
      value: assessment.susAvailabilityNote,
    },
    {
      label: "Divergências relevantes",
      value: assessment.divergenceSummary,
    },
  ].filter((item) => Boolean(item.value && item.value.trim().length > 0));

  return (
    <article className={`space-y-3 border-l-2 px-4 py-3.5 text-xs ${borderTone}`}>
      <div className="flex items-start gap-2.5">
        {isAligned ? (
          <CheckCircle2
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
        ) : isHighAttention ? (
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />
        ) : (
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-primary)]"
            aria-hidden="true"
          />
        )}

        <div className="space-y-1">
          <p className="font-mono text-[11px] font-semibold tracking-wide text-[var(--color-text-primary)] uppercase">
            {warning.headline}
          </p>
          <p className="leading-relaxed text-[var(--color-text-secondary)]">
            {warning.detail}
          </p>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            Estado de alinhamento:{" "}
            <strong className="font-medium text-[var(--color-text-secondary)]">
              {BRAZILIAN_ALIGNMENT_LABELS[assessment.alignmentStatus]}
            </strong>
            {verifiedDate ? ` · Última verificação documental: ${verifiedDate}` : ""}
          </p>
        </div>
      </div>

      {rows.length > 0 && (
        <dl className="grid gap-x-6 gap-y-2 border-t border-[var(--color-border-subtle)] pt-3 sm:grid-cols-2">
          {rows.map((item) => (
            <div key={item.label} className="space-y-0.5">
              <dt className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                {item.label}
              </dt>
              <dd className="leading-relaxed text-[var(--color-text-secondary)]">
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      <p className="border-t border-[var(--color-border-subtle)] pt-2 text-[11px] text-[var(--color-text-muted)]">
        Nota regulatória: registro sanitário na ANVISA não equivale a
        incorporação no SUS, e incorporação no SUS não equivale a
        disponibilidade imediata em todos os serviços de saúde.
      </p>
    </article>
  );
}
