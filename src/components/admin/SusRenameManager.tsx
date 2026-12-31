"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { SUS_COMPONENT_LABELS } from "@/services/evidence/constants";
import type { RenameCatalogItem } from "@/services/evidence/evidence-service";

export function SusRenameManager({
  entries,
  canVerify,
}: {
  readonly entries: readonly RenameCatalogItem[];
  readonly canVerify: boolean;
}) {
  const router = useRouter();
  const [activeIngredient, setActiveIngredient] = useState("");
  const [presentation, setPresentation] = useState("");
  const [concentration, setConcentration] = useState("");
  const [pharmaceuticalForm, setPharmaceuticalForm] = useState("");
  const [financingComponent, setFinancingComponent] = useState(
    "cbaf_atencao_basica",
  );
  const [pcdtReference, setPcdtReference] = useState("");
  const [renameVersion, setRenameVersion] = useState("RENAME 2024");
  const [plannedIndication, setPlannedIndication] = useState("");
  const [dispensingRestrictions, setDispensingRestrictions] = useState("");
  const [verifyNow, setVerifyNow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/sus/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activeIngredient,
          presentation,
          concentration: concentration || null,
          pharmaceuticalForm,
          financingComponent,
          pcdtReference: pcdtReference || null,
          renameVersion,
          plannedIndication: plannedIndication || null,
          dispensingRestrictions: dispensingRestrictions || null,
          verificationStatus:
            canVerify && verifyNow ? "verified" : "pending_verification",
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Falha ao registrar entrada RENAME.",
        });
        return;
      }
      setActiveIngredient("");
      setPresentation("");
      setConcentration("");
      setPharmaceuticalForm("");
      setPcdtReference("");
      setPlannedIndication("");
      setDispensingRestrictions("");
      setFeedback({ kind: "ok", text: "Entrada RENAME registrada com sucesso." });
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
        onSubmit={handleSubmit}
        className="max-w-3xl space-y-3 border-b border-[var(--color-border-subtle)] pb-6"
      >
        <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
          Cadastrar item estruturado da RENAME (sem presumir disponibilidade local)
        </h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            required
            type="text"
            value={activeIngredient}
            onChange={(e) => setActiveIngredient(e.target.value)}
            placeholder="Princípio ativo (DCB) *"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
          <input
            required
            type="text"
            value={presentation}
            onChange={(e) => setPresentation(e.target.value)}
            placeholder="Apresentação oficial *"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
          <input
            type="text"
            value={concentration}
            onChange={(e) => setConcentration(e.target.value)}
            placeholder="Concentração (ex.: 50 mg)"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
          />
          <input
            required
            type="text"
            value={pharmaceuticalForm}
            onChange={(e) => setPharmaceuticalForm(e.target.value)}
            placeholder="Forma farmacêutica (ex.: comprimido) *"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
          <select
            value={financingComponent}
            onChange={(e) => setFinancingComponent(e.target.value)}
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            {Object.entries(SUS_COMPONENT_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <input
            required
            type="text"
            value={renameVersion}
            onChange={(e) => setRenameVersion(e.target.value)}
            placeholder="Edição RENAME (ex.: RENAME 2024) *"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
          <input
            type="text"
            value={pcdtReference}
            onChange={(e) => setPcdtReference(e.target.value)}
            placeholder="PCDT correspondente (quando CEAF)"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
          />
          <input
            type="text"
            value={plannedIndication}
            onChange={(e) => setPlannedIndication(e.target.value)}
            placeholder="Indicação prevista"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
          <input
            type="text"
            value={dispensingRestrictions}
            onChange={(e) => setDispensingRestrictions(e.target.value)}
            placeholder="Critérios / restrições de dispensação"
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
        </div>

        {canVerify && (
          <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={verifyNow}
              onChange={(e) => setVerifyNow(e.target.checked)}
            />
            Marcar como conferido contra publicação oficial da RENAME
          </label>
        )}

        <div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
          >
            Salvar entrada RENAME
          </button>
        </div>
      </form>

      {entries.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Nenhuma entrada RENAME cadastrada ainda. Cadastre apenas itens
          conferidos diretamente na publicação oficial vigente do Ministério da
          Saúde.
        </p>
      ) : (
        <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                <th className="px-3 py-2 font-semibold">Princípio ativo</th>
                <th className="px-3 py-2 font-semibold">Apresentação</th>
                <th className="px-3 py-2 font-semibold">Componente SUS</th>
                <th className="px-3 py-2 font-semibold">Edição / PCDT</th>
                <th className="px-3 py-2 font-semibold">Verificação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {entries.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2.5 font-semibold text-[var(--color-text-primary)]">
                    {item.activeIngredient}
                  </td>
                  <td className="px-3 py-2.5 text-[var(--color-text-secondary)]">
                    {item.presentation} ({item.pharmaceuticalForm})
                  </td>
                  <td className="px-3 py-2.5 text-[var(--color-text-secondary)]">
                    {SUS_COMPONENT_LABELS[item.financingComponent] ??
                      item.financingComponent}
                  </td>
                  <td className="px-3 py-2.5 text-[var(--color-text-muted)]">
                    {item.renameVersion}
                    {item.pcdtReference ? ` · ${item.pcdtReference}` : ""}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">
                    {item.verificationStatus}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
