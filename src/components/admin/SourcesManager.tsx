"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, ExternalLink, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import type { AdminSourceItem } from "@/services/admin";
import { SOURCE_VERIFICATION_STATUS_LABELS } from "@/services/evidence/constants";
import {
  SOURCE_TYPE_LABELS,
  SOURCE_TYPES,
  type ClinicalSourceType,
} from "@/services/library/snapshot";

export function SourcesManager({
  sources,
  canManageLifecycle = false,
}: {
  readonly sources: readonly AdminSourceItem[];
  readonly canManageLifecycle?: boolean;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [institution, setInstitution] = useState("");
  const [authors, setAuthors] = useState("");
  const [doi, setDoi] = useState("");
  const [sourceType, setSourceType] =
    useState<ClinicalSourceType>("clinical_guideline");
  const [publicationYear, setPublicationYear] = useState(
    new Date().getUTCFullYear(),
  );
  const [versionLabel, setVersionLabel] = useState("");
  const [url, setUrl] = useState("");
  const [licenseNote, setLicenseNote] = useState("");
  const [accessedAt, setAccessedAt] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [busy, setBusy] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleToggleSourceActive(src: AdminSourceItem) {
    setTogglingId(src.id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/sources/${src.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !src.isActive }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text:
            data?.message ??
            "Não foi possível alterar o status de ativação da referência.",
        });
        return;
      }

      setFeedback({
        kind: "ok",
        text: src.isActive
          ? "Referência desativada preservando todo o histórico documental e snapshots publicados."
          : "Referência reativada na biblioteca de fontes.",
      });
      router.refresh();
    } catch {
      setFeedback({
        kind: "error",
        text: "Erro de comunicação ao alterar o status da referência.",
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleVerifySource(sourceId: string) {
    setVerifyingId(sourceId);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/sources/${sourceId}/verify`, {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        verificationStatus?: string;
        httpStatusCode?: number | null;
        notes?: string;
        monitoringAlertCreated?: boolean;
      } | null;

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Não foi possível verificar a fonte científica.",
        });
        return;
      }

      const alertSuffix = data?.monitoringAlertCreated
        ? " Alerta aberto no painel de monitoramento."
        : "";
      setFeedback({
        kind: "ok",
        text: `Verificação documental registrada (${data?.verificationStatus ?? "concluída"}${data?.httpStatusCode ? `, HTTP ${data.httpStatusCode}` : ""}): ${data?.notes ?? ""}${alertSuffix}`,
      });
      router.refresh();
    } catch {
      setFeedback({
        kind: "error",
        text: "Erro de comunicação ao verificar a fonte científica.",
      });
    } finally {
      setVerifyingId(null);
    }
  }

  function startEdit(src: AdminSourceItem) {
    setEditingId(src.id);
    setTitle(src.title);
    setInstitution(src.institution);
    setAuthors(src.authors ?? "");
    setDoi(src.doi ?? "");
    setSourceType(src.sourceType);
    setPublicationYear(src.publicationYear);
    setVersionLabel(src.versionLabel ?? "");
    setUrl(src.url ?? "");
    setLicenseNote(src.licenseOrCopyrightNote ?? "");
    setAccessedAt(src.accessedAt.slice(0, 10));
    setFeedback(null);
  }

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setInstitution("");
    setAuthors("");
    setDoi("");
    setSourceType("clinical_guideline");
    setPublicationYear(new Date().getUTCFullYear());
    setVersionLabel("");
    setUrl("");
    setLicenseNote("");
    setAccessedAt(new Date().toISOString().slice(0, 10));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);

    try {
      const targetUrl = editingId
        ? `/api/admin/sources/${editingId}`
        : "/api/admin/sources";
      const response = await fetch(targetUrl, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          institution,
          authors: authors || null,
          doi: doi || null,
          sourceType,
          publicationYear: Number(publicationYear),
          versionLabel: versionLabel || null,
          url: url || null,
          licenseOrCopyrightNote: licenseNote || null,
          accessedAt: new Date(`${accessedAt}T12:00:00Z`).toISOString(),
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Não foi possível salvar a referência.",
        });
        return;
      }

      setFeedback({
        kind: "ok",
        text: editingId
          ? "Referência científica atualizada."
          : "Nova referência científica cadastrada.",
      });
      resetForm();
      router.refresh();
    } catch {
      setFeedback({ kind: "error", text: "Erro de comunicação com o servidor." });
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

      {/* Formulario de cadastro / edicao conforme SOURCE_POLICY.md */}
      <form
        onSubmit={handleSubmit}
        className="max-w-3xl space-y-4 border-b border-[var(--color-border-subtle)] pb-6"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
            {editingId
              ? "Editar referência selecionada"
              : "Cadastrar nova referência científica"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[var(--color-text-secondary)] underline"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <p className="text-[11px] text-[var(--color-text-muted)]">
          Política de fontes: informe identificação verificável completa (ao
          menos URL oficial, DOI, edição/versão ou autores). Nunca cadastre
          referências inventadas nem copie conteúdo protegido sem autorização.
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs sm:col-span-2">
            <span className="font-medium">Título oficial do documento *</span>
            <input
              required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium">Instituição / Sociedade *</span>
            <input
              required
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium">Autores</span>
            <input
              type="text"
              value={authors}
              onChange={(e) => setAuthors(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium">Tipo de fonte *</span>
            <select
              value={sourceType}
              onChange={(e) =>
                setSourceType(e.target.value as ClinicalSourceType)
              }
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
            >
              {SOURCE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {SOURCE_TYPE_LABELS[st]}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium">Ano *</span>
              <input
                required
                type="number"
                min={1900}
                max={2100}
                value={publicationYear}
                onChange={(e) => setPublicationYear(Number(e.target.value))}
                className="tabular-clinical h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium">Data de consulta *</span>
              <input
                required
                type="date"
                value={accessedAt}
                onChange={(e) => setAccessedAt(e.target.value)}
                className="tabular-clinical h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 font-mono text-xs"
              />
            </label>
          </div>

          <label className="space-y-1 text-xs">
            <span className="font-medium">DOI</span>
            <input
              type="text"
              value={doi}
              onChange={(e) => setDoi(e.target.value)}
              placeholder="10.1000/..."
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium">URL oficial</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium">Versão / Edição</span>
            <input
              type="text"
              value={versionLabel}
              onChange={(e) => setVersionLabel(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium">Nota de licença / direitos</span>
            <input
              type="text"
              value={licenseNote}
              onChange={(e) => setLicenseNote(e.target.value)}
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
            />
          </label>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {editingId ? "Salvar alterações da fonte" : "Cadastrar referência"}
        </button>
      </form>

      {/* Lista de fontes cadastradas */}
      {sources.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Nenhuma fonte científica cadastrada ainda.
        </p>
      ) : (
        <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {sources.map((src) => (
            <article
              key={src.id}
              className={`flex flex-wrap items-start justify-between gap-3 py-3.5 text-xs ${!src.isActive ? "opacity-65" : ""}`}
            >
              <div className="max-w-2xl space-y-1">
                <p className="font-semibold text-[var(--color-text-primary)]">
                  {src.title}
                  {!src.isActive && (
                    <span className="ml-2 font-mono text-[10px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-300">
                      [Desativada]
                    </span>
                  )}
                </p>
                <p className="text-[var(--color-text-secondary)]">
                  {src.institution} · {src.publicationYear} ·{" "}
                  {SOURCE_TYPE_LABELS[src.sourceType]}
                  {src.authors ? ` · ${src.authors}` : ""}
                  {src.versionLabel ? ` · ${src.versionLabel}` : ""}
                </p>
                <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--color-text-muted)]">
                  <span>
                    Status:{" "}
                    {SOURCE_VERIFICATION_STATUS_LABELS[src.verificationStatus]}
                  </span>
                  {src.lastVerifiedAt && (
                    <span className="tabular-clinical">
                      Última verificação: {src.lastVerifiedAt.slice(0, 10)}
                    </span>
                  )}
                  {src.doi && <span className="font-mono">DOI: {src.doi}</span>}
                  <span>Consultada em {src.accessedAt.slice(0, 10)}</span>
                  {src.url && (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                    >
                      Abrir link
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={verifyingId === src.id}
                  onClick={() => handleVerifySource(src.id)}
                  className="inline-flex h-8 items-center gap-1 rounded border border-[var(--color-border-strong)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-60"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {verifyingId === src.id
                    ? "Verificando..."
                    : "Verificar URL / DOI"}
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(src)}
                  className="inline-flex h-8 items-center rounded border border-[var(--color-border-subtle)] px-2.5 text-xs font-medium hover:bg-[var(--color-surface-subtle)]"
                >
                  Editar
                </button>
                {canManageLifecycle && (
                  <button
                    type="button"
                    disabled={togglingId === src.id}
                    onClick={() => handleToggleSourceActive(src)}
                    className="inline-flex h-8 items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2.5 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-60"
                  >
                    {src.isActive ? (
                      <>
                        <Archive className="h-3 w-3" aria-hidden="true" />
                        Desativar
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Reativar
                      </>
                    )}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
