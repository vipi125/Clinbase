"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type { AuthenticatedActorRole } from "@/db/actor";

const ROLE_OPTIONS: Array<{
  readonly value: AuthenticatedActorRole;
  readonly label: string;
}> = [
  { value: "reader", label: "Leitor (reader)" },
  { value: "editor", label: "Editor clínico (editor)" },
  { value: "clinical_reviewer", label: "Revisor clínico (clinical_reviewer)" },
  { value: "admin", label: "Administrador (admin)" },
];

export function UserRoleEditor({
  userId,
  currentRole,
}: {
  readonly userId: string;
  readonly currentRole: AuthenticatedActorRole;
}) {
  const router = useRouter();
  const [role, setRole] = useState<AuthenticatedActorRole>(currentRole);
  const [justification, setJustification] = useState("");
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
      const response = await fetch(`/api/admin/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, justification }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text:
            data?.message ??
            "Não foi possível atualizar o papel deste usuário.",
        });
        return;
      }

      setJustification("");
      setFeedback({
        kind: "ok",
        text: "Papel atualizado e registrado na trilha de auditoria.",
      });
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "Erro de comunicação com o servidor." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-xl space-y-3">
      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`border-l-2 px-3.5 py-2.5 text-xs ${
            feedback.kind === "error"
              ? "border-red-600 bg-red-50/70 text-red-900 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100"
              : "border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] text-[var(--color-text-primary)]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="font-medium">Papel de acesso</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as AuthenticatedActorRole)}
            className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            {ROLE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium">Justificativa obrigatória *</span>
          <input
            required
            minLength={5}
            type="text"
            value={justification}
            onChange={(e) => setJustification(e.target.value)}
            placeholder="Ex.: Integração à equipe de revisão clínica"
            className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={busy || role === currentRole}
        className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-50"
      >
        {busy ? "Atualizando..." : "Salvar alteração de papel"}
      </button>
    </form>
  );
}
