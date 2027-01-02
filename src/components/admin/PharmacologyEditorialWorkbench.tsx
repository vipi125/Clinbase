"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Filter,
  Info,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import type { AuthenticatedActorRole } from "@/db/actor";
import type {
  PharmacologyDosageEditorialItem,
  PharmacologyEditorialDashboardData,
  PharmacologyInteractionEditorialItem,
} from "@/services/admin/pharmacology-editorial-service";

type ActiveTab =
  | "monographs"
  | "dosages"
  | "interactions"
  | "sources"
  | "pendings";

const WORKFLOW_STAGE_LABELS: Readonly<Record<string, string>> = {
  draft: "Rascunho (não público)",
  in_review: "Em revisão clínica",
  changes_requested: "Devolvido para correção",
  approved: "Aprovado (aguardando publicação)",
  published: "Publicado (snapshot imutável)",
  superseded: "Rejeitado / substituído",
};

const IDENTITY_LABELS: Readonly<Record<string, string>> = {
  official_dcb_confirmed: "DCB oficial confirmada",
  official_rename_name: "Denominação RENAME (sem DCB consolidada)",
  official_anvisa_name: "Denominação ANVISA (sem DCB consolidada)",
  documentary_match: "Correspondência documental",
  probable_match: "Correspondência provável",
  unverified: "Não verificada",
  conflicting: "Conflitante (bloqueio)",
};

const DOSAGE_STATUS_LABELS: Readonly<Record<string, string>> = {
  unreviewed: "Rejeitada / Não revisada",
  draft_extracted: "Rascunho extraído (pendente)",
  clinically_reviewed: "Revisada clinicamente",
};

const INTERACTION_SEVERITY_LABELS: Readonly<Record<string, string>> = {
  contraindicated: "Contraindicada",
  major: "Grave (Major)",
  moderate: "Moderada",
  minor: "Leve",
};

const INTERACTION_STATUS_LABELS: Readonly<Record<string, string>> = {
  draft: "Rascunho (não pública)",
  in_review: "Em revisão clínica",
  approved: "Aprovada (aguardando publicação)",
  published: "Publicada",
};

export interface PharmacologyEditorialWorkbenchProps {
  readonly initialData: PharmacologyEditorialDashboardData;
  readonly actorRole: AuthenticatedActorRole;
}

export function PharmacologyEditorialWorkbench({
  initialData,
  actorRole,
}: PharmacologyEditorialWorkbenchProps) {
  const [data, setData] =
    useState<PharmacologyEditorialDashboardData>(initialData);
  const [activeTab, setActiveTab] = useState<ActiveTab>("monographs");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [specialtyFilter, setSpecialtyFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [pendingFilter, setPendingFilter] = useState<"all" | "yes" | "no">(
    "all",
  );
  const [reviewedAfter, setReviewedAfter] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    message: string;
  } | null>(null);

  // Estado da revisão inline de posologia (F-07)
  const [activeDosageId, setActiveDosageId] = useState<string | null>(null);
  const [dosageSourceId, setDosageSourceId] = useState("");
  const [dosageLocation, setDosageLocation] = useState("");
  const [dosageJustification, setDosageJustification] = useState("");
  const [dosageCorrespConfirmed, setDosageCorrespConfirmed] = useState(false);
  const [dosageSubmitting, setDosageSubmitting] = useState(false);

  // Estado da revisão inline de interação
  const [activeInteractionId, setActiveInteractionId] = useState<string | null>(
    null,
  );
  const [interSourceId, setInterSourceId] = useState("");
  const [interLocation, setInterLocation] = useState("");
  const [interJustification, setInterJustification] = useState("");
  const [interCorrespConfirmed, setInterCorrespConfirmed] = useState(false);
  const [interSubmitting, setInterSubmitting] = useState(false);

  const canReview = actorRole === "clinical_reviewer" || actorRole === "admin";

  async function reloadDashboard() {
    setRefreshing(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/medications", {
        cache: "no-store",
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {
          message?: string;
        };
        setFeedback({
          type: "error",
          message: err.message ?? "Não foi possível recarregar o painel.",
        });
        return;
      }
      const next = (await res.json()) as PharmacologyEditorialDashboardData;
      setData(next);
    } catch {
      setFeedback({
        type: "error",
        message: "Erro de comunicação ao atualizar dados do servidor.",
      });
    } finally {
      setRefreshing(false);
    }
  }

  const normalizedSearch = search
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  const filteredMonographs = useMemo(() => {
    const afterMs = reviewedAfter ? Date.parse(reviewedAfter) : NaN;
    return data.monographs.filter((m) => {
      if (statusFilter !== "all") {
        if (statusFilter === "approved" && m.monographWorkflowStage !== "approved")
          return false;
        if (
          statusFilter === "changes_requested" &&
          m.monographWorkflowStage !== "changes_requested"
        )
          return false;
        if (
          statusFilter === "rejected" &&
          m.editorialStatus !== "archived" &&
          m.monographWorkflowStage !== "superseded"
        )
          return false;
        if (
          !["approved", "changes_requested", "rejected"].includes(
            statusFilter,
          ) &&
          m.editorialStatus !== statusFilter
        )
          return false;
      }
      if (classFilter !== "all" && m.pharmacologicalClass !== classFilter) {
        return false;
      }
      if (
        specialtyFilter !== "all" &&
        !m.primarySpecialtySlugs.includes(specialtyFilter)
      ) {
        return false;
      }
      if (pendingFilter === "yes" && !m.hasPending) return false;
      if (pendingFilter === "no" && m.hasPending) return false;
      if (!Number.isNaN(afterMs)) {
        if (!m.lastReviewedAt || Date.parse(m.lastReviewedAt) < afterMs) {
          return false;
        }
      }
      if (normalizedSearch) {
        const hay = `${m.genericName} ${m.slug} ${m.activeIngredientName ?? ""} ${m.pharmacologicalClass}`
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase();
        if (!hay.includes(normalizedSearch)) return false;
      }
      return true;
    });
  }, [
    data.monographs,
    statusFilter,
    classFilter,
    specialtyFilter,
    pendingFilter,
    reviewedAfter,
    normalizedSearch,
  ]);

  const filteredDosages = useMemo(() => {
    return [...data.dosages]
      .filter((d) => {
        if (sourceFilter === "missing" && d.sourceId !== null) return false;
        if (
          sourceFilter !== "all" &&
          sourceFilter !== "missing" &&
          d.sourceId !== sourceFilter
        ) {
          return false;
        }
        if (
          pendingFilter === "yes" &&
          d.clinicalReviewStatus === "clinically_reviewed" &&
          !d.isF07Pending
        ) {
          return false;
        }
        if (
          pendingFilter === "no" &&
          (d.clinicalReviewStatus !== "clinically_reviewed" || d.isF07Pending)
        ) {
          return false;
        }
        if (normalizedSearch) {
          const hay = `${d.medicationName} ${d.indicationContext} ${d.schemeTitle ?? ""} ${d.sourceTitle ?? ""}`
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
          if (!hay.includes(normalizedSearch)) return false;
        }
        return true;
      })
      .sort((a, b) => Number(b.isF07Pending) - Number(a.isF07Pending));
  }, [data.dosages, sourceFilter, pendingFilter, normalizedSearch]);

  const filteredInteractions = useMemo(() => {
    return [...data.interactions]
      .filter((i) => {
        if (sourceFilter === "missing" && i.sourceId !== null) return false;
        if (
          sourceFilter !== "all" &&
          sourceFilter !== "missing" &&
          i.sourceId !== sourceFilter
        ) {
          return false;
        }
        if (pendingFilter === "yes" && !i.hasPending) return false;
        if (pendingFilter === "no" && i.hasPending) return false;
        if (normalizedSearch) {
          const hay = `${i.medicationAName} ${i.interactingSubstanceName} ${i.activeIngredientBName ?? ""} ${i.clinicalEffect}`
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase();
          if (!hay.includes(normalizedSearch)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Number(b.isAceInhibitorArniWashoutRule) -
          Number(a.isAceInhibitorArniWashoutRule),
      );
  }, [data.interactions, sourceFilter, pendingFilter, normalizedSearch]);

  function openDosageReview(d: PharmacologyDosageEditorialItem) {
    setActiveDosageId(d.id);
    setDosageSourceId(d.sourceId ?? "");
    setDosageLocation(d.sourceLocation ?? "");
    setDosageJustification("");
    setDosageCorrespConfirmed(false);
    setFeedback(null);
  }

  async function submitDosageAction(
    d: PharmacologyDosageEditorialItem,
    action:
      | "confirm_source"
      | "replace_source"
      | "keep_pending"
      | "reject"
      | "request_re_review",
  ) {
    setDosageSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/medications/dosages/${d.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          sourceId: dosageSourceId || null,
          sourceLocation: dosageLocation || null,
          justification: dosageJustification,
          correspondenceConfirmed: dosageCorrespConfirmed,
          expectedClinicalReviewStatus: d.clinicalReviewStatus,
          expectedSourceId: d.sourceId,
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
            "A ação de revisão posológica foi rejeitada pelo servidor.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        message: `Decisão posológica registrada com auditoria (Revisão ${payload.reviewId?.slice(0, 8) ?? ""}).`,
      });
      setActiveDosageId(null);
      await reloadDashboard();
    } catch {
      setFeedback({
        type: "error",
        message: "Falha de rede ao enviar revisão posológica.",
      });
    } finally {
      setDosageSubmitting(false);
    }
  }

  function openInteractionReview(inter: PharmacologyInteractionEditorialItem) {
    setActiveInteractionId(inter.id);
    setInterSourceId(inter.sourceId ?? "");
    setInterLocation(inter.sourceLocation ?? "");
    setInterJustification("");
    setInterCorrespConfirmed(false);
    setFeedback(null);
  }

  async function submitInteractionAction(
    inter: PharmacologyInteractionEditorialItem,
    action:
      | "save_association"
      | "submit_review"
      | "approve"
      | "request_changes"
      | "reject"
      | "publish",
  ) {
    setInterSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/medications/interactions/${inter.id}/review`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            expectedUpdatedAt: inter.updatedAt,
            sourceId: interSourceId || null,
            sourceLocation: interLocation || null,
            justification: interJustification,
            correspondenceConfirmed: interCorrespConfirmed,
          }),
        },
      );
      const payload = (await res.json().catch(() => ({}))) as {
        message?: string;
        reviewId?: string;
      };
      if (!res.ok) {
        setFeedback({
          type: "error",
          message:
            payload.message ??
            "A ação de revisão de interação foi bloqueada pela governança editorial.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        message: `Decisão de interação registrada com auditoria (Revisão ${payload.reviewId?.slice(0, 8) ?? ""}).`,
      });
      setActiveInteractionId(null);
      await reloadDashboard();
    } catch {
      setFeedback({
        type: "error",
        message: "Falha de rede ao enviar revisão de interação.",
      });
    } finally {
      setInterSubmitting(false);
    }
  }

  const m = data.metrics;

  const kpis: readonly {
    readonly label: string;
    readonly value: number;
    readonly hint: string;
    readonly alert?: boolean;
    readonly href?: string;
    readonly onClickTab?: ActiveTab;
  }[] = [
    {
      label: "Monografias (total)",
      value: m.totalMonographs,
      hint: `${m.draftMonographs} rascunho · ${m.inReviewMonographs} em revisão · ${m.approvedMonographs} aprovadas · ${m.publishedMonographs} publicadas · ${m.rejectedMonographs} rejeitadas`,
      onClickTab: "monographs",
    },
    {
      label: "Posologias pendentes",
      value: m.pendingDosages,
      hint:
        m.f07UnlinkedDosages > 0
          ? `${m.f07UnlinkedDosages} sem fonte primária (F-07)`
          : "Todas com vínculo documental",
      alert: m.f07UnlinkedDosages > 0,
      onClickTab: "dosages",
    },
    {
      label: "Interações pendentes",
      value: m.pendingInteractions,
      hint: "Rascunhos / em revisão não expostos ao público",
      onClickTab: "interactions",
    },
    {
      label: "Fontes incompletas",
      value: m.incompleteSourcesCount,
      hint: "Monografias, posologias ou interações sem fonte válida",
      alert: m.incompleteSourcesCount > 0,
      onClickTab: "sources",
    },
    {
      label: "Registros em quarentena",
      value: m.quarantinedCount,
      hint: "Bloqueados por FORCE RLS em /admin/sus",
      alert: m.quarantinedCount > 0,
      href: "/admin/sus",
    },
    {
      label: "Pendências críticas",
      value: m.criticalSafetyPendingsCount,
      hint: "Bloqueios de segurança editorial antes de publicar",
      alert: m.criticalSafetyPendingsCount > 0,
      onClickTab: "pendings",
    },
  ];

  return (
    <div className="space-y-8">
      {/* Cabeçalho editorial */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-brand-accent)] uppercase">
            Painel Editorial de Farmacologia
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
            Revisão de Monografias, Posologias e Interações
          </h1>
          <p className="max-w-3xl text-sm text-[var(--color-text-secondary)]">
            Registros em rascunho ou revisão clínica permanecem invisíveis ao
            público por FORCE RLS. Toda aprovação, confirmação de fonte ou
            publicação exige decisão humana auditável.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/sus"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] transition-colors hover:bg-[var(--color-surface-subtle)]"
          >
            Quarentena ANVISA/CMED ({m.quarantinedCount})
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={reloadDashboard}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-subtle)] px-3 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Atualizar
          </button>
        </div>
      </header>

      {/* Feedback de operação */}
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
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <p>{feedback.message}</p>
        </div>
      )}

      {/* Faixa de indicadores em tempo real (grade limpa de 1px) */}
      <section aria-labelledby="pharma-kpis-heading" className="space-y-3">
        <h2
          id="pharma-kpis-heading"
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
        >
          Indicadores editoriais em tempo real
        </h2>
        <dl className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
          {kpis.map((item) => {
            const body = (
              <div className="flex h-full flex-col justify-between gap-1.5 px-4 py-3.5 text-left transition-colors hover:bg-[var(--color-surface-card)] sm:border-r sm:border-b sm:border-[var(--color-border-subtle)]">
                <dt className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
                  <span>{item.label}</span>
                  {item.alert && (
                    <ShieldAlert
                      className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                      aria-hidden="true"
                    />
                  )}
                </dt>
                <dd className="tabular-clinical font-mono text-2xl font-semibold text-[var(--color-brand-primary)]">
                  {item.value}
                </dd>
                <p className="text-[11px] leading-snug text-[var(--color-text-muted)]">
                  {item.hint}
                </p>
              </div>
            );

            if (item.href) {
              return (
                <Link key={item.label} href={item.href} className="block">
                  {body}
                </Link>
              );
            }
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => item.onClickTab && setActiveTab(item.onClickTab)}
                className="block w-full"
              >
                {body}
              </button>
            );
          })}
        </dl>
      </section>

      {/* Navegação clara por abas */}
      <div
        role="tablist"
        aria-label="Seções do painel editorial de farmacologia"
        className="flex flex-wrap items-center gap-1 border-b border-[var(--color-border-subtle)] pb-2"
      >
        {(
          [
            {
              id: "monographs",
              label: `Monografias (${filteredMonographs.length})`,
            },
            {
              id: "dosages",
              label: `Posologias / F-07 (${filteredDosages.length})`,
            },
            {
              id: "interactions",
              label: `Interações (${filteredInteractions.length})`,
            },
            {
              id: "sources",
              label: `Fontes (${data.sourcesCatalog.length})`,
            },
            {
              id: "pendings",
              label: `Pendências e Histórico (${m.criticalSafetyPendingsCount})`,
            },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                selected
                  ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Barra de filtros funcionais */}
      <section
        aria-label="Filtros editoriais"
        className="grid gap-3 border-b border-[var(--color-border-subtle)] pb-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label
            htmlFor="pharma-filter-search"
            className="mb-1 block text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            Medicamento / Princípio ativo / Indicação
          </label>
          <input
            id="pharma-filter-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar por nome, slug ou classe..."
            className="h-9 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 text-xs text-[var(--color-text-primary)]"
          />
        </div>

        <div>
          <label
            htmlFor="pharma-filter-status"
            className="mb-1 block text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            Status editorial
          </label>
          <select
            id="pharma-filter-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 text-xs text-[var(--color-text-primary)]"
          >
            <option value="all">Todos os estados</option>
            <option value="draft">Rascunho</option>
            <option value="in_review">Em revisão</option>
            <option value="changes_requested">Devolvido para correção</option>
            <option value="approved">Aprovado</option>
            <option value="published">Publicado</option>
            <option value="rejected">Rejeitado / arquivado</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="pharma-filter-class"
            className="mb-1 block text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            Classe terapêutica
          </label>
          <select
            id="pharma-filter-class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="h-9 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 text-xs text-[var(--color-text-primary)]"
          >
            <option value="all">Todas as classes</option>
            {data.therapeuticClasses.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pharma-filter-specialty"
            className="mb-1 block text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            Especialidade
          </label>
          <select
            id="pharma-filter-specialty"
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            className="h-9 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 text-xs text-[var(--color-text-primary)]"
          >
            <option value="all">Todas as especialidades</option>
            {data.specialtySlugs.map((slug) => (
              <option key={slug} value={slug}>
                {slug}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pharma-filter-source"
            className="mb-1 block text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            Fonte vinculada (posologias/interações)
          </label>
          <select
            id="pharma-filter-source"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="h-9 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 text-xs text-[var(--color-text-primary)]"
          >
            <option value="all">Qualquer fonte</option>
            <option value="missing">Sem fonte vinculada (pendente)</option>
            {data.sourcesCatalog.slice(0, 60).map((src) => (
              <option key={src.id} value={src.id}>
                {src.title} ({src.publicationYear})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pharma-filter-pending"
            className="mb-1 block text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            Presença de pendência
          </label>
          <select
            id="pharma-filter-pending"
            value={pendingFilter}
            onChange={(e) =>
              setPendingFilter(e.target.value as "all" | "yes" | "no")
            }
            className="h-9 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 text-xs text-[var(--color-text-primary)]"
          >
            <option value="all">Todos</option>
            <option value="yes">Somente com pendência</option>
            <option value="no">Sem pendências</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="pharma-filter-date"
            className="mb-1 block text-[11px] font-medium text-[var(--color-text-muted)]"
          >
            Revisado a partir de
          </label>
          <input
            id="pharma-filter-date"
            type="date"
            value={reviewedAfter}
            onChange={(e) => setReviewedAfter(e.target.value)}
            className="h-9 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 text-xs text-[var(--color-text-primary)]"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("all");
              setClassFilter("all");
              setSpecialtyFilter("all");
              setSourceFilter("all");
              setPendingFilter("all");
              setReviewedAfter("");
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--color-border-subtle)] px-3 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]"
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Limpar filtros
          </button>
        </div>
      </section>

      {/* ABA 1: MONOGRAFIAS */}
      {activeTab === "monographs" && (
        <section aria-label="Lista de monografias farmacológicas" className="space-y-3">
          {filteredMonographs.length === 0 ? (
            <p className="border-y border-dashed border-[var(--color-border-subtle)] py-8 text-center text-xs text-[var(--color-text-muted)]">
              Nenhuma monografia encontrada com os filtros selecionados.
            </p>
          ) : (
            <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
              <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)] text-[11px] font-semibold text-[var(--color-text-muted)] uppercase">
                    <th className="px-3 py-2.5">Medicamento / Identidade</th>
                    <th className="px-3 py-2.5">Classe farmacológica</th>
                    <th className="px-3 py-2.5">Estado editorial</th>
                    <th className="px-3 py-2.5">Posologias / Interações</th>
                    <th className="px-3 py-2.5">Fontes / Pendências</th>
                    <th className="px-3 py-2.5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {filteredMonographs.map((med) => (
                    <tr
                      key={med.id}
                      className="align-top hover:bg-[var(--color-surface-card)]/60"
                    >
                      <td className="px-3 py-3">
                        <p className="font-semibold text-[var(--color-brand-primary)]">
                          {med.genericName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                          {IDENTITY_LABELS[med.identityClassification ?? ""] ??
                            "Identidade não classificada"}
                          {med.dcbName ? ` · DCB: ${med.dcbName}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[var(--color-text-secondary)]">
                        {med.pharmacologicalClass}
                        {med.primarySpecialtySlugs.length > 0 && (
                          <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                            {med.primarySpecialtySlugs.join(", ")}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium ${
                            med.editorialStatus === "published"
                              ? "bg-emerald-100/80 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                              : med.monographWorkflowStage === "approved"
                                ? "bg-teal-100/80 text-teal-900 dark:bg-teal-950/50 dark:text-teal-200"
                                : "bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]"
                          }`}
                        >
                          {WORKFLOW_STAGE_LABELS[med.monographWorkflowStage] ??
                            med.editorialStatus}
                        </span>
                        <p className="tabular-clinical mt-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                          v{med.currentVersion} ·{" "}
                          {med.visibility === "public_selected"
                            ? "Público selecionado"
                            : "Autenticados"}
                        </p>
                      </td>
                      <td className="tabular-clinical px-3 py-3 text-[11px] text-[var(--color-text-secondary)]">
                        <p>
                          Posologias: {med.dosagesTotal} (
                          {med.dosagesPendingCount} pend.)
                        </p>
                        <p>
                          Interações: {med.interactionsTotal} (
                          {med.interactionsPendingCount} pend.)
                        </p>
                        <p className="text-[10px] text-[var(--color-text-muted)]">
                          Capítulos vinculados: {med.linkedChaptersCount}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[11px]">
                        <p className="tabular-clinical text-[var(--color-text-secondary)]">
                          Fontes válidas: {med.validSourcesCount}
                        </p>
                        {med.dosagesMissingSourceCount > 0 && (
                          <p className="mt-0.5 font-medium text-amber-700 dark:text-amber-300">
                            F-07: {med.dosagesMissingSourceCount} posologia(s)
                            sem fonte
                          </p>
                        )}
                        {med.criticalBlockersCount > 0 && (
                          <p className="mt-0.5 font-medium text-red-700 dark:text-red-300">
                            {med.criticalBlockersCount} bloqueio(s) crítico(s)
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <Link
                          href={`/admin/medicamentos/${med.id}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]"
                        >
                          Revisar
                          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ABA 2: POSOLOGIAS — F-07 */}
      {activeTab === "dosages" && (
        <section aria-label="Revisão de posologias e fontes F-07" className="space-y-4">
          <div className="border-l-2 border-amber-600 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100">
            <p className="font-semibold">
              Governança posológica (F-07): validação estrita de fonte primária
            </p>
            <p className="mt-1">
              A <strong>RENAME não é fonte suficiente</strong> para confirmar
              posologias clínicas. Para confirmar ou substituir um vínculo,
              selecione diretriz clínica, PCDT ou bula oficial ANVISA com página
              ou seção exata e confirme correspondência real com a dose.
            </p>
          </div>

          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {filteredDosages.map((d) => {
              const isExpanded = activeDosageId === d.id;
              return (
                <article key={d.id} className="space-y-3 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                          {d.medicationName} — {d.indicationContext}
                        </h3>
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            d.clinicalReviewStatus === "clinically_reviewed"
                              ? "bg-emerald-100/80 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                              : d.isF07Pending
                                ? "bg-amber-100/90 text-amber-950 dark:bg-amber-950/50 dark:text-amber-200"
                                : "bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]"
                          }`}
                        >
                          {DOSAGE_STATUS_LABELS[d.clinicalReviewStatus] ??
                            d.clinicalReviewStatus}
                        </span>
                        {d.isF07Pending && (
                          <span className="rounded border border-amber-500/60 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                            F-07 · FONTE PENDENTE
                          </span>
                        )}
                      </div>

                      <p className="tabular-clinical text-xs text-[var(--color-text-secondary)]">
                        <strong>População:</strong> {d.population} ·{" "}
                        <strong>Via:</strong> {d.route} ·{" "}
                        <strong>Frequência:</strong> {d.frequency}
                        {d.duration ? ` · Duração: ${d.duration}` : ""}
                      </p>

                      <p className="tabular-clinical text-xs text-[var(--color-text-primary)]">
                        {[
                          d.startingDose ? `Inicial: ${d.startingDose}` : null,
                          d.maintenanceDose
                            ? `Manutenção: ${d.maintenanceDose}`
                            : null,
                          d.targetDose ? `Alvo: ${d.targetDose}` : null,
                          d.dosePerAdministration
                            ? `Por adm.: ${d.dosePerAdministration}`
                            : null,
                          d.maxDose ? `Máx.: ${d.maxDose}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Detalhes posológicos na ficha"}
                      </p>

                      <div className="space-y-0.5 pt-1 text-[11px] text-[var(--color-text-secondary)]">
                        <p>
                          <strong>Fonte atual:</strong>{" "}
                          {d.sourceTitle ? (
                            <span>
                              {d.sourceTitle} ({d.sourceInstitution}) —{" "}
                              <span className="font-mono">
                                {d.sourceLocation ?? "Sem localização"}
                              </span>
                            </span>
                          ) : (
                            <span className="font-medium text-amber-800 dark:text-amber-300">
                              Nenhuma fonte primária vinculada
                            </span>
                          )}
                        </p>
                        {d.previousSourceTitle && (
                          <p className="text-[var(--color-text-muted)]">
                            <strong>Fonte anterior removida (histórico):</strong>{" "}
                            {d.previousSourceTitle}
                            {d.previousSourceLocation
                              ? ` — ${d.previousSourceLocation}`
                              : ""}
                          </p>
                        )}
                        {d.pendingJustification && (
                          <p className="text-[var(--color-text-muted)]">
                            <strong>Motivo da pendência:</strong>{" "}
                            {d.pendingJustification}
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        isExpanded
                          ? setActiveDosageId(null)
                          : openDosageReview(d)
                      }
                      className="rounded-md border border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-brand-primary)] hover:border-[var(--color-brand-accent)]"
                    >
                      {isExpanded ? "Fechar revisão" : "Revisar posologia"}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`dosage-src-${d.id}`}
                            className="mb-1 block text-[11px] font-semibold text-[var(--color-text-primary)]"
                          >
                            Fonte primária cadastrada (diretriz, PCDT ou bula)
                          </label>
                          <select
                            id={`dosage-src-${d.id}`}
                            value={dosageSourceId}
                            onChange={(e) => setDosageSourceId(e.target.value)}
                            className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                          >
                            <option value="">— Selecione uma fonte —</option>
                            {data.sourcesCatalog.map((src) => (
                              <option key={src.id} value={src.id}>
                                {src.isRename ? "[RENAME — INSUFICIENTE] " : ""}
                                {src.title} ({src.institution},{" "}
                                {src.publicationYear})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`dosage-loc-${d.id}`}
                            className="mb-1 block text-[11px] font-semibold text-[var(--color-text-primary)]"
                          >
                            Página, seção, tabela ou recomendação exata
                          </label>
                          <input
                            id={`dosage-loc-${d.id}`}
                            type="text"
                            value={dosageLocation}
                            onChange={(e) => setDosageLocation(e.target.value)}
                            placeholder="Ex.: Seção 7.2, Tabela 14, p. 3628"
                            className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={`dosage-just-${d.id}`}
                          className="mb-1 block text-[11px] font-semibold text-[var(--color-text-primary)]"
                        >
                          Justificativa da decisão (registrada em auditoria)
                        </label>
                        <textarea
                          id={`dosage-just-${d.id}`}
                          rows={2}
                          value={dosageJustification}
                          onChange={(e) =>
                            setDosageJustification(e.target.value)
                          }
                          placeholder="Descreva a conferência clínica na fonte primária ou o motivo da pendência/rejeição..."
                          className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
                        />
                      </div>

                      <label className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)]">
                        <input
                          type="checkbox"
                          checked={dosageCorrespConfirmed}
                          onChange={(e) =>
                            setDosageCorrespConfirmed(e.target.checked)
                          }
                          className="mt-0.5"
                        />
                        <span>
                          Confirmo que verifiquei correspondência real entre a
                          fonte primária selecionada e esta posologia (não
                          baseada apenas no nome do fármaco ou na RENAME).
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {canReview && (
                          <>
                            <button
                              type="button"
                              disabled={dosageSubmitting}
                              onClick={() =>
                                submitDosageAction(d, "confirm_source")
                              }
                              className="h-8 rounded-md bg-[var(--color-brand-primary)] px-3 text-xs font-medium text-[var(--color-brand-primary-foreground)] hover:opacity-90 disabled:opacity-50"
                            >
                              Confirmar fonte e aprovar posologia
                            </button>
                            <button
                              type="button"
                              disabled={dosageSubmitting}
                              onClick={() =>
                                submitDosageAction(d, "replace_source")
                              }
                              className="h-8 rounded-md border border-[var(--color-brand-accent)] px-3 text-xs font-medium text-[var(--color-brand-primary)] hover:bg-[var(--color-brand-accent-soft)] disabled:opacity-50"
                            >
                              Substituir fonte (manter em rascunho)
                            </button>
                            <button
                              type="button"
                              disabled={dosageSubmitting}
                              onClick={() => submitDosageAction(d, "reject")}
                              className="h-8 rounded-md border border-red-600/60 px-3 text-xs font-medium text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30 disabled:opacity-50"
                            >
                              Rejeitar posologia
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={dosageSubmitting}
                          onClick={() => submitDosageAction(d, "keep_pending")}
                          className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50"
                        >
                          Manter pendência
                        </button>
                        <button
                          type="button"
                          disabled={dosageSubmitting}
                          onClick={() =>
                            submitDosageAction(d, "request_re_review")
                          }
                          className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50"
                        >
                          Solicitar nova revisão
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* ABA 3: INTERAÇÕES MEDICAMENTOSAS */}
      {activeTab === "interactions" && (
        <section aria-label="Revisão de interações medicamentosas" className="space-y-4">
          <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>Aviso clínico obrigatório:</strong> ausência de interação
              cadastrada <strong>não</strong> representa ausência de risco.
              Interações em rascunho/revisão (incluindo a regra de washout de
              36 horas para <strong>IECA + ARNI</strong>) não são expostas como
              confirmadas ao público até vinculação de fonte primária, aprovação
              humana e publicação explícita.
            </p>
          </div>

          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {filteredInteractions.map((inter) => {
              const isExpanded = activeInteractionId === inter.id;
              return (
                <article key={inter.id} className="space-y-3 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                          {inter.medicationAName} ×{" "}
                          {inter.activeIngredientBName ??
                            inter.interactingSubstanceName}
                        </h3>
                        <span className="rounded bg-red-100/80 px-2 py-0.5 text-[11px] font-semibold text-red-900 dark:bg-red-950/50 dark:text-red-200">
                          {INTERACTION_SEVERITY_LABELS[inter.severity] ??
                            inter.severity}
                        </span>
                        <span className="rounded bg-[var(--color-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)]">
                          {inter.categoryLabel}
                        </span>
                        <span className="rounded border border-[var(--color-border-subtle)] px-2 py-0.5 text-[11px] text-[var(--color-text-muted)]">
                          {INTERACTION_STATUS_LABELS[inter.editorialStatus] ??
                            inter.editorialStatus}
                        </span>
                      </div>

                      {inter.isAceInhibitorArniWashoutRule && (
                        <p className="border-l-2 border-red-600 bg-red-50/70 px-3 py-1.5 text-[11px] font-medium text-red-950 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100">
                          Regra crítica IECA + ARNI (washout mínimo de 36 horas):
                          integrada ao matcher estruturado de classe (15 IECAs ×
                          2 ARNIs). Exige fonte primária, aprovação clínica e
                          publicação separada.
                        </p>
                      )}

                      <p className="text-xs text-[var(--color-text-primary)]">
                        <strong>Consequência clínica:</strong>{" "}
                        {inter.clinicalEffect}
                      </p>
                      {inter.mechanism && (
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          <strong>Mecanismo:</strong> {inter.mechanism}
                        </p>
                      )}
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        <strong>Conduta recomendada:</strong> {inter.management}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        <strong>Fonte:</strong>{" "}
                        {inter.sourceTitle
                          ? `${inter.sourceTitle} (${inter.sourceLocation ?? "localização pendente"})`
                          : (inter.sourceCitation ??
                            "Nenhuma fonte primária vinculada")}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        isExpanded
                          ? setActiveInteractionId(null)
                          : openInteractionReview(inter)
                      }
                      className="rounded-md border border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-brand-primary)] hover:border-[var(--color-brand-accent)]"
                    >
                      {isExpanded ? "Fechar revisão" : "Revisar interação"}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="space-y-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`inter-src-${inter.id}`}
                            className="mb-1 block text-[11px] font-semibold"
                          >
                            Fonte primária verificável
                          </label>
                          <select
                            id={`inter-src-${inter.id}`}
                            value={interSourceId}
                            onChange={(e) => setInterSourceId(e.target.value)}
                            className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                          >
                            <option value="">— Selecione uma fonte —</option>
                            {data.sourcesCatalog.map((src) => (
                              <option key={src.id} value={src.id}>
                                {src.isRename ? "[RENAME — INSUFICIENTE] " : ""}
                                {src.title} ({src.institution},{" "}
                                {src.publicationYear})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor={`inter-loc-${inter.id}`}
                            className="mb-1 block text-[11px] font-semibold"
                          >
                            Localização exata na fonte
                          </label>
                          <input
                            id={`inter-loc-${inter.id}`}
                            type="text"
                            value={interLocation}
                            onChange={(e) => setInterLocation(e.target.value)}
                            placeholder="Ex.: Seção 5.3.2, Contraindicações / Washout 36h"
                            className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor={`inter-just-${inter.id}`}
                          className="mb-1 block text-[11px] font-semibold"
                        >
                          Justificativa editorial / clínica
                        </label>
                        <textarea
                          id={`inter-just-${inter.id}`}
                          rows={2}
                          value={interJustification}
                          onChange={(e) => setInterJustification(e.target.value)}
                          placeholder="Justifique a aprovação, devolução, rejeição ou publicação..."
                          className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
                        />
                      </div>

                      <label className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)]">
                        <input
                          type="checkbox"
                          checked={interCorrespConfirmed}
                          onChange={(e) =>
                            setInterCorrespConfirmed(e.target.checked)
                          }
                          className="mt-0.5"
                        />
                        <span>
                          Confirmo a conferência clínica desta interação na fonte
                          primária selecionada.
                        </span>
                      </label>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={interSubmitting}
                          onClick={() =>
                            submitInteractionAction(inter, "save_association")
                          }
                          className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50"
                        >
                          Salvar fonte/associação
                        </button>
                        {inter.editorialStatus === "draft" && (
                          <button
                            type="button"
                            disabled={interSubmitting}
                            onClick={() =>
                              submitInteractionAction(inter, "submit_review")
                            }
                            className="h-8 rounded-md border border-[var(--color-brand-accent)] px-3 text-xs font-medium text-[var(--color-brand-primary)] disabled:opacity-50"
                          >
                            Enviar para revisão
                          </button>
                        )}
                        {canReview && (
                          <>
                            <button
                              type="button"
                              disabled={interSubmitting}
                              onClick={() =>
                                submitInteractionAction(inter, "approve")
                              }
                              className="h-8 rounded-md bg-[var(--color-brand-primary)] px-3 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-50"
                            >
                              Aprovar interação
                            </button>
                            {inter.editorialStatus === "approved" && (
                              <button
                                type="button"
                                disabled={interSubmitting}
                                onClick={() =>
                                  submitInteractionAction(inter, "publish")
                                }
                                className="h-8 rounded-md bg-emerald-700 px-3 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                              >
                                Publicar após aprovação
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={interSubmitting}
                              onClick={() =>
                                submitInteractionAction(
                                  inter,
                                  "request_changes",
                                )
                              }
                              className="h-8 rounded-md border border-[var(--color-border-strong)] px-3 text-xs text-[var(--color-text-secondary)] disabled:opacity-50"
                            >
                              Devolver para correção
                            </button>
                            <button
                              type="button"
                              disabled={interSubmitting}
                              onClick={() =>
                                submitInteractionAction(inter, "reject")
                              }
                              className="h-8 rounded-md border border-red-600/60 px-3 text-xs font-medium text-red-700 dark:text-red-300 disabled:opacity-50"
                            >
                              Rejeitar
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* ABA 4: FONTES */}
      {activeTab === "sources" && (
        <section aria-label="Catálogo de fontes para farmacologia" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--color-text-secondary)]">
              Fontes científicas e regulatórias cadastradas disponíveis para
              vinculação a monografias, posologias e interações.
            </p>
            <Link
              href="/admin/fontes"
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent)] hover:underline"
            >
              Cadastrar nova fonte em /admin/fontes
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)] text-[11px] font-semibold text-[var(--color-text-muted)] uppercase">
                  <th className="px-3 py-2">Título / Instituição</th>
                  <th className="px-3 py-2">Tipo / Ano</th>
                  <th className="px-3 py-2">Verificação</th>
                  <th className="px-3 py-2">Aptidão posológica</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {data.sourcesCatalog.slice(0, 50).map((src) => (
                  <tr key={src.id}>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[var(--color-text-primary)]">
                        {src.title}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {src.institution}
                        {src.doi ? ` · DOI: ${src.doi}` : ""}
                      </p>
                    </td>
                    <td className="tabular-clinical px-3 py-2.5 text-[var(--color-text-secondary)]">
                      {src.sourceType} · {src.publicationYear}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-[var(--color-text-muted)]">
                      {src.verificationStatus}
                    </td>
                    <td className="px-3 py-2.5 text-[11px]">
                      {src.isRename ? (
                        <span className="text-amber-700 dark:text-amber-300">
                          Somente elenco SUS (não valida posologia)
                        </span>
                      ) : !src.isActive ||
                        src.verificationStatus === "retracted" ||
                        src.verificationStatus === "superseded" ? (
                        <span className="text-red-700 dark:text-red-300">
                          Bloqueada ({src.verificationStatus})
                        </span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-300">
                          Apta (mediante conferência de página/seção)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ABA 5: PENDÊNCIAS E HISTÓRICO AUDITÁVEL */}
      {activeTab === "pendings" && (
        <section aria-label="Pendências críticas e trilha de auditoria" className="space-y-6">
          <div className="space-y-2">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              Resumo de pendências de segurança editorial
            </h2>
            <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
              <li className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <strong>F-07 (Posologias sem fonte primária):</strong>{" "}
                  {m.f07UnlinkedDosages} esquema(s) com vínculo removido por
                  inconsistência documental.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSourceFilter("missing");
                    setActiveTab("dosages");
                  }}
                  className="font-medium text-[var(--color-brand-accent)] hover:underline"
                >
                  Abrir fila F-07
                </button>
              </li>
              <li className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <strong>Quarentena ANVISA/CMED:</strong> {m.quarantinedCount}{" "}
                  apresentação(ões) bloqueadas por divergência de substância no
                  mesmo registro de 9 dígitos.
                </span>
                <Link
                  href="/admin/sus"
                  className="font-medium text-[var(--color-brand-accent)] hover:underline"
                >
                  Resolver em /admin/sus
                </Link>
              </li>
              <li className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span>
                  <strong>Interações em rascunho:</strong> {m.pendingInteractions}{" "}
                  interação(ões) (incluindo IECA + ARNI) ainda não publicadas.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab("interactions")}
                  className="font-medium text-[var(--color-brand-accent)] hover:underline"
                >
                  Revisar interações
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
              <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
                Trilha imutável de auditoria farmacológica (
                {data.recentAudit.length})
              </h2>
            </div>

            {!canReview ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                A leitura da trilha completa de <code>audit_logs</code> é
                restrita por política RLS a revisores clínicos e
                administradores.
              </p>
            ) : data.recentAudit.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                Nenhum evento farmacológico registrado ainda.
              </p>
            ) : (
              <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
                <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)] text-[11px] font-semibold text-[var(--color-text-muted)] uppercase">
                      <th className="px-3 py-2">Data / Hora</th>
                      <th className="px-3 py-2">Ação</th>
                      <th className="px-3 py-2">Entidade / ID</th>
                      <th className="px-3 py-2">Justificativa / Resumo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {data.recentAudit.map((entry) => {
                      const meta = entry.metadata;
                      const summary =
                        typeof meta.justification === "string"
                          ? meta.justification
                          : typeof meta.reason === "string"
                            ? meta.reason
                            : "—";
                      return (
                        <tr key={entry.id} className="align-top">
                          <td className="tabular-clinical px-3 py-2 font-mono text-[11px] text-[var(--color-text-muted)]">
                            {new Date(entry.createdAt).toLocaleString("pt-BR")}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-[var(--color-brand-primary)]">
                            {entry.action}
                          </td>
                          <td className="px-3 py-2 font-mono text-[10px] text-[var(--color-text-secondary)]">
                            {entry.entityType}
                            {entry.entityId
                              ? ` · ${entry.entityId.slice(0, 8)}`
                              : ""}
                          </td>
                          <td className="px-3 py-2 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                            {summary}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
