"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Archive,
  ExternalLink,
  History,
  Plus,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  SOURCE_ORGANIZATION_KIND_LABELS,
  SOURCE_ORGANIZATION_KINDS,
  SOURCE_SCOPE_LABELS,
  SOURCE_SCOPES,
  SOURCE_VERIFICATION_STATUS_LABELS,
  SOURCE_VERIFICATION_STATUSES,
  type SourceOrganizationKind,
  type SourceScope,
  type SourceVerificationStatus,
} from "@/services/evidence/constants";
import type {
  AdminOrganizationRegistryStats,
  AdminSourceOrganizationItem,
  VerificationLogHistoryItem,
} from "@/services/evidence/organization-registry-service";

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

export function OrganizationRegistryManager({
  organizations,
  specialties,
  stats,
  canManageLifecycle,
}: {
  readonly organizations: readonly AdminSourceOrganizationItem[];
  readonly specialties: readonly { id: string; slug: string; name: string }[];
  readonly stats: AdminOrganizationRegistryStats;
  readonly canManageLifecycle: boolean;
}) {
  const router = useRouter();

  // Filtros locais rapidos sobre o catalogo completo carregado
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [scopeFilter, setScopeFilter] = useState("");
  const [countryFilter, setCountryFilter] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showInactive, setShowInactive] = useState(true);

  // Formulario de cadastro / edicao
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [acronym, setAcronym] = useState("");
  const [kind, setKind] = useState<SourceOrganizationKind>("medical_society");
  const [scope, setScope] = useState<SourceScope>("international");
  const [countryCode, setCountryCode] = useState("");
  const [officialUrl, setOfficialUrl] = useState("");
  const [guidelinesUrl, setGuidelinesUrl] = useState("");
  const [issn, setIssn] = useState("");
  const [description, setDescription] = useState("");
  const [selectedSpecialtyIds, setSelectedSpecialtyIds] = useState<string[]>([]);

  // Acoes assincronas e historico
  const [busy, setBusy] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [historyOrgId, setHistoryOrgId] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<
    readonly VerificationLogHistoryItem[]
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const distinctCountries = useMemo(() => {
    const set = new Set<string>();
    for (const o of organizations) {
      if (o.countryCode) set.add(o.countryCode);
    }
    return Array.from(set).sort();
  }, [organizations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return organizations.filter((org) => {
      if (!showInactive && !org.isActive) return false;
      if (kindFilter && org.kind !== kindFilter) return false;
      if (scopeFilter && org.scope !== scopeFilter) return false;
      if (countryFilter && org.countryCode !== countryFilter) return false;
      if (specialtyFilter && !org.specialtyIds.includes(specialtyFilter))
        return false;
      if (statusFilter && org.verificationStatus !== statusFilter) return false;
      if (q) {
        const hay =
          `${org.name} ${org.acronym ?? ""} ${org.issn ?? ""} ${org.description ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    organizations,
    search,
    kindFilter,
    scopeFilter,
    countryFilter,
    specialtyFilter,
    statusFilter,
    showInactive,
  ]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setAcronym("");
    setKind("medical_society");
    setScope("international");
    setCountryCode("");
    setOfficialUrl("");
    setGuidelinesUrl("");
    setIssn("");
    setDescription("");
    setSelectedSpecialtyIds([]);
  }

  function startCreate() {
    resetForm();
    setFormOpen(true);
    setFeedback(null);
  }

  function startEdit(org: AdminSourceOrganizationItem) {
    setEditingId(org.id);
    setName(org.name);
    setAcronym(org.acronym ?? "");
    setKind(org.kind);
    setScope(org.scope);
    setCountryCode(org.countryCode ?? "");
    setOfficialUrl(org.officialUrl ?? "");
    setGuidelinesUrl(org.guidelinesUrl ?? "");
    setIssn(org.issn ?? "");
    setDescription(org.description ?? "");
    setSelectedSpecialtyIds([...org.specialtyIds]);
    setFormOpen(true);
    setFeedback(null);
  }

  function toggleSpecialtySelection(id: string) {
    setSelectedSpecialtyIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);

    try {
      const endpoint = editingId
        ? `/api/admin/organizations/${editingId}`
        : "/api/admin/organizations";
      const response = await fetch(endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          acronym: acronym || null,
          kind,
          scope,
          countryCode: countryCode || null,
          officialUrl: officialUrl || null,
          guidelinesUrl: guidelinesUrl || null,
          issn: issn || null,
          description: description || null,
          specialtyIds: selectedSpecialtyIds,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text:
            data?.message ??
            "Não foi possível salvar a organização científica.",
        });
        return;
      }

      setFeedback({
        kind: "ok",
        text: editingId
          ? "Organização científica atualizada com sucesso."
          : "Nova organização científica cadastrada como pendente de verificação documental.",
      });
      resetForm();
      setFormOpen(false);
      router.refresh();
    } catch {
      setFeedback({
        kind: "error",
        text: "Erro de comunicação ao salvar a organização.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(orgId: string) {
    setVerifyingId(orgId);
    setFeedback(null);
    try {
      const response = await fetch(
        `/api/admin/organizations/${orgId}/verify`,
        { method: "POST" },
      );
      const data = (await response.json().catch(() => null)) as {
        message?: string;
        verificationStatus?: SourceVerificationStatus;
        httpStatusCode?: number | null;
        notes?: string;
      } | null;

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Falha ao executar verificação documental.",
        });
        return;
      }

      setFeedback({
        kind: "ok",
        text: `Verificação documental gravada (${data?.verificationStatus ? SOURCE_VERIFICATION_STATUS_LABELS[data.verificationStatus] : "concluída"}${data?.httpStatusCode ? `, HTTP ${data.httpStatusCode}` : ""}): ${data?.notes ?? ""}`,
      });
      router.refresh();
    } catch {
      setFeedback({
        kind: "error",
        text: "Erro de comunicação ao verificar a URL institucional.",
      });
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleToggleActive(org: AdminSourceOrganizationItem) {
    setTogglingId(org.id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/admin/organizations/${org.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !org.isActive }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;

      if (!response.ok) {
        setFeedback({
          kind: "error",
          text:
            data?.message ??
            "Não foi possível alterar o status de ativação da organização.",
        });
        return;
      }

      setFeedback({
        kind: "ok",
        text: org.isActive
          ? "Organização desativada preservando integralmente seu histórico documental."
          : "Organização reativada no catálogo científico.",
      });
      router.refresh();
    } catch {
      setFeedback({
        kind: "error",
        text: "Erro de comunicação ao alterar o status da organização.",
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleToggleHistory(orgId: string) {
    if (historyOrgId === orgId) {
      setHistoryOrgId(null);
      setHistoryItems([]);
      return;
    }
    setHistoryOrgId(orgId);
    setHistoryLoading(true);
    try {
      const response = await fetch(`/api/admin/organizations/${orgId}/history`);
      const data = (await response.json().catch(() => null)) as {
        history?: VerificationLogHistoryItem[];
      } | null;
      setHistoryItems(data?.history ?? []);
    } catch {
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  }

  return (
    <section
      aria-labelledby="org-registry-heading"
      className="space-y-6 border-b border-[var(--color-border-subtle)] pb-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Catálogo institucional e bibliográfico
          </p>
          <h2
            id="org-registry-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
          >
            Organizações, Periódicos e Bases Científicas
          </h2>
        </div>

        <button
          type="button"
          onClick={() => (formOpen ? setFormOpen(false) : startCreate())}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {formOpen ? "Fechar formulário" : "Cadastrar organização / periódico"}
        </button>
      </div>

      {/* Indicadores reais do catalogo (sem percentuais inventados) */}
      <dl className="grid grid-cols-2 gap-4 border-y border-[var(--color-border-subtle)] py-4 text-xs sm:grid-cols-5">
        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Total cadastradas
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.totalOrganizations}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {stats.activeOrganizations} ativas · {stats.inactiveOrganizations}{" "}
            inativas
          </p>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Verificadas (HTTP 2xx/3xx)
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.verifiedOrganizations}
          </dd>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Pendentes / Em revisão
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.pendingOrInReviewOrganizations}
          </dd>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Falhas de verificação
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.failedOrganizations}
          </dd>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Especialidades (&lt; 3 fontes)
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.undercoveredSpecialties.length}
          </dd>
        </div>
      </dl>

      {stats.undercoveredSpecialties.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 border-l-2 border-amber-600 bg-amber-50/60 px-4 py-3 text-xs text-amber-950 dark:border-amber-400 dark:bg-amber-950/25 dark:text-amber-100"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Especialidades com cobertura reduzida (&lt; 3 fontes ativas):
            </p>
            <p className="mt-0.5">
              {stats.undercoveredSpecialties
                .map(
                  (sp) =>
                    `${sp.specialtyName} (${sp.activeOrganizationCount})`,
                )
                .join(" · ")}
            </p>
          </div>
        </div>
      )}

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

      {/* Formulario de cadastro / edicao de organizacao */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="max-w-4xl space-y-4 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[var(--color-brand-primary)]">
              {editingId
                ? "Editar organização / periódico / base"
                : "Cadastrar organização, periódico ou base científica"}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setFormOpen(false);
                }}
                className="text-xs text-[var(--color-text-secondary)] underline"
              >
                Cancelar edição
              </button>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium">Nome oficial *</span>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium">Sigla / Abreviação</span>
              <input
                type="text"
                value={acronym}
                onChange={(e) => setAcronym(e.target.value)}
                placeholder="Ex.: SBC, ESC, NEJM"
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium">Categoria *</span>
              <select
                value={kind}
                onChange={(e) =>
                  setKind(e.target.value as SourceOrganizationKind)
                }
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {SOURCE_ORGANIZATION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {SOURCE_ORGANIZATION_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium">Abrangência *</span>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as SourceScope)}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {SOURCE_SCOPES.map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_SCOPE_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-xs">
                <span className="font-medium">País (ISO-2)</span>
                <input
                  type="text"
                  maxLength={2}
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                  placeholder="BR"
                  className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs uppercase"
                />
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium">ISSN</span>
                <input
                  type="text"
                  value={issn}
                  onChange={(e) => setIssn(e.target.value)}
                  placeholder="0028-4793"
                  className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 font-mono text-xs"
                />
              </label>
            </div>

            <label className="space-y-1 text-xs sm:col-span-2 lg:col-span-1">
              <span className="font-medium">Site institucional oficial</span>
              <input
                type="url"
                value={officialUrl}
                onChange={(e) => setOfficialUrl(e.target.value)}
                placeholder="https://..."
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </label>

            <label className="space-y-1 text-xs sm:col-span-2">
              <span className="font-medium">
                URL oficial de diretrizes / publicações
              </span>
              <input
                type="url"
                value={guidelinesUrl}
                onChange={(e) => setGuidelinesUrl(e.target.value)}
                placeholder="https://.../diretrizes"
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </label>

            <label className="space-y-1 text-xs sm:col-span-2 lg:col-span-3">
              <span className="font-medium">Descrição institucional</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
              />
            </label>
          </div>

          <fieldset className="space-y-1.5">
            <legend className="text-xs font-medium text-[var(--color-text-primary)]">
              Especialidades relacionadas ({selectedSpecialtyIds.length}{" "}
              selecionadas)
            </legend>
            <div className="grid max-h-36 grid-cols-2 gap-1.5 overflow-y-auto rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] p-2.5 text-[11px] sm:grid-cols-3 lg:grid-cols-4">
              {specialties.map((sp) => (
                <label
                  key={sp.id}
                  className="flex cursor-pointer items-center gap-1.5"
                >
                  <input
                    type="checkbox"
                    checked={selectedSpecialtyIds.includes(sp.id)}
                    onChange={() => toggleSpecialtySelection(sp.id)}
                  />
                  <span className="truncate">{sp.name}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
          >
            {editingId ? "Salvar alterações" : "Cadastrar organização"}
          </button>
        </form>
      )}

      {/* Filtros administrativos */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar nome, sigla ou ISSN..."
          aria-label="Pesquisar organizações científicas"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs lg:col-span-2"
        />

        <select
          value={specialtyFilter}
          onChange={(e) => setSpecialtyFilter(e.target.value)}
          aria-label="Filtrar organizações por especialidade"
          className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
        >
          <option value="">Todas as especialidades ({specialties.length})</option>
          {specialties.map((sp) => (
            <option key={sp.id} value={sp.id}>
              {sp.name}
            </option>
          ))}
        </select>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          aria-label="Filtrar organizações por categoria"
          className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
        >
          <option value="">Todas as categorias</option>
          {SOURCE_ORGANIZATION_KINDS.map((k) => (
            <option key={k} value={k}>
              {SOURCE_ORGANIZATION_KIND_LABELS[k]}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filtrar organizações por verificação"
          className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
        >
          <option value="">Todos os estados documentais</option>
          {SOURCE_VERIFICATION_STATUSES.map((st) => (
            <option key={st} value={st}>
              {SOURCE_VERIFICATION_STATUS_LABELS[st]}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            aria-label="Filtrar organizações por país"
            className="h-9 flex-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2 text-xs"
          >
            <option value="">País</option>
            {distinctCountries.map((cc) => (
              <option key={cc} value={cc}>
                {cc}
              </option>
            ))}
          </select>

          <select
            value={scopeFilter}
            onChange={(e) => setScopeFilter(e.target.value)}
            aria-label="Filtrar organizações por abrangência"
            className="h-9 flex-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2 text-xs"
          >
            <option value="">Escopo</option>
            {SOURCE_SCOPES.map((sc) => (
              <option key={sc} value={sc}>
                {SOURCE_SCOPE_LABELS[sc]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--color-text-muted)]">
        <p className="tabular-clinical">
          Exibindo <strong className="text-[var(--color-text-primary)]">{filtered.length}</strong> de{" "}
          {organizations.length} organizações cadastradas.
        </p>
        <label className="inline-flex cursor-pointer items-center gap-1.5">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
          />
          <span>Exibir organizações desativadas</span>
        </label>
      </div>

      {/* Lista de organizacoes */}
      {filtered.length === 0 ? (
        <p className="text-xs text-[var(--color-text-muted)]">
          Nenhuma organização corresponde aos filtros aplicados.
        </p>
      ) : (
        <div className="max-h-[540px] divide-y divide-[var(--color-border-subtle)] overflow-y-auto border-y border-[var(--color-border-subtle)]">
          {filtered.map((org) => {
            const verifiedDate = formatDatePtBr(org.lastVerifiedAt);
            const isHistoryOpen = historyOrgId === org.id;

            return (
              <article
                key={org.id}
                className={`space-y-2 py-3.5 text-xs ${!org.isActive ? "opacity-65" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <p className="font-semibold text-[var(--color-text-primary)]">
                        {org.acronym ? `${org.acronym} — ${org.name}` : org.name}
                      </p>
                      {!org.isActive && (
                        <span className="font-mono text-[10px] font-semibold tracking-wider text-amber-800 uppercase dark:text-amber-300">
                          [Desativada]
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-[var(--color-text-secondary)]">
                      {SOURCE_ORGANIZATION_KIND_LABELS[org.kind]} ·{" "}
                      {SOURCE_SCOPE_LABELS[org.scope]}
                      {org.countryCode ? ` (${org.countryCode})` : ""}
                      {org.issn ? ` · ISSN ${org.issn}` : ""}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                      <span>
                        Status:{" "}
                        <strong className="font-medium text-[var(--color-text-secondary)]">
                          {SOURCE_VERIFICATION_STATUS_LABELS[org.verificationStatus]}
                        </strong>
                        {org.httpStatusCode ? ` (HTTP ${org.httpStatusCode})` : ""}
                      </span>
                      {verifiedDate && (
                        <span className="tabular-clinical">
                          Última verificação: {verifiedDate}
                        </span>
                      )}
                      {org.officialUrl && (
                        <a
                          href={org.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
                        >
                          Site oficial
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                      {org.guidelinesUrl && (
                        <a
                          href={org.guidelinesUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] hover:underline"
                        >
                          Diretrizes
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </div>

                    {org.specialtyNames.length > 0 && (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        Especialidades: {org.specialtyNames.join(" · ")}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={verifyingId === org.id}
                      onClick={() => handleVerify(org.id)}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[var(--color-border-strong)] px-2.5 text-[11px] font-medium hover:bg-[var(--color-surface-subtle)] disabled:opacity-60"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {verifyingId === org.id ? "Verificando..." : "Verificar URL"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleHistory(org.id)}
                      className="inline-flex h-8 items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2 text-[11px] hover:bg-[var(--color-surface-subtle)]"
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                      Histórico
                    </button>

                    {canManageLifecycle && (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(org)}
                          className="inline-flex h-8 items-center rounded border border-[var(--color-border-subtle)] px-2.5 text-[11px] hover:bg-[var(--color-surface-subtle)]"
                        >
                          Editar
                        </button>

                        <button
                          type="button"
                          disabled={togglingId === org.id}
                          onClick={() => handleToggleActive(org)}
                          className="inline-flex h-8 items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2 text-[11px] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-60"
                        >
                          {org.isActive ? (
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
                      </>
                    )}
                  </div>
                </div>

                {isHistoryOpen && (
                  <div className="border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-3.5 py-2.5 text-[11px]">
                    <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                      Histórico imutável de verificações documentais
                    </p>
                    {historyLoading ? (
                      <p className="mt-1 text-[var(--color-text-muted)]">
                        Carregando histórico...
                      </p>
                    ) : historyItems.length === 0 ? (
                      <p className="mt-1 text-[var(--color-text-muted)]">
                        Nenhuma verificação documental registrada ainda.
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-1">
                        {historyItems.map((h) => (
                          <li
                            key={h.id}
                            className="text-[var(--color-text-secondary)]"
                          >
                            <span className="tabular-clinical font-mono text-[var(--color-text-muted)]">
                              {h.verifiedAt.slice(0, 16).replace("T", " ")} UTC
                            </span>{" "}
                            ·{" "}
                            <strong>
                              {SOURCE_VERIFICATION_STATUS_LABELS[h.newStatus]}
                            </strong>
                            {h.httpStatusCode ? ` (HTTP ${h.httpStatusCode})` : ""}{" "}
                            · {h.verificationMethod}
                            {h.notes ? ` — ${h.notes}` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
