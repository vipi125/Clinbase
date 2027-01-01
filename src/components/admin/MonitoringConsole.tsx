"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  History,
  Play,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import {
  BRAZILIAN_ALIGNMENT_LABELS,
  COMPARISON_AVAILABILITY_LABELS,
  MONITORING_DOCUMENT_TYPE_LABELS,
  MONITORING_DOCUMENT_TYPES,
  MONITORING_EVIDENCE_TIER_LABELS,
  MONITORING_EVENT_STATUS_LABELS,
  MONITORING_EVENT_STATUSES,
  MONITORING_IMPACT_LABELS,
  MONITORING_IMPACT_LEVELS,
  MONITORING_IMPACT_PRIORITY_RANK,
  MONITORING_MATCH_CONFIDENCE_LABELS,
  MONITORING_MATCH_CONFIDENCES,
  MONITORING_NATIONAL_STAGE_LABELS,
  type BrazilianAlignmentStatus,
  type MonitoringEventStatus,
  type MonitoringImpactLevel,
  type MonitoringMatchConfidence,
} from "@/services/evidence/constants";
import type {
  EnrichedMonitoringEventItem,
  ExecuteMonitoringRunResult,
  MonitoringRunSummaryItem,
  SpecialtyCoverageMatrixRow,
} from "@/services/evidence/monitoring-service";

const PROVIDERS = [
  { id: "europepmc", label: "Europe PMC", group: "intl" },
  { id: "pubmed", label: "PubMed", group: "intl" },
  { id: "crossref", label: "Crossref", group: "intl" },
  { id: "openalex", label: "OpenAlex", group: "intl" },
  { id: "clinicaltrials", label: "ClinicalTrials.gov", group: "intl" },
  { id: "conitec_portal", label: "CONITEC (Portal BR)", group: "br" },
  { id: "ms_rss", label: "Ministério da Saúde (RSS)", group: "br" },
  { id: "anvisa_dados_abertos", label: "ANVISA Dados Abertos", group: "br" },
  { id: "br_societies_openalex", label: "Sociedades Médicas BR", group: "br" },
] as const;

type ProviderId = (typeof PROVIDERS)[number]["id"];
type ConsoleTab = "alerts" | "coverage" | "national";

const CLOSED_STATUSES = new Set<MonitoringEventStatus>([
  "resolved",
  "dismissed",
  "no_content_change",
]);

function impactToneClass(level: MonitoringImpactLevel): string {
  switch (level) {
    case "critical":
      return "border-red-600/40 bg-red-50 text-red-900 dark:border-red-400/40 dark:bg-red-950/40 dark:text-red-200";
    case "high":
      return "border-amber-600/40 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-950/40 dark:text-amber-200";
    case "moderate":
      return "border-[var(--color-brand-accent)]/40 bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]";
    case "low":
      return "border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]";
    default:
      return "border-[var(--color-border-subtle)] bg-transparent text-[var(--color-text-muted)]";
  }
}

function coverageToneClass(
  status: SpecialtyCoverageMatrixRow["coverageStatus"],
): string {
  switch (status) {
    case "verified_active":
      return "border-[var(--color-brand-accent)]/40 bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]";
    case "needs_editorial_review":
      return "border-amber-600/40 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-950/30 dark:text-amber-200";
    case "configured_untested":
      return "border-[var(--color-border-strong)] bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)]";
    case "partial_coverage":
      return "border-amber-600/40 bg-amber-50/70 text-amber-900 dark:border-amber-400/30 dark:bg-amber-950/20 dark:text-amber-200";
    case "provider_failure":
      return "border-red-600/40 bg-red-50 text-red-900 dark:border-red-400/40 dark:bg-red-950/30 dark:text-red-200";
  }
}

function coverageLabel(
  status: SpecialtyCoverageMatrixRow["coverageStatus"],
): string {
  switch (status) {
    case "verified_active":
      return "Ativa e testada";
    case "needs_editorial_review":
      return "Aguarda revisão editorial";
    case "configured_untested":
      return "Configurada (não testada)";
    case "partial_coverage":
      return "Cobertura parcial";
    case "provider_failure":
      return "Falha de provedor";
  }
}

function formatBrDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatBrDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function isNationalEvent(ev: EnrichedMonitoringEventItem): boolean {
  return Boolean(
    ev.nationalStage ||
      ev.documentType === "brazilian_protocol_update" ||
      ev.discoveryProvider === "conitec_portal" ||
      ev.discoveryProvider === "ms_rss" ||
      ev.discoveryProvider === "anvisa_dados_abertos" ||
      ev.discoveryProvider === "br_societies_openalex",
  );
}

export function MonitoringConsole({
  events,
  runs,
  specialtyCoverageMatrix = [],
  filterOptions,
  canCloseAlerts,
}: {
  readonly events: readonly EnrichedMonitoringEventItem[];
  readonly runs: readonly MonitoringRunSummaryItem[];
  readonly specialtyCoverageMatrix?: readonly SpecialtyCoverageMatrixRow[];
  readonly filterOptions: {
    readonly specialties: readonly { id: string; name: string; slug: string }[];
    readonly organizations: readonly {
      id: string;
      name: string;
      acronym: string | null;
    }[];
    readonly chapters: readonly {
      id: string;
      name: string;
      specialtyName: string;
    }[];
  };
  readonly canCloseAlerts: boolean;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ConsoleTab>("alerts");

  // Estado de execucao controlada da varredura
  const [selectedProviders, setSelectedProviders] = useState<ProviderId[]>([
    "europepmc",
    "crossref",
    "conitec_portal",
    "anvisa_dados_abertos",
  ]);
  const [scanSpecialtyId, setScanSpecialtyId] = useState("");
  const [scanOrganizationId, setScanOrganizationId] = useState("");
  const [scanCustomQuery, setScanCustomQuery] = useState("");
  const [scanMaxPerProvider, setScanMaxPerProvider] = useState(5);
  const [includeRetractionAudit, setIncludeRetractionAudit] = useState(true);
  const [runningScan, setRunningScan] = useState(false);
  const [lastRunResult, setLastRunResult] =
    useState<ExecuteMonitoringRunResult | null>(null);

  // Estado de filtros da fila de alertas
  const [filterSpecialtyId, setFilterSpecialtyId] = useState("");
  const [filterOrganizationId, setFilterOrganizationId] = useState("");
  const [filterDocType, setFilterDocType] = useState("");
  const [filterImpact, setFilterImpact] = useState("");
  const [filterConfidence, setFilterConfidence] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterDiseaseId, setFilterDiseaseId] = useState("");
  const [filterPeriodDays, setFilterPeriodDays] = useState("all");
  const [filterNationalOnly, setFilterNationalOnly] = useState(false);
  const [filterPharmacologyOnly, setFilterPharmacologyOnly] = useState(false);
  const [filterPriorityOnly, setFilterPriorityOnly] = useState(false);
  const [filterDuplicateTitleOnly, setFilterDuplicateTitleOnly] =
    useState(false);
  const [filterSearch, setFilterSearch] = useState("");
  const [sortBy, setSortBy] = useState<"priority" | "recent">("priority");

  // Detalhamento e triagem
  const [expandedId, setExpandedId] = useState<string | null>(
    events[0]?.id ?? null,
  );
  const [expandedSpecialtyId, setExpandedSpecialtyId] = useState<string | null>(
    null,
  );
  const [triageNotes, setTriageNotes] = useState<Record<string, string>>({});
  const [impactOverride, setImpactOverride] = useState<
    Record<string, MonitoringImpactLevel>
  >({});

  // Formulario manual retratil
  const [manualEventType, setManualEventType] = useState("guideline_update");
  const [manualImpactLevel, setManualImpactLevel] =
    useState<MonitoringImpactLevel>("moderate");
  const [manualTitle, setManualTitle] = useState("");
  const [manualSummary, setManualSummary] = useState("");
  const [manualExternalUrl, setManualExternalUrl] = useState("");

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  const nationalEvents = useMemo(
    () => events.filter((e) => isNationalEvent(e)),
    [events],
  );

  // Agrupamento diagnostico por titulo normalizado entre alertas pendentes (ex.: preprint + publicado com DOIs distintos)
  const pendingTitleCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of events) {
      if (CLOSED_STATUSES.has(ev.status)) continue;
      const key = (ev.discoveredTitle ?? ev.title).trim().toLowerCase();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [events]);

  const triageSummary = useMemo(() => {
    let pendingTotal = 0;
    let highOrCritical = 0;
    let lowOrInformative = 0;
    let repeatedTitles = 0;
    for (const ev of events) {
      if (CLOSED_STATUSES.has(ev.status)) continue;
      pendingTotal++;
      if (ev.impactLevel === "critical" || ev.impactLevel === "high") {
        highOrCritical++;
      }
      if (ev.impactLevel === "low" || ev.impactLevel === "informative") {
        lowOrInformative++;
      }
      const key = (ev.discoveredTitle ?? ev.title).trim().toLowerCase();
      if ((pendingTitleCounts.get(key) ?? 0) > 1) {
        repeatedTitles++;
      }
    }
    return {
      pendingTotal,
      highOrCritical,
      lowOrInformative,
      repeatedTitles,
    };
  }, [events, pendingTitleCounts]);

  const filteredEvents = useMemo(() => {
    const nowMs = Date.now();
    const periodNum =
      filterPeriodDays === "all" ? null : Number(filterPeriodDays);
    const q = filterSearch.trim().toLowerCase();

    const list = events.filter((ev) => {
      if (filterSpecialtyId && ev.specialtyId !== filterSpecialtyId) {
        return false;
      }
      if (filterOrganizationId && ev.organizationId !== filterOrganizationId) {
        return false;
      }
      if (filterDocType && ev.documentType !== filterDocType) {
        return false;
      }
      if (filterImpact && ev.impactLevel !== filterImpact) {
        return false;
      }
      if (filterConfidence && ev.matchConfidence !== filterConfidence) {
        return false;
      }
      if (filterStatus && ev.status !== filterStatus) {
        return false;
      }
      if (filterNationalOnly && !isNationalEvent(ev)) {
        return false;
      }
      if (filterPharmacologyOnly && !ev.pharmacologyImpact) {
        return false;
      }
      if (
        filterPriorityOnly &&
        (CLOSED_STATUSES.has(ev.status) ||
          (ev.impactLevel !== "critical" && ev.impactLevel !== "high"))
      ) {
        return false;
      }
      if (filterDuplicateTitleOnly) {
        const key = (ev.discoveredTitle ?? ev.title).trim().toLowerCase();
        if (
          CLOSED_STATUSES.has(ev.status) ||
          (pendingTitleCounts.get(key) ?? 0) < 2
        ) {
          return false;
        }
      }
      if (filterDiseaseId && !ev.impactedDiseaseIds.includes(filterDiseaseId)) {
        return false;
      }
      if (periodNum && periodNum > 0) {
        const evMs = new Date(ev.detectedAt).getTime();
        if (nowMs - evMs > periodNum * 86_400_000) return false;
      }
      if (q) {
        const hay = `${ev.title} ${ev.summary} ${ev.organizationName ?? ""} ${ev.specialtyName ?? ""} ${ev.discoveredDoi ?? ""} ${ev.discoveredPmid ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "priority") {
        const aClosed = CLOSED_STATUSES.has(a.status) ? 1 : 0;
        const bClosed = CLOSED_STATUSES.has(b.status) ? 1 : 0;
        if (aClosed !== bClosed) return aClosed - bClosed;
        const diff =
          MONITORING_IMPACT_PRIORITY_RANK[b.impactLevel] -
          MONITORING_IMPACT_PRIORITY_RANK[a.impactLevel];
        if (diff !== 0) return diff;
      }
      return (
        new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
      );
    });
  }, [
    events,
    filterSpecialtyId,
    filterOrganizationId,
    filterDocType,
    filterImpact,
    filterConfidence,
    filterStatus,
    filterNationalOnly,
    filterPharmacologyOnly,
    filterPriorityOnly,
    filterDuplicateTitleOnly,
    pendingTitleCounts,
    filterDiseaseId,
    filterPeriodDays,
    filterSearch,
    sortBy,
  ]);

  function toggleProvider(id: ProviderId) {
    setSelectedProviders((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((p) => p !== id)
          : prev
        : [...prev, id],
    );
  }

  async function executeScanPayload(payload: {
    providers: readonly ProviderId[];
    specialtyId: string | null;
    organizationId: string | null;
    customQuery: string | null;
    maxPerProvider: number;
    includeRetractionAudit: boolean;
  }) {
    setRunningScan(true);
    setFeedback(null);
    setLastRunResult(null);
    try {
      const res = await fetch("/api/admin/monitoring/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          triggerMode: "manual",
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | (ExecuteMonitoringRunResult & { message?: string })
        | null;
      if (!res.ok || !data) {
        setFeedback({
          kind: "error",
          text:
            data?.message ??
            "Não foi possível executar a varredura de monitoramento.",
        });
        return;
      }
      setLastRunResult(data);
      setFeedback({
        kind: data.status === "failed" ? "error" : "ok",
        text: `Execução concluída (${data.status}): ${data.discoveredCount} documento(s) coletado(s), ${data.deduplicatedCount} deduplicado(s)/filtrado(s), ${data.alertsCreatedCount} alerta(s) novo(s), ${data.alertsUpdatedCount} atualizado(s).`,
      });
      router.refresh();
    } finally {
      setRunningScan(false);
    }
  }

  async function handleRunScan(e: React.FormEvent) {
    e.preventDefault();
    await executeScanPayload({
      providers: selectedProviders,
      specialtyId: scanSpecialtyId || null,
      organizationId: scanOrganizationId || null,
      customQuery: scanCustomQuery.trim() || null,
      maxPerProvider: scanMaxPerProvider,
      includeRetractionAudit,
    });
  }

  async function handleTriage(
    ev: EnrichedMonitoringEventItem,
    nextStatus: MonitoringEventStatus,
  ) {
    const note = (triageNotes[ev.id] ?? "").trim();
    if (
      (nextStatus === "dismissed" || nextStatus === "no_content_change") &&
      note.length < 10
    ) {
      setFeedback({
        kind: "error",
        text: "Informe uma justificativa objetiva (mínimo 10 caracteres) antes de descartar ou encerrar sem alteração de conteúdo.",
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const nextImpact = impactOverride[ev.id] ?? ev.impactLevel;
      const res = await fetch("/api/admin/monitoring", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: ev.id,
          status: nextStatus,
          impactLevel: nextImpact !== ev.impactLevel ? nextImpact : undefined,
          assignToSelf: true,
          resolutionNotes: note || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Não foi possível registrar a triagem.",
        });
        return;
      }
      setTriageNotes((prev) => ({ ...prev, [ev.id]: "" }));
      setFeedback({
        kind: "ok",
        text: `Decisão registrada: ${MONITORING_EVENT_STATUS_LABELS[nextStatus]} (histórico preservado em trilha auditável).`,
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateManual(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/monitoring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: manualEventType,
          impactLevel: manualImpactLevel,
          title: manualTitle,
          summary: manualSummary,
          externalReferenceUrl: manualExternalUrl || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Erro ao registrar alerta manual.",
        });
        return;
      }
      setManualTitle("");
      setManualSummary("");
      setManualExternalUrl("");
      setFeedback({
        kind: "ok",
        text: "Alerta manual registrado na fila editorial (sem publicação automática).",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  function clearFilters() {
    setFilterSpecialtyId("");
    setFilterOrganizationId("");
    setFilterDocType("");
    setFilterImpact("");
    setFilterConfidence("");
    setFilterStatus("");
    setFilterDiseaseId("");
    setFilterPeriodDays("all");
    setFilterNationalOnly(false);
    setFilterPharmacologyOnly(false);
    setFilterPriorityOnly(false);
    setFilterDuplicateTitleOnly(false);
    setFilterSearch("");
  }

  return (
    <div className="space-y-6">
      {/* Navegacao interna por abas editoriais (filete 1px, sem segunda tela concorrente) */}
      <div
        role="tablist"
        aria-label="Visões de monitoramento científico"
        className="flex flex-wrap gap-1 border-b border-[var(--color-border-subtle)]"
      >
        {[
          {
            id: "alerts" as const,
            label: `Fila de alertas e triagem (${events.length})`,
          },
          {
            id: "coverage" as const,
            label: `Matriz de cobertura (${specialtyCoverageMatrix.length} especialidades)`,
          },
          {
            id: "national" as const,
            label: `Visão nacional BR — MS, CONITEC, ANVISA (${nationalEvents.length})`,
          },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-3.5 py-2 text-xs font-medium transition-colors ${
                active
                  ? "border-[var(--color-brand-accent)] text-[var(--color-brand-primary)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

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

      {/* ABA 2: MATRIZ DE COBERTURA DAS 29 ESPECIALIDADES */}
      {activeTab === "coverage" && (
        <section
          aria-labelledby="coverage-matrix-heading"
          className="space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2
                id="coverage-matrix-heading"
                className="text-sm font-semibold text-[var(--color-brand-primary)]"
              >
                Matriz de Cobertura Científica das 29 Especialidades
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Cobertura real considera organizações cadastradas, clusters
                clínicos com termos de exclusão, consultas especializadas,
                fontes ativas e última execução verificada.
              </p>
            </div>
          </div>

          {specialtyCoverageMatrix.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhuma especialidade carregada na matriz.
            </p>
          ) : (
            <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-subtle)] text-[11px] text-[var(--color-text-muted)]">
                    <th className="py-2.5 pr-3 font-medium">Especialidade</th>
                    <th className="py-2.5 pr-3 font-medium">Estado</th>
                    <th className="py-2.5 pr-3 font-medium">Org. BR / Intl</th>
                    <th className="py-2.5 pr-3 font-medium">Fontes / Claims</th>
                    <th className="py-2.5 pr-3 font-medium">Clusters</th>
                    <th className="py-2.5 pr-3 font-medium">Última execução</th>
                    <th className="py-2.5 pr-3 font-medium">Alertas</th>
                    <th className="py-2.5 font-medium">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {specialtyCoverageMatrix.map((row) => {
                    const isOpen = expandedSpecialtyId === row.specialtyId;
                    return (
                      <React.Fragment key={row.specialtyId}>
                        <tr className="align-top">
                          <td className="py-2.5 pr-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSpecialtyId(
                                  isOpen ? null : row.specialtyId,
                                )
                              }
                              className="inline-flex items-center gap-1 text-left font-semibold text-[var(--color-text-primary)] hover:text-[var(--color-brand-accent)]"
                            >
                              {isOpen ? (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {row.name}
                            </button>
                            <p className="mt-0.5 pl-4 text-[11px] text-[var(--color-text-muted)]">
                              {row.chapterNames[0] ?? "Sem capítulo"}
                            </p>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${coverageToneClass(row.coverageStatus)}`}
                            >
                              {coverageLabel(row.coverageStatus)}
                            </span>
                          </td>
                          <td className="tabular-clinical py-2.5 pr-3 font-mono">
                            {row.nationalOrgCount} BR · {row.internationalOrgCount} Intl
                          </td>
                          <td className="tabular-clinical py-2.5 pr-3 font-mono">
                            {row.activeSourcesCount} fontes · {row.claimsCount} claims
                          </td>
                          <td className="tabular-clinical py-2.5 pr-3 font-mono">
                            {row.clustersCount}
                          </td>
                          <td className="tabular-clinical py-2.5 pr-3 font-mono text-[11px] text-[var(--color-text-secondary)]">
                            {formatBrDateTime(row.lastSuccessfulRunAt)}
                          </td>
                          <td className="tabular-clinical py-2.5 pr-3 font-mono">
                            {row.openAlertsCount} / {row.eventsCount}
                          </td>
                          <td className="py-2.5">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={runningScan}
                                onClick={() => {
                                  void executeScanPayload({
                                    providers: [
                                      "europepmc",
                                      "br_societies_openalex",
                                    ],
                                    specialtyId: row.specialtyId,
                                    organizationId: null,
                                    customQuery: null,
                                    maxPerProvider: 3,
                                    includeRetractionAudit: false,
                                  });
                                }}
                                className="rounded border border-[var(--color-border-strong)] px-2 py-0.5 text-[11px] font-medium hover:border-[var(--color-brand-accent)] disabled:opacity-50"
                              >
                                Monitorar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setFilterSpecialtyId(row.specialtyId);
                                  setActiveTab("alerts");
                                }}
                                className="text-[11px] font-medium text-[var(--color-brand-accent)] hover:underline"
                              >
                                Filtrar alertas
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-[var(--color-surface-subtle)]/50">
                            <td colSpan={8} className="px-4 py-3 text-[11px]">
                              <div className="grid gap-3 md:grid-cols-3">
                                <div>
                                  <p className="font-semibold text-[var(--color-text-primary)]">
                                    Clusters clínicos ({row.clustersCount})
                                  </p>
                                  <ul className="mt-1 list-disc pl-4 text-[var(--color-text-secondary)]">
                                    {row.clusterLabels.map((lbl) => (
                                      <li key={lbl}>{lbl}</li>
                                    ))}
                                  </ul>
                                </div>
                                <div>
                                  <p className="font-semibold text-[var(--color-text-primary)]">
                                    Periódicos brasileiros e busca
                                  </p>
                                  <p className="mt-1 text-[var(--color-text-secondary)]">
                                    {row.brazilianJournals.join(" · ") || "—"}
                                  </p>
                                  {row.searchQueryConfigured && (
                                    <p className="mt-1 font-mono text-[10px] text-[var(--color-text-muted)]">
                                      Query: {row.searchQueryConfigured}
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <p className="font-semibold text-[var(--color-text-primary)]">
                                    Lacunas identificadas
                                  </p>
                                  {row.gaps.length === 0 ? (
                                    <p className="mt-1 text-[var(--color-brand-accent-foreground)]">
                                      Cobertura operacional completa e testada.
                                    </p>
                                  ) : (
                                    <ul className="mt-1 list-disc pl-4 text-amber-800 dark:text-amber-300">
                                      {row.gaps.map((g) => (
                                        <li key={g}>{g}</li>
                                      ))}
                                    </ul>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* ABA 3: VISAO NACIONAL BRASILEIRA */}
      {activeTab === "national" && (
        <section
          aria-labelledby="national-view-heading"
          className="space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2
                id="national-view-heading"
                className="text-sm font-semibold text-[var(--color-brand-primary)]"
              >
                Inteligência Científica e Regulatória Brasileira
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                Acompanhamento estruturado de CONITEC/PCDT, Ministério da Saúde
                (RSS oficial), ANVISA Dados Abertos (Registros, Restrições e
                VigiMed) e diretrizes de sociedades médicas brasileiras.
              </p>
            </div>
            <button
              type="button"
              disabled={runningScan}
              onClick={() => {
                void executeScanPayload({
                  providers: [
                    "conitec_portal",
                    "ms_rss",
                    "anvisa_dados_abertos",
                    "br_societies_openalex",
                  ],
                  specialtyId: null,
                  organizationId: null,
                  customQuery: null,
                  maxPerProvider: 5,
                  includeRetractionAudit: false,
                });
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded bg-[var(--color-brand-primary)] px-3 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              Executar varredura nacional BR
            </button>
          </div>

          <div className="grid gap-4 border-y border-[var(--color-border-subtle)] py-4 text-xs md:grid-cols-2">
            <div className="space-y-1">
              <h3 className="font-mono text-[11px] font-semibold text-[var(--color-brand-primary)] uppercase">
                Integrações nacionais operacionais
              </h3>
              <ul className="list-disc space-y-1 pl-4 text-[var(--color-text-secondary)]">
                <li>
                  <strong>CONITEC (Portal oficial gov.br):</strong> coleta de
                  notícias de PCDT, consultas públicas e atualizações de
                  protocolos SUS sem confundir consulta pública/preliminar com
                  incorporação definitiva.
                </li>
                <li>
                  <strong>Ministério da Saúde (RSS oficial):</strong> filtro por
                  relevância clínica, imunizações, PCDT e SUS.
                </li>
                <li>
                  <strong>ANVISA Dados Abertos (HTTP HEAD ETag/Last-Modified):</strong>{" "}
                  detecção leve de atualização em Registros de Medicamentos,
                  Restrições de Prescrição e VigiMed (farmacovigilância).
                </li>
                <li>
                  <strong>Sociedades Médicas Brasileiras (OpenAlex BR):</strong>{" "}
                  periódicos médicos nacionais oficiais nas 29 especialidades.
                </li>
              </ul>
            </div>

            <div className="space-y-1">
              <h3 className="font-mono text-[11px] font-semibold text-amber-800 uppercase dark:text-amber-300">
                Limitações públicas documentadas (sem contorno/scraping)
              </h3>
              <ul className="list-disc space-y-1 pl-4 text-[var(--color-text-secondary)]">
                <li>
                  <strong>Alertas HTML ANVISA (/notificacoes/alertas):</strong>{" "}
                  protegidos por desafio anti-bot (HTTP 403); pendente de feed
                  oficial aberto.
                </li>
                <li>
                  <strong>BVS/LILACS e SciELO Search direta:</strong> bloqueio
                  WAF automatizado (HTTP 403); cobertura indireta via Europe PMC
                  e OpenAlex BR.
                </li>
                <li>
                  <strong>Diário Oficial da União (DOU):</strong> sem API
                  pública filtrada por portarias clínicas SAES/SECTICS;
                  acompanhamento complementar via registro manual auditável.
                </li>
              </ul>
            </div>
          </div>

          {nationalEvents.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhum alerta nacional brasileiro registrado ainda. Execute a
              varredura nacional acima para coletar dados reais.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--color-border-subtle)] border-b border-[var(--color-border-subtle)]">
              {nationalEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs"
                >
                  <div className="max-w-3xl space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={`rounded border px-1.5 py-0.5 font-mono uppercase ${impactToneClass(ev.impactLevel)}`}
                      >
                        {MONITORING_IMPACT_LABELS[ev.impactLevel]}
                      </span>
                      {ev.nationalStage && (
                        <span className="rounded border border-[var(--color-brand-accent)]/40 px-1.5 py-0.5 font-mono text-[var(--color-brand-primary)]">
                          {MONITORING_NATIONAL_STAGE_LABELS[ev.nationalStage]}
                        </span>
                      )}
                      {ev.pharmacologyImpact && (
                        <span className="rounded border border-amber-600/40 px-1.5 py-0.5 font-mono text-amber-900 dark:text-amber-200">
                          Farmacologia / Segurança
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {ev.title}
                    </p>
                    <p className="text-[var(--color-text-secondary)]">
                      {ev.summary}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedId(ev.id);
                        setActiveTab("alerts");
                      }}
                      className="text-xs font-medium text-[var(--color-brand-accent)] hover:underline"
                    >
                      Abrir na triagem
                    </button>
                    {ev.externalReferenceUrl && (
                      <a
                        href={ev.externalReferenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-[var(--color-border-strong)] px-2 py-1 text-xs"
                      >
                        Fonte
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* ABA 1: FILA DE ALERTAS, DESCOBERTA E TRIAGEM */}
      {activeTab === "alerts" && (
        <div className="space-y-8">
          {/* 1. Motor de Descoberta e Monitoramento Controlado */}
          <section
            aria-labelledby="scan-heading"
            className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2
                  id="scan-heading"
                  className="text-sm font-semibold text-[var(--color-brand-primary)]"
                >
                  Executar varredura de monitoramento científico
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  Combina bases internacionais e conectores oficiais brasileiros
                  com buscas especializadas por especialidade, deduplicação
                  idempotente e correspondência com confiança explicável.
                </p>
              </div>
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                Execução manual · Cron preparado (system_monitor)
              </span>
            </div>

            <form onSubmit={handleRunScan} className="space-y-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-medium text-[var(--color-text-secondary)]">
                  Provedores:
                </span>
                {PROVIDERS.map((p) => {
                  const active = selectedProviders.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleProvider(p.id)}
                      aria-pressed={active}
                      className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                        active
                          ? "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                          : "border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)]"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select
                  aria-label="Escopo de especialidade para varredura"
                  value={scanSpecialtyId}
                  onChange={(e) => setScanSpecialtyId(e.target.value)}
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                >
                  <option value="">
                    Todas as especialidades (varredura balanceada)
                  </option>
                  {filterOptions.specialties.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Escopo de organização para varredura"
                  value={scanOrganizationId}
                  onChange={(e) => setScanOrganizationId(e.target.value)}
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                >
                  <option value="">Qualquer organização cadastrada</option>
                  {filterOptions.organizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.acronym ? `${o.acronym} — ${o.name}` : o.name}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={scanCustomQuery}
                  onChange={(e) => setScanCustomQuery(e.target.value)}
                  placeholder="Termo opcional (ex.: KDIGO CKD, PCDT diabetes)"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />

                <label className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                  <span>Limite/provedor</span>
                  <select
                    value={scanMaxPerProvider}
                    onChange={(e) =>
                      setScanMaxPerProvider(Number(e.target.value))
                    }
                    className="tabular-clinical h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                  >
                    {[3, 5, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={includeRetractionAudit}
                    onChange={(e) =>
                      setIncludeRetractionAudit(e.target.checked)
                    }
                    className="h-3.5 w-3.5 accent-[var(--color-brand-accent)]"
                  />
                  Incluir auditoria Crossref de retratações/erratas em fontes
                  cadastradas com DOI
                </label>

                <button
                  type="submit"
                  disabled={runningScan}
                  className="inline-flex h-9 items-center gap-2 rounded-md bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
                >
                  {runningScan ? (
                    <>
                      <RefreshCw
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      Consultando bases científicas...
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      Executar monitoramento agora
                    </>
                  )}
                </button>
              </div>
            </form>

            {lastRunResult && (
              <div className="border-t border-[var(--color-border-subtle)] pt-3 text-xs">
                <p className="font-medium text-[var(--color-text-primary)]">
                  Diagnóstico da última execução ({lastRunResult.status}):
                </p>
                <ul className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-[var(--color-text-secondary)]">
                  {lastRunResult.providerDiagnostics.map((d) => (
                    <li
                      key={d.provider}
                      className="tabular-clinical rounded border border-[var(--color-border-subtle)] px-2 py-1"
                    >
                      <strong>{d.provider}</strong>: {d.status} ({d.fetched} reg. ·{" "}
                      {d.durationMs} ms)
                      {d.error ? ` — ${d.error}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 2. Filtros e Ordenacao da Fila Editorial */}
          <section aria-labelledby="filters-heading" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="filters-heading"
                className="text-sm font-semibold text-[var(--color-brand-primary)]"
              >
                Fila de alertas científicos ({filteredEvents.length} de{" "}
                {events.length})
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={filterNationalOnly}
                    onChange={(e) => setFilterNationalOnly(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--color-brand-accent)]"
                  />
                  Somente Brasil (MS/CONITEC/ANVISA/Soc. BR)
                </label>
                <label className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
                  <input
                    type="checkbox"
                    checked={filterPharmacologyOnly}
                    onChange={(e) => setFilterPharmacologyOnly(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--color-brand-accent)]"
                  />
                  Impacto farmacológico
                </label>
                <select
                  aria-label="Ordenação da fila de alertas"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as "priority" | "recent")
                  }
                  className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                >
                  <option value="priority">Prioridade clínica e data</option>
                  <option value="recent">Mais recentes</option>
                </select>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-medium text-[var(--color-brand-accent)] hover:underline"
                >
                  Limpar filtros
                </button>
              </div>
            </div>

            {/* Atalhos de priorizacao editorial (sem descarte automatico em massa) */}
            <div className="flex flex-wrap items-center gap-2 border-y border-[var(--color-border-subtle)] py-2 text-[11px]">
              <span className="font-mono text-[var(--color-text-muted)] uppercase">
                Priorização rápida ({triageSummary.pendingTotal} pendentes):
              </span>
              <button
                type="button"
                aria-pressed={filterPriorityOnly}
                onClick={() => {
                  setFilterPriorityOnly((v) => !v);
                  setFilterDuplicateTitleOnly(false);
                }}
                className={`rounded border px-2 py-0.5 font-medium transition-colors ${
                  filterPriorityOnly
                    ? "border-amber-700 bg-amber-100 text-amber-950 dark:border-amber-400 dark:bg-amber-950/60 dark:text-amber-100"
                    : "border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                }`}
              >
                Alta/Crítica ({triageSummary.highOrCritical})
              </button>
              {triageSummary.repeatedTitles > 0 && (
                <button
                  type="button"
                  aria-pressed={filterDuplicateTitleOnly}
                  onClick={() => {
                    setFilterDuplicateTitleOnly((v) => !v);
                    setFilterPriorityOnly(false);
                  }}
                  className={`rounded border px-2 py-0.5 font-medium transition-colors ${
                    filterDuplicateTitleOnly
                      ? "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                      : "border-[var(--color-border-strong)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                  }`}
                >
                  Títulos repetidos — preprint/publicado ({triageSummary.repeatedTitles})
                </button>
              )}
              <span className="text-[var(--color-text-muted)]">
                Baixo/Informativo: {triageSummary.lowOrInformative} (triagem secundária)
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="search"
                aria-label="Buscar alertas por título, DOI, PMID ou organização"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                placeholder="Filtrar por título, DOI, PMID ou organização..."
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              />

              <select
                aria-label="Filtrar por especialidade"
                value={filterSpecialtyId}
                onChange={(e) => setFilterSpecialtyId(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="">Especialidade: todas</option>
                {filterOptions.specialties.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por organização"
                value={filterOrganizationId}
                onChange={(e) => setFilterOrganizationId(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="">Organização: todas</option>
                {filterOptions.organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.acronym ? `${o.acronym} — ${o.name}` : o.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por tipo de documento"
                value={filterDocType}
                onChange={(e) => setFilterDocType(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="">Tipo de documento: todos</option>
                {MONITORING_DOCUMENT_TYPES.map((dt) => (
                  <option key={dt} value={dt}>
                    {MONITORING_DOCUMENT_TYPE_LABELS[dt]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por nível de impacto"
                value={filterImpact}
                onChange={(e) => setFilterImpact(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="">Impacto: todos</option>
                {MONITORING_IMPACT_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {MONITORING_IMPACT_LABELS[lvl]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por confiança da correspondência"
                value={filterConfidence}
                onChange={(e) => setFilterConfidence(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="">Confiança: todas</option>
                {MONITORING_MATCH_CONFIDENCES.map((c) => (
                  <option key={c} value={c}>
                    {MONITORING_MATCH_CONFIDENCE_LABELS[c]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por estado"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="">Estado: todos</option>
                {MONITORING_EVENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {MONITORING_EVENT_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por capítulo afetado"
                value={filterDiseaseId}
                onChange={(e) => setFilterDiseaseId(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="">Capítulo afetado: todos</option>
                {filterOptions.chapters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.specialtyName})
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar por período"
                value={filterPeriodDays}
                onChange={(e) => setFilterPeriodDays(e.target.value)}
                className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
              >
                <option value="all">Período: todo histórico</option>
                <option value="7">Últimos 7 dias</option>
                <option value="30">Últimos 30 dias</option>
                <option value="90">Últimos 90 dias</option>
              </select>
            </div>

            {/* 3. Lista Estruturada e Detalhamento Completo */}
            {filteredEvents.length === 0 ? (
              <div className="border-y border-[var(--color-border-subtle)] py-8 text-center text-xs text-[var(--color-text-muted)]">
                Nenhum alerta encontrado com os filtros atuais.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
                {filteredEvents.map((ev) => {
                  const isExpanded = expandedId === ev.id;
                  const details = ev.matchDetails;
                  const versionComp = details?.versionComparison ?? null;
                  const brCtx = details?.brazilianContext ?? null;
                  const rationale = details?.impactRationale ?? null;
                  const history = details?.decisionHistory ?? [];
                  const isClosed =
                    ev.status === "resolved" || ev.status === "dismissed";
                  const repeatedTitleCount = !CLOSED_STATUSES.has(ev.status)
                    ? (pendingTitleCounts.get(
                        (ev.discoveredTitle ?? ev.title).trim().toLowerCase(),
                      ) ?? 0)
                    : 0;

                  return (
                    <li key={ev.id} className="py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedId(isExpanded ? null : ev.id)
                          }
                          aria-expanded={isExpanded}
                          className="flex min-w-0 flex-1 items-start gap-2 text-left"
                        >
                          {isExpanded ? (
                            <ChevronDown
                              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
                              aria-hidden="true"
                            />
                          ) : (
                            <ChevronRight
                              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-text-muted)]"
                              aria-hidden="true"
                            />
                          )}
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span
                                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono font-medium uppercase ${impactToneClass(ev.impactLevel)}`}
                              >
                                {ev.impactLevel === "critical" && (
                                  <ShieldAlert
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                )}
                                {MONITORING_IMPACT_LABELS[ev.impactLevel]}
                              </span>
                              <span className="font-mono text-[var(--color-text-secondary)]">
                                {MONITORING_EVENT_STATUS_LABELS[ev.status]}
                              </span>
                              <span aria-hidden="true" className="opacity-40">
                                ·
                              </span>
                              <span className="text-[var(--color-text-secondary)]">
                                {
                                  MONITORING_MATCH_CONFIDENCE_LABELS[
                                    ev.matchConfidence as MonitoringMatchConfidence
                                  ]
                                }
                              </span>
                              {ev.nationalStage && (
                                <>
                                  <span aria-hidden="true" className="opacity-40">
                                    ·
                                  </span>
                                  <span className="font-medium text-[var(--color-brand-accent-foreground)]">
                                    {
                                      MONITORING_NATIONAL_STAGE_LABELS[
                                        ev.nationalStage
                                      ]
                                    }
                                  </span>
                                </>
                              )}
                              {ev.pharmacologyImpact && (
                                <>
                                  <span aria-hidden="true" className="opacity-40">
                                    ·
                                  </span>
                                  <span className="font-medium text-amber-800 dark:text-amber-300">
                                    Farmacologia
                                  </span>
                                </>
                              )}
                              {repeatedTitleCount > 1 && (
                                <>
                                  <span aria-hidden="true" className="opacity-40">
                                    ·
                                  </span>
                                  <span className="font-mono text-amber-800 dark:text-amber-300">
                                    Título repetido ({repeatedTitleCount}x)
                                  </span>
                                </>
                              )}
                              {ev.specialtyName && (
                                <>
                                  <span aria-hidden="true" className="opacity-40">
                                    ·
                                  </span>
                                  <span className="text-[var(--color-text-secondary)]">
                                    {ev.specialtyName}
                                  </span>
                                </>
                              )}
                            </div>

                            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                              {ev.title}
                            </p>
                            <p className="line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                              {ev.summary}
                            </p>

                            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-[var(--color-text-muted)]">
                              <span className="tabular-clinical">
                                Detectado em {formatBrDate(ev.detectedAt)}
                              </span>
                              <span>
                                {MONITORING_EVIDENCE_TIER_LABELS[ev.evidenceTier]}
                              </span>
                              <span className="tabular-clinical">
                                {ev.impactedChapters.length} capítulo(s) ·{" "}
                                {ev.impactedClaims.length} claim(s)
                              </span>
                              {ev.assignedToName && (
                                <span>Responsável: {ev.assignedToName}</span>
                              )}
                              {ev.discoveryProvider && (
                                <span className="font-mono uppercase">
                                  via {ev.discoveryProvider}
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-2 text-xs">
                          {ev.externalReferenceUrl && (
                            <a
                              href={ev.externalReferenceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-brand-accent)]"
                            >
                              Documento
                              <ExternalLink
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                            </a>
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 ml-6 space-y-5 border-l-2 border-[var(--color-border-subtle)] pl-4 text-xs">
                          <div className="grid gap-4 lg:grid-cols-2">
                            <div className="space-y-1.5">
                              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--color-brand-primary)] uppercase">
                                1. Informação extraída da fonte
                              </h3>
                              <dl className="space-y-1 text-[var(--color-text-secondary)]">
                                <div>
                                  <dt className="inline font-medium text-[var(--color-text-primary)]">
                                    Organização:{" "}
                                  </dt>
                                  <dd className="inline">
                                    {ev.organizationName ??
                                      "Não identificada no catálogo"}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="inline font-medium text-[var(--color-text-primary)]">
                                    Hierarquia / Tipo:{" "}
                                  </dt>
                                  <dd className="inline">
                                    {
                                      MONITORING_EVIDENCE_TIER_LABELS[
                                        ev.evidenceTier
                                      ]
                                    }
                                    {ev.documentType
                                      ? ` (${MONITORING_DOCUMENT_TYPE_LABELS[ev.documentType]})`
                                      : ""}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="inline font-medium text-[var(--color-text-primary)]">
                                    Identificadores:{" "}
                                  </dt>
                                  <dd className="tabular-clinical inline font-mono">
                                    {[
                                      ev.discoveredDoi
                                        ? `DOI ${ev.discoveredDoi}`
                                        : null,
                                      ev.discoveredPmid
                                        ? `PMID ${ev.discoveredPmid}`
                                        : null,
                                      ev.externalIdentifier &&
                                      ev.externalIdentifier !==
                                        ev.discoveredDoi &&
                                      ev.externalIdentifier !==
                                        ev.discoveredPmid
                                        ? ev.externalIdentifier
                                        : null,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ") || "Sem DOI/PMID"}
                                  </dd>
                                </div>
                                <div>
                                  <dt className="inline font-medium text-[var(--color-text-primary)]">
                                    Datas / Versão:{" "}
                                  </dt>
                                  <dd className="tabular-clinical inline">
                                    Publicação:{" "}
                                    {formatBrDate(ev.discoveredPublishedDate)} ·
                                    Atualização:{" "}
                                    {formatBrDate(ev.discoveredUpdatedDate)}
                                    {ev.discoveredVersion
                                      ? ` · Versão: ${ev.discoveredVersion}`
                                      : ""}
                                  </dd>
                                </div>
                                {(ev.sourceTitle || ev.previousSourceTitle) && (
                                  <div>
                                    <dt className="inline font-medium text-[var(--color-text-primary)]">
                                      Fonte cadastrada relacionada:{" "}
                                    </dt>
                                    <dd className="inline">
                                      {ev.previousSourceTitle ?? ev.sourceTitle}{" "}
                                      <Link
                                        href="/admin/fontes"
                                        className="font-medium text-[var(--color-brand-accent)] hover:underline"
                                      >
                                        (inspecionar em /admin/fontes)
                                      </Link>
                                    </dd>
                                  </div>
                                )}
                              </dl>
                            </div>

                            <div className="space-y-1.5">
                              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--color-brand-primary)] uppercase">
                                2. Confiança e justificativa automatizada
                              </h3>
                              <p className="text-[11px] text-[var(--color-text-muted)]">
                                Confiança da correspondência:{" "}
                                <strong className="text-[var(--color-text-primary)]">
                                  {
                                    MONITORING_MATCH_CONFIDENCE_LABELS[
                                      ev.matchConfidence
                                    ]
                                  }
                                </strong>{" "}
                                — não confunda confiança de correspondência com
                                força da evidência.
                              </p>
                              {rationale?.reasons &&
                              rationale.reasons.length > 0 ? (
                                <ul className="list-disc space-y-1 pl-4 text-[var(--color-text-secondary)]">
                                  {rationale.reasons.map((r) => (
                                    <li key={r}>{r}</li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-[var(--color-text-secondary)]">
                                  {ev.summary}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="grid gap-4 border-t border-[var(--color-border-subtle)] pt-4 lg:grid-cols-2">
                            <div className="space-y-2">
                              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--color-brand-primary)] uppercase">
                                3. Capítulos potencialmente afetados (
                                {ev.impactedChapters.length})
                              </h3>
                              {ev.impactedChapters.length === 0 ? (
                                <p className="text-[var(--color-text-muted)]">
                                  Nenhum capítulo atual diretamente associado
                                  por correspondência segura.
                                </p>
                              ) : (
                                <ul className="space-y-2">
                                  {ev.impactedChapters.map((ch) => {
                                    const matchMeta =
                                      details?.matchedChapters?.find(
                                        (m) => m.diseaseId === ch.id,
                                      );
                                    return (
                                      <li
                                        key={ch.id}
                                        className="space-y-1 border-l border-[var(--color-border-strong)] pl-3"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <span className="font-medium text-[var(--color-text-primary)]">
                                            {ch.name}
                                          </span>
                                          <Link
                                            href={`/admin/biblioteca/doencas/${ch.id}`}
                                            className="inline-flex items-center gap-0.5 font-medium text-[var(--color-brand-accent)] hover:underline"
                                          >
                                            Abrir edição
                                            <ArrowUpRight
                                              className="h-3 w-3"
                                              aria-hidden="true"
                                            />
                                          </Link>
                                        </div>
                                        <p className="text-[11px] text-[var(--color-text-muted)]">
                                          {ch.specialtyName} · Status:{" "}
                                          <strong>{ch.editorialStatus}</strong>
                                          {ch.hasPublishedSnapshot
                                            ? " · Possui snapshot publicado (preservado)"
                                            : " · Em rascunho"}
                                        </p>
                                        {matchMeta?.reasons.map((reason) => (
                                          <p
                                            key={reason}
                                            className="text-[11px] text-[var(--color-text-secondary)]"
                                          >
                                            Motivo: {reason}
                                          </p>
                                        ))}
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>

                            <div className="space-y-2">
                              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--color-brand-primary)] uppercase">
                                4. Afirmações clínicas (claims) selecionadas (
                                {ev.impactedClaims.length})
                              </h3>
                              {ev.impactedClaims.length === 0 ? (
                                <p className="text-[var(--color-text-muted)]">
                                  Nenhuma claim específica afetada com confiança
                                  suficiente (evita associações indiscriminadas).
                                </p>
                              ) : (
                                <ul className="space-y-2">
                                  {ev.impactedClaims.slice(0, 6).map((cl) => {
                                    const clMeta = details?.matchedClaims?.find(
                                      (m) => m.claimId === cl.id,
                                    );
                                    const brLabel = cl.brazilianAlignmentStatus
                                      ? BRAZILIAN_ALIGNMENT_LABELS[
                                          cl.brazilianAlignmentStatus as BrazilianAlignmentStatus
                                        ] ?? cl.brazilianAlignmentStatus
                                      : null;
                                    return (
                                      <li
                                        key={cl.id}
                                        className="space-y-0.5 border-l border-[var(--color-border-subtle)] pl-3"
                                      >
                                        <p className="text-[var(--color-text-primary)]">
                                          {cl.statementText.length > 160
                                            ? `${cl.statementText.slice(0, 157)}...`
                                            : cl.statementText}
                                        </p>
                                        <p className="text-[11px] text-[var(--color-text-muted)]">
                                          {cl.diseaseName}
                                          {brLabel
                                            ? ` · Brasil: ${brLabel}`
                                            : ""}
                                        </p>
                                        {clMeta?.reasons[0] && (
                                          <p className="text-[11px] text-[var(--color-text-secondary)]">
                                            {clMeta.reasons[0]}
                                          </p>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>
                          </div>

                          <div className="grid gap-4 border-t border-[var(--color-border-subtle)] pt-4 lg:grid-cols-2">
                            <div className="space-y-1.5">
                              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--color-brand-primary)] uppercase">
                                5. Comparação documental de versões
                              </h3>
                              <p className="font-medium text-[var(--color-text-primary)]">
                                Disponibilidade:{" "}
                                {
                                  COMPARISON_AVAILABILITY_LABELS[
                                    ev.comparisonAvailability
                                  ]
                                }
                              </p>
                              {versionComp ? (
                                <>
                                  <p className="text-[var(--color-text-secondary)]">
                                    {versionComp.automatedInterpretation}
                                  </p>
                                  {versionComp.metadataDiffs.length > 0 && (
                                    <table className="mt-1.5 w-full border-collapse text-[11px]">
                                      <thead>
                                        <tr className="border-b border-[var(--color-border-subtle)] text-left text-[var(--color-text-muted)]">
                                          <th className="py-1 pr-2 font-medium">
                                            Campo
                                          </th>
                                          <th className="py-1 pr-2 font-medium">
                                            Versão anterior
                                          </th>
                                          <th className="py-1 font-medium">
                                            Nova descoberta
                                          </th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[var(--color-border-subtle)]">
                                        {versionComp.metadataDiffs.map(
                                          (diff) => (
                                            <tr key={diff.field}>
                                              <td className="py-1 pr-2 font-medium text-[var(--color-text-primary)]">
                                                {diff.field}
                                              </td>
                                              <td className="py-1 pr-2 text-[var(--color-text-muted)]">
                                                {diff.previous ?? "—"}
                                              </td>
                                              <td className="py-1 text-[var(--color-text-primary)]">
                                                {diff.current ?? "—"}
                                              </td>
                                            </tr>
                                          ),
                                        )}
                                      </tbody>
                                    </table>
                                  )}
                                  <p className="pt-1 text-[11px] text-amber-800 dark:text-amber-300">
                                    Limitação: {versionComp.limitationNote}
                                  </p>
                                </>
                              ) : (
                                <p className="text-[var(--color-text-muted)]">
                                  Verifique os documentos originais antes de
                                  alterar recomendações.
                                </p>
                              )}
                            </div>

                            <div className="space-y-1.5">
                              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--color-brand-primary)] uppercase">
                                6. Diferenciação Brasil × Internacional
                              </h3>
                              {brCtx ? (
                                <div className="space-y-1 text-[var(--color-text-secondary)]">
                                  {brCtx.internationalGuidelineNote && (
                                    <p>
                                      <strong className="text-[var(--color-text-primary)]">
                                        Internacional:{" "}
                                      </strong>
                                      {brCtx.internationalGuidelineNote}
                                    </p>
                                  )}
                                  {brCtx.brazilianGuidelineNotes.length > 0 && (
                                    <p>
                                      <strong className="text-[var(--color-text-primary)]">
                                        Sociedade brasileira:{" "}
                                      </strong>
                                      {brCtx.brazilianGuidelineNotes.join(" | ")}
                                    </p>
                                  )}
                                  {brCtx.pcdtNotes.length > 0 && (
                                    <p>
                                      <strong className="text-[var(--color-text-primary)]">
                                        PCDT / MS:{" "}
                                      </strong>
                                      {brCtx.pcdtNotes.join(" | ")}
                                    </p>
                                  )}
                                  {brCtx.conitecNotes.length > 0 && (
                                    <p>
                                      <strong className="text-[var(--color-text-primary)]">
                                        CONITEC:{" "}
                                      </strong>
                                      {brCtx.conitecNotes.join(" | ")}
                                    </p>
                                  )}
                                  {brCtx.anvisaNotes.length > 0 && (
                                    <p>
                                      <strong className="text-[var(--color-text-primary)]">
                                        ANVISA:{" "}
                                      </strong>
                                      {brCtx.anvisaNotes.join(" | ")}
                                    </p>
                                  )}
                                  {brCtx.susIncorporationNotes.length > 0 && (
                                    <p>
                                      <strong className="text-[var(--color-text-primary)]">
                                        Incorporação SUS:{" "}
                                      </strong>
                                      {brCtx.susIncorporationNotes.join(" | ")}
                                    </p>
                                  )}
                                  <p className="pt-1 text-[11px] text-[var(--color-text-muted)]">
                                    {brCtx.separationDisclaimer}
                                  </p>
                                </div>
                              ) : (
                                <p className="text-[var(--color-text-muted)]">
                                  Diretriz internacional não altera
                                  automaticamente PCDT/CONITEC nem avaliações
                                  brasileiras. Registro ANVISA não implica
                                  incorporação ao SUS.
                                </p>
                              )}
                            </div>
                          </div>

                          {!isClosed && (
                            <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-4">
                              <h3 className="font-mono text-[11px] font-semibold tracking-wider text-[var(--color-brand-primary)] uppercase">
                                7. Decisão e triagem editorial (auditável)
                              </h3>
                              <div className="grid gap-3 sm:grid-cols-3">
                                <select
                                  aria-label="Revisar nível de impacto"
                                  value={
                                    impactOverride[ev.id] ?? ev.impactLevel
                                  }
                                  onChange={(e) =>
                                    setImpactOverride((prev) => ({
                                      ...prev,
                                      [ev.id]: e.target
                                        .value as MonitoringImpactLevel,
                                    }))
                                  }
                                  className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                                >
                                  {MONITORING_IMPACT_LEVELS.map((lvl) => (
                                    <option key={lvl} value={lvl}>
                                      Revisar impacto:{" "}
                                      {MONITORING_IMPACT_LABELS[lvl]}
                                    </option>
                                  ))}
                                </select>

                                <input
                                  type="text"
                                  value={triageNotes[ev.id] ?? ""}
                                  onChange={(e) =>
                                    setTriageNotes((prev) => ({
                                      ...prev,
                                      [ev.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Justificativa / nota editorial (obrigatória ao descartar ou sem alteração)"
                                  className="h-8 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs sm:col-span-2"
                                />
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleTriage(ev, "under_review")
                                  }
                                  className="rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-xs font-medium hover:border-[var(--color-brand-accent)]"
                                >
                                  Marcar em análise
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleTriage(ev, "action_required")
                                  }
                                  className="inline-flex items-center gap-1 rounded border border-amber-600/50 bg-amber-50/70 px-2.5 py-1 text-xs font-medium text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                                >
                                  <AlertTriangle
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                  Solicitar revisão clínica
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleTriage(ev, "no_content_change")
                                  }
                                  className="rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-xs font-medium"
                                >
                                  Sem alteração de conteúdo
                                </button>
                                {canCloseAlerts && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleTriage(ev, "resolved")
                                      }
                                      className="rounded bg-[var(--color-brand-primary)] px-3 py-1 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
                                    >
                                      Resolver após atualização
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleTriage(ev, "dismissed")
                                      }
                                      className="rounded border border-red-600/40 px-2.5 py-1 text-xs font-medium text-red-800 dark:text-red-300"
                                    >
                                      Descartar (preservar histórico)
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          )}

                          {(history.length > 0 || ev.resolutionNotes) && (
                            <div className="space-y-1.5 border-t border-[var(--color-border-subtle)] pt-3">
                              <h3 className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                                <History
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                Histórico auditável de decisões ({history.length})
                              </h3>
                              {history.length > 0 ? (
                                <ul className="space-y-1 text-[11px] text-[var(--color-text-secondary)]">
                                  {history.map((h, idx) => (
                                    <li key={`${h.at}-${idx}`}>
                                      <span className="tabular-clinical font-mono text-[var(--color-text-muted)]">
                                        {formatBrDateTime(h.at)}
                                      </span>{" "}
                                      · <strong>{h.actorRole}</strong>:{" "}
                                      {h.previousStatus} →{" "}
                                      <strong>{h.nextStatus}</strong>
                                      {h.nextImpactLevel
                                        ? ` (impacto: ${h.previousImpactLevel} → ${h.nextImpactLevel})`
                                        : ""}
                                      {h.note ? ` — "${h.note}"` : ""}
                                    </li>
                                  ))}
                                </ul>
                              ) : (
                                <p className="text-[11px] text-[var(--color-text-secondary)]">
                                  Nota de encerramento: {ev.resolutionNotes}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 4. Historico de Execucoes do Motor */}
          <section
            aria-labelledby="runs-heading"
            className="space-y-3 border-t border-[var(--color-border-subtle)] pt-6"
          >
            <h2
              id="runs-heading"
              className="text-sm font-semibold text-[var(--color-brand-primary)]"
            >
              Execuções recentes de monitoramento ({runs.length})
            </h2>
            {runs.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                Nenhuma varredura automática registrada ainda.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--color-border-subtle)] text-[11px] text-[var(--color-text-muted)]">
                      <th className="py-2 pr-3 font-medium">Data / Hora</th>
                      <th className="py-2 pr-3 font-medium">Modo / Provedores</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      <th className="py-2 pr-3 font-medium">Coletados</th>
                      <th className="py-2 pr-3 font-medium">Dedupl. / Filtr.</th>
                      <th className="py-2 font-medium">Alertas (novos/atual.)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border-subtle)]">
                    {runs.map((r) => (
                      <tr key={r.id}>
                        <td className="tabular-clinical py-2 pr-3 font-mono text-[11px]">
                          {formatBrDateTime(r.startedAt)}
                        </td>
                        <td className="py-2 pr-3">
                          <span className="font-medium">{r.triggerMode}</span> ·{" "}
                          <span className="text-[var(--color-text-secondary)]">
                            {r.providers.join(", ") || "—"}
                          </span>
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px]">
                          {r.status}
                        </td>
                        <td className="tabular-clinical py-2 pr-3 font-mono">
                          {r.discoveredCount}
                        </td>
                        <td className="tabular-clinical py-2 pr-3 font-mono">
                          {r.deduplicatedCount}
                        </td>
                        <td className="tabular-clinical py-2 font-mono">
                          +{r.alertsCreatedCount} / ~{r.alertsUpdatedCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 5. Registro Manual de Alerta */}
          <details className="border-t border-[var(--color-border-subtle)] pt-4">
            <summary className="cursor-pointer text-xs font-semibold text-[var(--color-brand-primary)]">
              Registrar alerta editorial manualmente (CONITEC, PCDT, DOU, ANVISA ou
              errata)
            </summary>
            <form
              onSubmit={handleCreateManual}
              className="mt-4 max-w-3xl space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={manualEventType}
                  onChange={(e) => setManualEventType(e.target.value)}
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                >
                  <option value="guideline_update">Atualização de diretriz</option>
                  <option value="new_pcdt">Novo PCDT / atualização MS</option>
                  <option value="conitec_decision">Decisão CONITEC</option>
                  <option value="rename_update">Atualização RENAME</option>
                  <option value="anvisa_safety_alert">
                    Alerta de segurança ANVISA
                  </option>
                  <option value="retraction">Retratação de estudo</option>
                  <option value="erratum">Errata / correção</option>
                </select>

                <select
                  value={manualImpactLevel}
                  onChange={(e) =>
                    setManualImpactLevel(e.target.value as MonitoringImpactLevel)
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
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Título objetivo da atualização ou alerta *"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
                />

                <input
                  type="url"
                  value={manualExternalUrl}
                  onChange={(e) => setManualExternalUrl(e.target.value)}
                  placeholder="URL oficial do comunicado / publicação (https://...)"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
                />
              </div>

              <textarea
                required
                rows={3}
                value={manualSummary}
                onChange={(e) => setManualSummary(e.target.value)}
                placeholder="Descreva o impacto clínico/regulatório detectado *"
                className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
              />

              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center rounded-md bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
              >
                Abrir alerta manual
              </button>
            </form>
          </details>
        </div>
      )}
    </div>
  );
}
