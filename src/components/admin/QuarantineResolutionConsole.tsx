"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Info,
  RefreshCw,
  Search,
  ShieldAlert,
} from "lucide-react";
import type {
  QuarantineAuditItem,
  QuarantineAuditListResult,
} from "@/services/admin/pharmacology-editorial-service";
import type { QuarantineDocumentaryBasis } from "@/services/admin/pharmacology-editorial-rules";

const STATUS_LABELS: Readonly<Record<string, string>> = {
  quarantined: "Em quarentena (bloqueado)",
  resolved_confirmed: "Resolvido — confirmado",
  resolved_rejected: "Resolvido — rejeitado",
  none: "Regular",
};

const DOCUMENTARY_BASIS_LABELS: Readonly<
  Record<QuarantineDocumentaryBasis, string>
> = {
  anvisa_bulario_oficial: "Bulário Eletrônico Oficial ANVISA",
  anvisa_registro_dados_abertos: "Consulta Registro ANVISA / Dados Abertos",
  cmed_lista_oficial: "Lista Oficial CMED vigente",
  dcb_lista_consolidada: "Lista Consolidada DCB (RDC 955/2024)",
  manual_official_verification: "Conferência documental oficial registrada",
};

export interface QuarantineResolutionConsoleProps {
  readonly initialData: QuarantineAuditListResult;
  readonly canResolve: boolean;
}

export function QuarantineResolutionConsole({
  initialData,
  canResolve,
}: QuarantineResolutionConsoleProps) {
  const [data, setData] = useState<QuarantineAuditListResult>(initialData);
  const [statusFilter, setStatusFilter] = useState<
    "quarantined" | "resolved_confirmed" | "resolved_rejected" | "all"
  >("quarantined");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [justification, setJustification] = useState("");
  const [documentaryBasis, setDocumentaryBasis] =
    useState<QuarantineDocumentaryBasis>("anvisa_bulario_oficial");
  const [targetIngredientId, setTargetIngredientId] = useState("");
  const [resolveAfterLinking, setResolveAfterLinking] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    | "confirm_match"
    | "reject_match"
    | "keep_quarantined"
    | "request_investigation"
    | "link_existing_ingredient"
    | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  async function fetchQuarantine(
    nextStatus = statusFilter,
    nextSearch = search,
  ) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        status: nextStatus,
        limit: "50",
      });
      if (nextSearch.trim()) {
        qs.set("q", nextSearch.trim());
      }
      const res = await fetch(`/api/admin/sus/quarantine?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const next = (await res.json()) as QuarantineAuditListResult;
        setData(next);
      }
    } finally {
      setLoading(false);
    }
  }

  function openItem(item: QuarantineAuditItem) {
    setSelectedId(item.id);
    setJustification("");
    setDocumentaryBasis("anvisa_bulario_oficial");
    setTargetIngredientId(item.candidateIngredients[0]?.id ?? "");
    setResolveAfterLinking(false);
    setPendingAction(null);
    setFeedback(null);
  }

  async function executeResolution(
    item: QuarantineAuditItem,
    action:
      | "confirm_match"
      | "reject_match"
      | "keep_quarantined"
      | "request_investigation"
      | "link_existing_ingredient",
  ) {
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/sus/quarantine/${item.id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          expectedUpdatedAt: item.updatedAt,
          justification,
          documentaryBasis,
          targetActiveIngredientId:
            action === "link_existing_ingredient"
              ? targetIngredientId || undefined
              : undefined,
          resolveAfterLinking,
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
            "Não foi possível concluir a resolução deste registro em quarentena.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        message: `Resolução de quarentena registrada com auditoria e histórico regulatório (Revisão ${payload.reviewId?.slice(0, 8) ?? ""}).`,
      });
      setSelectedId(null);
      setPendingAction(null);
      await fetchQuarantine();
    } catch {
      setFeedback({
        type: "error",
        message: "Erro de comunicação ao registrar decisão de quarentena.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-labelledby="quarantine-console-heading"
      className="space-y-4 border-t border-[var(--color-border-subtle)] pt-6"
    >
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="quarantine-console-heading"
            className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-brand-primary)] uppercase"
          >
            <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            Quarentena Farmacológica ANVISA/CMED ({data.counts.quarantined}{" "}
            pendentes · {data.counts.resolvedConfirmed} confirmados ·{" "}
            {data.counts.resolvedRejected} rejeitados)
          </h2>
          <button
            type="button"
            disabled={loading}
            onClick={() => fetchQuarantine()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border-subtle)] px-2.5 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Atualizar
          </button>
        </div>

        <p className="max-w-3xl text-xs leading-relaxed text-[var(--color-text-secondary)]">
          Registros em quarentena permanecem bloqueados por{" "}
          <strong>FORCE RLS</strong> fora do catálogo público e da prescrição.
          Nenhuma resolução apaga ou funde registros regulatórios
          automaticamente; os 6 pares de associações invertidas e 77 grupos de
          sais permanecem preservados até auditoria documental dedicada.
        </p>
      </div>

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

      {/* Filtros de status e busca */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            {
              id: "quarantined",
              label: `Em quarentena (${data.counts.quarantined})`,
            },
            {
              id: "resolved_confirmed",
              label: `Confirmados (${data.counts.resolvedConfirmed})`,
            },
            {
              id: "resolved_rejected",
              label: `Rejeitados (${data.counts.resolvedRejected})`,
            },
            { id: "all", label: "Todos" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setStatusFilter(tab.id);
              void fetchQuarantine(tab.id, search);
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              statusFilter === tab.id
                ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]"
            }`}
          >
            {tab.label}
          </button>
        ))}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchQuarantine(statusFilter, search);
          }}
          className="ml-auto flex items-center gap-1.5"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar reg. 9d, produto, titular ou substância..."
              aria-label="Buscar registros em quarentena"
              className="h-8 w-64 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] pr-2.5 pl-8 text-xs"
            />
          </div>
          <button
            type="submit"
            className="h-8 rounded-md border border-[var(--color-border-strong)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
          >
            Filtrar
          </button>
        </form>
      </div>

      {/* Tabela interativa de quarentena */}
      {data.items.length === 0 ? (
        <p className="border-y border-dashed border-[var(--color-border-subtle)] py-6 text-center text-xs text-[var(--color-text-muted)]">
          Nenhum registro encontrado para este filtro de quarentena.
        </p>
      ) : (
        <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {data.items.map((item) => {
            const isOpen = selectedId === item.id;
            return (
              <article key={item.id} className="space-y-3 py-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular-clinical font-mono text-xs font-semibold text-[var(--color-brand-primary)]">
                        Reg. ANVISA: {item.anvisaRegistration9 ?? "—"}
                      </span>
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {item.commercialName}
                      </span>
                      <span className="rounded bg-[var(--color-surface-subtle)] px-2 py-0.5 text-[10px] font-medium text-[var(--color-text-secondary)]">
                        {STATUS_LABELS[item.quarantineStatus] ??
                          item.quarantineStatus}
                      </span>
                      <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                        Confiança: {item.matchConfidence}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--color-text-secondary)]">
                      <strong>Substância vinculada:</strong>{" "}
                      {item.ingredientDisplayName} · <strong>Titular:</strong>{" "}
                      {item.holderName} ·{" "}
                      <span className="tabular-clinical">
                        {item.presentationRaw}
                      </span>
                    </p>

                    <p className="text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                      <strong>Motivo da quarentena:</strong>{" "}
                      {item.quarantineReason ??
                        "Conflito documental detectado na reconciliação ANVISA × CMED."}
                    </p>

                    {item.quarantineAuditNote && (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        <strong>Nota de auditoria:</strong>{" "}
                        {item.quarantineAuditNote}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      isOpen ? setSelectedId(null) : openItem(item)
                    }
                    className="rounded-md border border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-brand-primary)] hover:border-[var(--color-brand-accent)]"
                  >
                    {isOpen ? "Fechar auditoria" : "Auditar / Resolver"}
                  </button>
                </div>

                {isOpen && (
                  <div className="space-y-4 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-4 text-xs">
                    {/* Metadados oficiais completos */}
                    <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                      <div>
                        <dt className="text-[10px] text-[var(--color-text-muted)] uppercase">
                          ID do registro
                        </dt>
                        <dd className="font-mono text-[11px]">
                          {item.id.slice(0, 12)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-[var(--color-text-muted)] uppercase">
                          Reg. 13d / GGREM
                        </dt>
                        <dd className="tabular-clinical font-mono text-[11px]">
                          {item.anvisaRegistration13 ?? "—"} /{" "}
                          {item.ggremCode ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-[var(--color-text-muted)] uppercase">
                          Competência CMED
                        </dt>
                        <dd className="tabular-clinical font-mono text-[11px]">
                          {item.cmedCompetence ?? "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] text-[var(--color-text-muted)] uppercase">
                          Entrada em quarentena
                        </dt>
                        <dd className="tabular-clinical font-mono text-[11px]">
                          {item.quarantinedAt
                            ? new Date(item.quarantinedAt).toLocaleString(
                                "pt-BR",
                              )
                            : "—"}
                        </dd>
                      </div>
                    </dl>

                    {/* Possíveis correspondências (estritamente investigativas) */}
                    {item.candidateIngredients.length > 0 && (
                      <div className="space-y-1.5 border-t border-[var(--color-border-subtle)] pt-3">
                        <p className="font-semibold text-[var(--color-text-primary)]">
                          Possíveis correspondências existentes (sugestão
                          investigativa — exige conferência documental):
                        </p>
                        <ul className="space-y-1 text-[11px] text-[var(--color-text-secondary)]">
                          {item.candidateIngredients.map((c) => (
                            <li
                              key={c.id}
                              className="flex flex-wrap items-center justify-between gap-2"
                            >
                              <span>
                                <strong>{c.displayName}</strong> (
                                {c.identityClassification}) — {c.basisHint}
                              </span>
                              <button
                                type="button"
                                onClick={() => setTargetIngredientId(c.id)}
                                className="text-[var(--color-brand-accent)] underline-offset-2 hover:underline"
                              >
                                Selecionar como destino
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Histórico de processamento regulatório */}
                    {item.regulatoryHistory.length > 0 && (
                      <div className="space-y-1 border-t border-[var(--color-border-subtle)] pt-3">
                        <p className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
                          <History className="h-3.5 w-3.5" />
                          Histórico de processamento ({item.regulatoryHistory.length})
                        </p>
                        <ul className="space-y-1 text-[11px] text-[var(--color-text-muted)]">
                          {item.regulatoryHistory.slice(-5).map((h, i) => (
                            <li key={`${h.runId}-${i}`}>
                              <span className="font-mono">
                                {new Date(h.recordedAt).toLocaleString("pt-BR")}
                              </span>{" "}
                              [{h.origin ?? "system"}] — Campos:{" "}
                              {h.changedFields.join(", ") || "nota"}{" "}
                              {h.reason ? `· ${h.reason}` : ""}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Ações de resolução humana (restritas a clinical_reviewer / admin) */}
                    {!canResolve ? (
                      <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-muted)]">
                        <Info className="h-3.5 w-3.5" />
                        Somente revisores clínicos e administradores podem
                        resolver registros em quarentena (enforced por FORCE
                        RLS).
                      </p>
                    ) : (
                      <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-3">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor={`q-basis-${item.id}`}
                              className="mb-1 block text-[11px] font-semibold"
                            >
                              Base documental oficial consultada
                            </label>
                            <select
                              id={`q-basis-${item.id}`}
                              value={documentaryBasis}
                              onChange={(e) =>
                                setDocumentaryBasis(
                                  e.target.value as QuarantineDocumentaryBasis,
                                )
                              }
                              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                            >
                              {Object.entries(DOCUMENTARY_BASIS_LABELS).map(
                                ([key, label]) => (
                                  <option key={key} value={key}>
                                    {label}
                                  </option>
                                ),
                              )}
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor={`q-target-${item.id}`}
                              className="mb-1 block text-[11px] font-semibold"
                            >
                              Princípio ativo destino (opcional, só ao vincular)
                            </label>
                            <select
                              id={`q-target-${item.id}`}
                              value={targetIngredientId}
                              onChange={(e) =>
                                setTargetIngredientId(e.target.value)
                              }
                              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                            >
                              <option value="">
                                — Manter princípio ativo atual —
                              </option>
                              {item.candidateIngredients.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.displayName} ({c.slug})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor={`q-just-${item.id}`}
                            className="mb-1 block text-[11px] font-semibold"
                          >
                            Justificativa documental obrigatória (mínimo 10
                            caracteres; nunca apenas similaridade textual)
                          </label>
                          <textarea
                            id={`q-just-${item.id}`}
                            rows={2}
                            value={justification}
                            onChange={(e) => setJustification(e.target.value)}
                            placeholder="Registre o número do registro ANVISA, bula oficial conferida e justificativa objetiva da decisão..."
                            className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
                          />
                        </div>

                        {targetIngredientId && (
                          <label className="flex items-center gap-2 text-[11px] text-[var(--color-text-secondary)]">
                            <input
                              type="checkbox"
                              checked={resolveAfterLinking}
                              onChange={(e) =>
                                setResolveAfterLinking(e.target.checked)
                              }
                            />
                            Confirmar e liberar registro após vincular ao
                            princípio ativo comprovado (preservando o registro
                            anterior sem fusão).
                          </label>
                        )}

                        {pendingAction && (
                          <div
                            role="alertdialog"
                            aria-label="Confirmação de resolução de quarentena"
                            className="space-y-2 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-canvas)] px-3 py-2.5"
                          >
                            <p className="font-semibold text-[var(--color-brand-primary)]">
                              Confirmar decisão de quarentena ({pendingAction})?
                            </p>
                            <p className="text-[11px] text-[var(--color-text-secondary)]">
                              Nenhum registro em <code>active_ingredients</code>{" "}
                              será excluído ou fundido. A decisão será gravada
                              em <code>regulatory_history</code> e{" "}
                              <code>audit_logs</code>.
                            </p>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() =>
                                  executeResolution(item, pendingAction)
                                }
                                className="h-8 rounded-md bg-[var(--color-brand-primary)] px-3 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-50"
                              >
                                {submitting
                                  ? "Salvando..."
                                  : "Confirmar decisão"}
                              </button>
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setPendingAction(null)}
                                className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs text-[var(--color-text-secondary)]"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setPendingAction("confirm_match")}
                            className="h-8 rounded-md bg-[var(--color-brand-primary)] px-3 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
                          >
                            Confirmar correspondência
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => setPendingAction("reject_match")}
                            className="h-8 rounded-md border border-red-600/60 px-3 text-xs font-medium text-red-700 dark:text-red-300"
                          >
                            Rejeitar correspondência
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              executeResolution(item, "keep_quarantined")
                            }
                            className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs text-[var(--color-text-secondary)]"
                          >
                            Manter em quarentena
                          </button>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              executeResolution(item, "request_investigation")
                            }
                            className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs text-[var(--color-text-secondary)]"
                          >
                            Solicitar investigação
                          </button>
                          {targetIngredientId && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() =>
                                setPendingAction("link_existing_ingredient")
                              }
                              className="h-8 rounded-md border border-[var(--color-brand-accent)] px-3 text-xs font-medium text-[var(--color-brand-primary)]"
                            >
                              Vincular a princípio ativo existente
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Últimas execuções de ingestão */}
      {data.recentRuns.length > 0 && (
        <div className="space-y-2 pt-2">
          <h3 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Últimas execuções de ingestão farmacológica ({data.recentRuns.length}
            )
          </h3>
          <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                  <th className="px-3 py-2 font-semibold">
                    Fonte / Competência
                  </th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 text-right font-semibold">
                    Lidas / Conf. / Quar.
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {data.recentRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-[var(--color-text-primary)]">
                        {run.sourceName}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {run.competenceLabel ?? run.sourceKey}
                      </p>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px]">
                      {run.status}
                    </td>
                    <td className="tabular-clinical px-3 py-2 text-right">
                      {run.rowsRead.toLocaleString("pt-BR")} /{" "}
                      {run.confirmedCount.toLocaleString("pt-BR")} /{" "}
                      {run.conflictingCount.toLocaleString("pt-BR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
