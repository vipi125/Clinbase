"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  History,
  Info,
  ShieldAlert,
} from "lucide-react";
import type { AuthenticatedActorRole } from "@/db/actor";
import type { PharmacologyMonographDetailData } from "@/services/admin/pharmacology-editorial-service";

const STAGE_LABELS: Readonly<Record<string, string>> = {
  draft: "Rascunho (não público)",
  in_review: "Em revisão clínica",
  changes_requested: "Devolvido para correção",
  approved: "Aprovado (aguardando publicação)",
  published: "Publicado (snapshot imutável)",
  superseded: "Rejeitado / substituído",
};

const CLINICAL_FIELDS: readonly {
  readonly key: keyof PharmacologyMonographDetailData["monograph"];
  readonly label: string;
}[] = [
  { key: "indications", label: "Indicações clínicas" },
  { key: "contraindications", label: "Contraindicações" },
  { key: "specialPrecautions", label: "Advertências e precauções" },
  { key: "mechanismOfAction", label: "Mecanismo de ação" },
  { key: "pharmacokinetics", label: "Farmacocinética" },
  { key: "adverseReactions", label: "Reações adversas" },
  { key: "renalAdjustment", label: "Ajuste renal" },
  { key: "hepaticAdjustment", label: "Ajuste hepático" },
  { key: "pregnancyLactation", label: "Gestação e lactação" },
  { key: "pediatricUse", label: "Uso pediátrico" },
  { key: "geriatricUse", label: "Uso geriátrico" },
  { key: "specialSituations", label: "Situações especiais" },
  { key: "monitoring", label: "Monitoramento clínico" },
  {
    key: "brazilianDivergenceSummary",
    label: "Aplicabilidade / divergências brasileiras",
  },
];

export interface MonographReviewWorkspaceProps {
  readonly initialDetail: PharmacologyMonographDetailData;
  readonly actorRole: AuthenticatedActorRole;
}

export function MonographReviewWorkspace({
  initialDetail,
  actorRole,
}: MonographReviewWorkspaceProps) {
  const [detail, setDetail] =
    useState<PharmacologyMonographDetailData>(initialDetail);
  const [justification, setJustification] = useState("");
  const [changeSummary, setChangeSummary] = useState("");
  const [visibility, setVisibility] = useState<
    "authenticated_only" | "public_selected"
  >(initialDetail.monograph.visibility);
  const [confirmAction, setConfirmAction] = useState<
    "approve" | "reject" | "publish" | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  const canReview = actorRole === "clinical_reviewer" || actorRole === "admin";
  const med = detail.monograph;
  const impact = detail.impactPreview;

  async function reloadDetail() {
    const res = await fetch(`/api/admin/medications/${med.id}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const next = (await res.json()) as Partial<PharmacologyMonographDetailData>;
      if (next && next.monograph) {
        setDetail(next as PharmacologyMonographDetailData);
        setVisibility(next.monograph.visibility);
      }
    }
  }

  async function runWorkflowAction(
    action:
      | "submit_review"
      | "approve"
      | "request_changes"
      | "reject"
      | "publish",
  ) {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/medications/${med.id}/workflow`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          expectedUpdatedAt: med.updatedAt,
          justification: justification.trim() || undefined,
          changeSummary: changeSummary.trim() || undefined,
          visibility,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        message?: string;
        reviewId?: string;
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          message:
            payload.message ??
            "Operação bloqueada pelas regras de governança editorial.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        message: `Decisão editorial registrada com auditoria (Revisão ${payload.reviewId?.slice(0, 8) ?? ""}).`,
      });
      setConfirmAction(null);
      setJustification("");
      setChangeSummary("");
      await reloadDetail();
    } catch {
      setFeedback({
        type: "error",
        message: "Erro de comunicação ao registrar decisão editorial.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Voltar + Cabeçalho */}
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-5">
        <Link
          href="/admin/medicamentos"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar para Painel de Farmacologia
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
              {med.genericName}
            </h1>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {med.pharmacologicalClass}
              {med.dcbName ? ` · DCB: ${med.dcbName}` : " · Sem DCB consolidada"}
              {detail.activeIngredient
                ? ` · Identidade: ${detail.activeIngredient.identityClassification}`
                : ""}
            </p>
          </div>

          <div className="space-y-1 text-right">
            <span className="inline-block rounded bg-[var(--color-surface-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--color-brand-primary)]">
              {STAGE_LABELS[med.monographWorkflowStage] ?? med.editorialStatus}
            </span>
            <p className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
              Versão atual: v{med.currentVersion} ·{" "}
              {med.editorialStatus === "published"
                ? "Visível via snapshot"
                : "Invisível ao público"}
            </p>
          </div>
        </div>
      </header>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 border-l-2 px-4 py-3 text-xs ${
            feedback.type === "ok"
              ? "border-emerald-600 bg-emerald-50/70 text-emerald-950 dark:border-emerald-400 dark:bg-emerald-950/30 dark:text-emerald-100"
              : "border-red-600 bg-red-50/70 text-red-950 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <p>{feedback.message}</p>
        </div>
      )}

      {/* Prévia de Impacto e Verificações de Integridade Pré-Publicação */}
      <section
        aria-labelledby="impact-heading"
        className="space-y-3 border-y border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-4"
      >
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-[var(--color-brand-accent)]" />
          <h2
            id="impact-heading"
            className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-brand-primary)] uppercase"
          >
            Prévia de impacto e verificação de integridade
          </h2>
        </div>

        <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[var(--color-text-muted)]">Versão anterior</dt>
            <dd className="tabular-clinical font-mono font-semibold text-[var(--color-text-primary)]">
              {impact.previousVersion > 0
                ? `v${impact.previousVersion}`
                : "Nenhuma publicada"}
            </dd>
          </div>
          <div>
            <dt className="text-[var(--color-text-muted)]">
              Posologias no snapshot
            </dt>
            <dd className="tabular-clinical font-mono text-[var(--color-text-primary)]">
              {impact.reviewedDosagesIncludedCount} incluída(s) ·{" "}
              {impact.unreviewedDosagesExcludedCount} retida(s)
            </dd>
          </div>
          <div>
            <dt className="text-[var(--color-text-muted)]">
              Interações no snapshot
            </dt>
            <dd className="tabular-clinical font-mono text-[var(--color-text-primary)]">
              {impact.publishedInteractionsIncludedCount} publicada(s) ·{" "}
              {impact.unpublishedInteractionsExcludedCount} retida(s)
            </dd>
          </div>
          <div>
            <dt className="text-[var(--color-text-muted)]">
              Capítulos clínicos afetados
            </dt>
            <dd className="tabular-clinical font-mono text-[var(--color-text-primary)]">
              {impact.affectedChapters.length} capítulo(s)
            </dd>
          </div>
        </dl>

        {impact.readiness.blockers.length > 0 && (
          <div className="space-y-1 border-l-2 border-red-600 bg-red-50/70 px-3 py-2 text-xs text-red-950 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100">
            <p className="font-semibold">
              Bloqueios críticos (impedem aprovação e publicação):
            </p>
            <ul className="list-disc pl-4">
              {impact.readiness.blockers.map((b) => (
                <li key={b.code}>{b.message}</li>
              ))}
            </ul>
          </div>
        )}

        {impact.readiness.warnings.length > 0 && (
          <div className="space-y-1 border-l-2 border-amber-600 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100">
            <p className="font-semibold">
              Avisos de isolamento editorial (nada é publicado automaticamente):
            </p>
            <ul className="list-disc pl-4">
              {impact.readiness.warnings.map((w) => (
                <li key={w.code}>{w.message}</li>
              ))}
            </ul>
          </div>
        )}

        {impact.affectedChapters.length > 0 && (
          <div className="text-xs text-[var(--color-text-secondary)]">
            <strong>Capítulos vinculados:</strong>{" "}
            {impact.affectedChapters
              .map((ch) => `${ch.diseaseName} (${ch.editorialStatus})`)
              .join(", ")}
          </div>
        )}
      </section>

      {/* Conteúdo Clínico Estruturado (leitura limpa, sem inventar campos vazios) */}
      <section aria-labelledby="monograph-content-heading" className="space-y-4">
        <h2
          id="monograph-content-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Conteúdo clínico da monografia
        </h2>

        <dl className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {CLINICAL_FIELDS.map(({ key, label }) => {
            const raw = med[key];
            const text = typeof raw === "string" ? raw.trim() : "";
            return (
              <div
                key={key}
                className="grid gap-2 py-3.5 sm:grid-cols-[220px_1fr]"
              >
                <dt className="text-xs font-semibold text-[var(--color-brand-primary)]">
                  {label}
                </dt>
                <dd className="text-sm leading-relaxed text-[var(--color-text-primary)]">
                  {text ? (
                    <span className="whitespace-pre-line">{text}</span>
                  ) : (
                    <span className="text-xs italic text-[var(--color-text-muted)]">
                      Não preenchido — não inventar dados sem conferência em
                      fonte primária.
                    </span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      {/* Fontes Vinculadas */}
      <section aria-labelledby="monograph-sources-heading" className="space-y-3">
        <h2
          id="monograph-sources-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Referências vinculadas ({med.clinicalReferences.length})
        </h2>
        {med.clinicalReferences.length === 0 ? (
          <p className="text-xs text-red-700 dark:text-red-300">
            Nenhuma referência registrada nesta monografia.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
            {med.clinicalReferences.map((ref, idx) => (
              <li key={`${ref.sourceId ?? idx}-${ref.citation}`} className="py-2.5">
                <p className="font-medium text-[var(--color-text-primary)]">
                  {ref.citation}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                  {ref.location ?? "Localização não especificada"}
                  {ref.scope ? ` · Escopo: ${ref.scope}` : ""}
                  {ref.sourceId ? ` · Source ID: ${ref.sourceId.slice(0, 8)}` : " · Sem source_id vinculado"}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Painel de Decisão Editorial (Aprovação distinta de Publicação) */}
      <section
        aria-labelledby="decision-heading"
        className="space-y-4 border-t border-[var(--color-border-strong)] pt-6"
      >
        <div className="space-y-1">
          <h2
            id="decision-heading"
            className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-brand-primary)] uppercase"
          >
            Decisão editorial e workflow
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            Aprovação clínica e publicação em snapshot imutável são etapas
            distintas. Todas as decisões exigem justificativa e são registradas
            em <code>audit_logs</code>.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="mono-justification"
              className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Parecer / Justificativa da decisão editorial
            </label>
            <textarea
              id="mono-justification"
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Descreva objetivamente a revisão realizada, pendências encontradas ou fundamento da aprovação/rejeição..."
              className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] p-2.5 text-xs"
            />
          </div>

          <div className="space-y-3">
            <div>
              <label
                htmlFor="mono-change-summary"
                className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
              >
                Resumo de versão (obrigatório para publicar snapshot)
              </label>
              <input
                id="mono-change-summary"
                type="text"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="Ex.: Publicação inicial v1 revisada com base na bula ANVISA e diretriz SBC"
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-2.5 text-xs"
              />
            </div>

            {canReview && (
              <div>
                <label
                  htmlFor="mono-visibility"
                  className="mb-1 block text-xs font-semibold text-[var(--color-text-primary)]"
                >
                  Visibilidade na publicação
                </label>
                <select
                  id="mono-visibility"
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(
                      e.target.value as
                        | "authenticated_only"
                        | "public_selected",
                    )
                  }
                  className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-2 text-xs"
                >
                  <option value="authenticated_only">
                    Somente usuários autenticados (padrão)
                  </option>
                  <option value="public_selected">
                    Consulta pública selecionada
                  </option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Confirmação explícita para ações críticas */}
        {confirmAction && (
          <div
            role="alertdialog"
            aria-label="Confirmação de ação editorial crítica"
            className="space-y-2 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-3 text-xs"
          >
            <p className="font-semibold text-[var(--color-brand-primary)]">
              Confirmar ação crítica:{" "}
              {confirmAction === "publish"
                ? "Publicar versão imutável da monografia"
                : confirmAction === "approve"
                  ? "Aprovar revisão clínica da monografia"
                  : "Rejeitar / arquivar monografia"}
              ?
            </p>
            <p className="text-[var(--color-text-secondary)]">
              Esta decisão será registrada permanentemente em{" "}
              <code>audit_logs</code>
              {confirmAction === "publish"
                ? " e criará um novo snapshot imutável em content_versions (sem publicar automaticamente posologias ou interações pendentes)."
                : "."}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => runWorkflowAction(confirmAction)}
                className="h-8 rounded-md bg-[var(--color-brand-primary)] px-3 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-50"
              >
                {submitting ? "Registrando..." : "Confirmar e registrar"}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmAction(null)}
                className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs text-[var(--color-text-secondary)]"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(med.editorialStatus === "draft" ||
            med.monographWorkflowStage === "changes_requested") && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => runWorkflowAction("submit_review")}
              className="h-9 rounded-md border border-[var(--color-brand-accent)] px-3.5 text-xs font-medium text-[var(--color-brand-primary)] hover:bg-[var(--color-brand-accent-soft)] disabled:opacity-50"
            >
              Enviar para revisão clínica
            </button>
          )}

          {canReview ? (
            <>
              <button
                type="button"
                disabled={submitting || !impact.readiness.canApprove}
                onClick={() => setConfirmAction("approve")}
                className="h-9 rounded-md bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                Aprovar revisão clínica
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => runWorkflowAction("request_changes")}
                className="h-9 rounded-md border border-[var(--color-border-strong)] px-3.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50"
              >
                Devolver para correção
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmAction("reject")}
                className="h-9 rounded-md border border-red-600/60 px-3.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30 disabled:opacity-50"
              >
                Rejeitar
              </button>

              <button
                type="button"
                disabled={submitting || !impact.readiness.canPublish}
                onClick={() => setConfirmAction("publish")}
                className="h-9 rounded-md bg-emerald-700 px-3.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Publicar versão imutável
              </button>
            </>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
              <Info className="h-3.5 w-3.5" />
              Aprovação, devolução, rejeição e publicação são restritas a
              revisores clínicos e administradores.
            </p>
          )}
        </div>
      </section>

      {/* Histórico de Versões Imutáveis & Auditoria */}
      <section className="grid gap-6 border-t border-[var(--color-border-subtle)] pt-6 lg:grid-cols-2">
        <div className="space-y-2">
          <h2 className="flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            <History className="h-3.5 w-3.5" />
            Snapshots imutáveis ({detail.versions.length})
          </h2>
          {detail.versions.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhuma versão publicada ainda em <code>content_versions</code>.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
              {detail.versions.map((v) => (
                <li key={v.id} className="py-2.5">
                  <p className="font-mono font-semibold text-[var(--color-brand-primary)]">
                    v{v.versionNumber} ·{" "}
                    {new Date(v.publishedAt).toLocaleString("pt-BR")}
                  </p>
                  <p className="mt-0.5 text-[var(--color-text-secondary)]">
                    {v.changeSummary}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2">
          <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Histórico auditável ({detail.auditHistory.length})
          </h2>
          {detail.auditHistory.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhum registro de auditoria visível para esta monografia.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
              {detail.auditHistory.slice(0, 15).map((entry) => (
                <li key={entry.id} className="py-2.5">
                  <p className="font-mono text-[11px] text-[var(--color-brand-primary)]">
                    {entry.action} ·{" "}
                    {new Date(entry.createdAt).toLocaleString("pt-BR")}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    {typeof entry.metadata.justification === "string"
                      ? entry.metadata.justification
                      : typeof entry.metadata.reason === "string"
                        ? entry.metadata.reason
                        : "Registro de alteração editorial."}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
