import React from "react";

export function formatEditorialStatusLabel(
  editorialStatus: string,
  reviewDecision: string | null,
): { readonly label: string; readonly tone: "neutral" | "accent" | "warning" | "muted" } {
  if (editorialStatus === "published") {
    return { label: "Publicado", tone: "accent" };
  }
  if (editorialStatus === "archived") {
    return { label: "Arquivado", tone: "muted" };
  }
  if (editorialStatus === "in_review") {
    if (reviewDecision === "approved") {
      return { label: "Aprovado para publicação", tone: "accent" };
    }
    return { label: "Em revisão", tone: "neutral" };
  }
  if (reviewDecision === "changes_requested") {
    return { label: "Correção solicitada", tone: "warning" };
  }
  return { label: "Rascunho", tone: "muted" };
}

export function AdminStatusBadge({
  editorialStatus,
  reviewDecision = null,
}: {
  readonly editorialStatus: string;
  readonly reviewDecision?: string | null;
}) {
  const { label, tone } = formatEditorialStatusLabel(
    editorialStatus,
    reviewDecision,
  );

  const dotClass =
    tone === "accent"
      ? "bg-[var(--color-brand-accent)]"
      : tone === "warning"
        ? "bg-amber-600 dark:bg-amber-400"
        : tone === "neutral"
          ? "bg-[var(--color-brand-primary)]"
          : "bg-[var(--color-border-strong)]";

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)]">
      <span
        aria-hidden="true"
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
      />
      <span>{label}</span>
    </span>
  );
}
