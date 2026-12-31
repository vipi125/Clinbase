import React from "react";
import Link from "next/link";
import {
  EDITORIAL_ROLES,
  listReviewQueue,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";

export const dynamic = "force-dynamic";

function formatDatePtBr(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(d);
}

export default async function AdminReviewsPage() {
  const access = await requireAdminPageActor("/admin/revisoes", EDITORIAL_ROLES);
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const queue = await listReviewQueue(access.actor);

  return (
    <div className="space-y-8">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Fila de Revisão Clínica
        </h1>
        <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Fluxo formal: Rascunho → Em revisão → Correção solicitada ou Aprovado
          → Publicado. Revisores clínicos avaliam conteúdos de forma
          independente da edição original.
        </p>
      </header>

      {/* 1. Aguardando revisao */}
      <section aria-labelledby="pendentes-heading" className="space-y-3">
        <h2
          id="pendentes-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Aguardando revisão clínica ({queue.pendingReview.length})
        </h2>

        {queue.pendingReview.length === 0 ? (
          <p className="border-y border-[var(--color-border-subtle)] py-4 text-xs text-[var(--color-text-muted)]">
            Nenhum capítulo aguardando revisão neste momento.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {queue.pendingReview.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <Link
                    href={`/admin/biblioteca/doencas/${item.id}`}
                    className="text-sm font-semibold text-[var(--color-brand-primary)] hover:text-[var(--color-brand-accent)]"
                  >
                    {item.name}
                  </Link>
                  <p className="text-[var(--color-text-secondary)]">
                    {item.specialtyName} · Enviado em{" "}
                    {formatDatePtBr(item.submittedForReviewAt)}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <AdminStatusBadge
                    editorialStatus={item.editorialStatus}
                    reviewDecision={item.reviewDecision}
                  />
                  <Link
                    href={`/admin/biblioteca/doencas/${item.id}/preview`}
                    className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  >
                    Pré-visualizar
                  </Link>
                  <Link
                    href={`/admin/biblioteca/doencas/${item.id}`}
                    className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                  >
                    Revisar capítulo
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Aprovados prontos para publicar */}
      <section aria-labelledby="aprovados-heading" className="space-y-3">
        <h2
          id="aprovados-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Aprovados aguardando publicação ({queue.approvedReadyToPublish.length})
        </h2>

        {queue.approvedReadyToPublish.length === 0 ? (
          <p className="border-y border-[var(--color-border-subtle)] py-4 text-xs text-[var(--color-text-muted)]">
            Nenhum capítulo aprovado aguardando publicação.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {queue.approvedReadyToPublish.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <Link
                    href={`/admin/biblioteca/doencas/${item.id}`}
                    className="text-sm font-semibold text-[var(--color-brand-primary)] hover:text-[var(--color-brand-accent)]"
                  >
                    {item.name}
                  </Link>
                  <p className="text-[var(--color-text-secondary)]">
                    {item.specialtyName} · Aprovado em{" "}
                    {formatDatePtBr(item.approvedAt)}
                  </p>
                </div>
                <Link
                  href={`/admin/biblioteca/doencas/${item.id}`}
                  className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                >
                  Abrir para publicar
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Devolvidos para correcao */}
      <section aria-labelledby="correcoes-heading" className="space-y-3">
        <h2
          id="correcoes-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Correções solicitadas ({queue.changesRequested.length})
        </h2>

        {queue.changesRequested.length === 0 ? (
          <p className="border-y border-[var(--color-border-subtle)] py-4 text-xs text-[var(--color-text-muted)]">
            Nenhum capítulo devolvido para correção.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {queue.changesRequested.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 py-3.5 text-xs"
              >
                <div className="max-w-2xl space-y-1">
                  <Link
                    href={`/admin/biblioteca/doencas/${item.id}`}
                    className="text-sm font-semibold text-[var(--color-brand-primary)] hover:text-[var(--color-brand-accent)]"
                  >
                    {item.name}
                  </Link>
                  <p className="text-[var(--color-text-secondary)]">
                    {item.specialtyName}
                  </p>
                  {item.reviewNotes && (
                    <p className="text-amber-800 dark:text-amber-200">
                      Justificativa: {item.reviewNotes}
                    </p>
                  )}
                </div>
                <Link
                  href={`/admin/biblioteca/doencas/${item.id}`}
                  className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                >
                  Corrigir rascunho
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Trilha de auditoria recente (somente revisores/admin) */}
      {queue.recentAudit.length > 0 && (
        <section aria-labelledby="auditoria-revisoes-heading" className="space-y-3">
          <h2
            id="auditoria-revisoes-heading"
            className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
          >
            Trilha recente de ações editoriais
          </h2>
          <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
            {queue.recentAudit.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span className="font-mono text-[11px] text-[var(--color-text-primary)]">
                  {entry.action}
                </span>
                <span className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
                  {formatDatePtBr(entry.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
