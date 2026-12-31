"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  MONITORING_EVENT_STATUS_LABELS,
  MONITORING_IMPACT_LABELS,
  MONITORING_IMPACT_LEVELS,
  type MonitoringEventStatus,
  type MonitoringImpactLevel,
} from "@/services/evidence/constants";
import type { MonitoringEventItem } from "@/services/evidence/evidence-service";

export function MonitoringConsole({
  events,
  canResolve,
}: {
  readonly events: readonly MonitoringEventItem[];
  readonly canResolve: boolean;
}) {
  const router = useRouter();
  const [eventType, setEventType] = useState("guideline_update");
  const [impactLevel, setImpactLevel] =
    useState<MonitoringImpactLevel>("moderate");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType,
          impactLevel,
          title,
          summary,
          externalReferenceUrl: externalUrl || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Erro ao registrar alerta de monitoramento.",
        });
        return;
      }
      setTitle("");
      setSummary("");
      setExternalUrl("");
      setFeedback({
        kind: "ok",
        text: "Evento registrado na fila de monitoramento (sem publicação automática).",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleTransition(
    eventId: string,
    status: MonitoringEventStatus,
  ) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/monitoring", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId, status }),
      });
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: "Não foi possível atualizar o status do evento.",
        });
        return;
      }
      setFeedback({ kind: "ok", text: "Status do alerta atualizado." });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`border-l-2 px-4 py-3 text-xs ${
            feedback.kind === "error"
              ? "border-red-600 bg-red-50/70 text-red-900 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100"
              : "border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] text-[var(--color-text-primary)]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="max-w-3xl space-y-3 border-b border-[var(--color-border-subtle)] pb-6"
      >
        <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
          Registrar atualização, errata, retratação ou alerta sanitário/CONITEC
        </h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            <option value="guideline_update">Atualização de diretriz</option>
            <option value="new_pcdt">Novo PCDT / atualização MS</option>
            <option value="conitec_decision">Decisão CONITEC</option>
            <option value="rename_update">Atualização RENAME</option>
            <option value="anvisa_safety_alert">Alerta de segurança ANVISA</option>
            <option value="retraction">Retratação de estudo</option>
            <option value="erratum">Errata / correção</option>
          </select>

          <select
            value={impactLevel}
            onChange={(e) =>
              setImpactLevel(e.target.value as MonitoringImpactLevel)
            }
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            {MONITORING_IMPACT_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                Impacto: {MONITORING_IMPACT_LABELS[lvl]}
              </option>
            ))}
          </select>

          <input
            required
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Título objetivo da atualização ou alerta *"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
          />

          <input
            type="url"
            value={externalUrl}
            onChange={(e) => setExternalUrl(e.target.value)}
            placeholder="URL oficial do comunicado / publicação (https://...)"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
          />
        </div>

        <textarea
          required
          rows={3}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Descreva o impacto clínico/regulatório detectado *"
          className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
        />

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
        >
          Abrir alerta de monitoramento
        </button>
      </form>

      {events.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Nenhum alerta de monitoramento científico aberto no momento.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {events.map((ev) => (
            <li
              key={ev.id}
              className="flex flex-wrap items-start justify-between gap-3 py-4 text-xs"
            >
              <div className="max-w-2xl space-y-1">
                <p className="font-mono text-[11px] uppercase text-[var(--color-text-muted)]">
                  {MONITORING_IMPACT_LABELS[ev.impactLevel]} ·{" "}
                  {MONITORING_EVENT_STATUS_LABELS[ev.status]} · {ev.eventType}
                </p>
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {ev.title}
                </p>
                <p className="text-[var(--color-text-secondary)]">{ev.summary}</p>
                {ev.impactedDiseaseIds.length > 0 && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    {ev.impactedDiseaseIds.length} capítulo(s) potencialmente
                    impactado(s)
                  </p>
                )}
              </div>

              {canResolve &&
                ev.status !== "resolved" &&
                ev.status !== "dismissed" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTransition(ev.id, "verified")}
                      className="rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-xs"
                    >
                      Verificar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleTransition(ev.id, "resolved")}
                      className="rounded bg-[var(--color-brand-primary)] px-2.5 py-1 text-xs text-[var(--color-brand-primary-foreground)]"
                    >
                      Resolver
                    </button>
                  </div>
                )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
