"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { AuthenticatedActorRole } from "@/db/actor";
import type {
  AdminDiseaseDetailData,
  AdminSourceItem,
} from "@/services/admin";
import {
  DISEASE_SECTION_LABELS,
  DISEASE_SECTION_TYPES,
  SOURCE_TYPE_LABELS,
  SOURCE_TYPES,
  THERAPEUTIC_CARE_SETTING_LABELS,
  THERAPEUTIC_LINE_CARE_SETTINGS,
  THERAPEUTIC_LINE_CATEGORIES,
  THERAPEUTIC_LINE_CATEGORY_LABELS,
  type ClinicalSourceType,
  type DiseaseSectionType,
  type TherapeuticLineCareSetting,
  type TherapeuticLineCategory,
} from "@/services/library/snapshot";
import { AdminStatusBadge } from "./AdminStatusBadge";

type EditorTab =
  | "identity"
  | "sections"
  | "therapeutic"
  | "references"
  | "workflow";

export interface DiseaseEditorWorkspaceProps {
  readonly actorId: string;
  readonly actorRole: AuthenticatedActorRole;
  readonly detail: AdminDiseaseDetailData;
  readonly allSources: readonly AdminSourceItem[];
}

function parseList(raw: string): string[] {
  return raw
    .split(/[,;\n]+/)
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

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

const SNIPPETS = [
  { label: "Subtítulo", insert: "\n### Subtítulo clínico\n" },
  { label: "Lista", insert: "\n- Critério 1\n- Critério 2\n" },
  {
    label: "Tabela",
    insert:
      "\n| Parâmetro | Referência | Conduta |\n| --- | --- | --- |\n| Item A | Valor | Observação |\n",
  },
  {
    label: "Importante",
    insert: "\n> [!IMPORTANT] Informação clínica relevante para a conduta.\n",
  },
  {
    label: "Alerta",
    insert: "\n> [!WARNING] Sinal de alerta ou contraindicação crítica.\n",
  },
] as const;

export function DiseaseEditorWorkspace({
  actorId,
  actorRole,
  detail,
  allSources,
}: DiseaseEditorWorkspaceProps) {
  const router = useRouter();
  const { disease } = detail;
  const isReviewer = actorRole === "clinical_reviewer" || actorRole === "admin";
  const isEditorLocked =
    actorRole === "editor" &&
    (disease.publishedVersionId !== null ||
      disease.editorialStatus === "published" ||
      disease.editorialStatus === "archived");

  const [activeTab, setActiveTab] = useState<EditorTab>("identity");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  // --- Aba 1: Identificacao ---
  const [specialtyId, setSpecialtyId] = useState(disease.specialtyId);
  const [parentId, setParentId] = useState(disease.parentId ?? "");
  const [name, setName] = useState(disease.name);
  const [slug, setSlug] = useState(disease.slug);
  const [summary, setSummary] = useState(disease.summary);
  const [icd10Raw, setIcd10Raw] = useState(disease.icd10Codes.join(", "));
  const [synonymsRaw, setSynonymsRaw] = useState(disease.synonyms.join(", "));
  const [popularTermsRaw, setPopularTermsRaw] = useState(
    disease.popularTerms.join(", "),
  );
  const [sortOrder, setSortOrder] = useState(disease.sortOrder);
  const [visibility, setVisibility] = useState(disease.visibility);

  const filteredParents = useMemo(
    () => detail.availableParents.filter((p) => p.specialtyId === specialtyId),
    [detail.availableParents, specialtyId],
  );

  // --- Aba 2: Secoes Clinicas ---
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [secType, setSecType] = useState<DiseaseSectionType>("definition");
  const [secTitle, setSecTitle] = useState("");
  const [secContent, setSecContent] = useState("");
  const [secCopyable, setSecCopyable] = useState("");

  // --- Aba 3: Linhas Terapeuticas ---
  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [lineCategory, setLineCategory] =
    useState<TherapeuticLineCategory>("first_line");
  const [lineCareSetting, setLineCareSetting] =
    useState<TherapeuticLineCareSetting>("outpatient");
  const [lineTitle, setLineTitle] = useState("");
  const [lineRationale, setLineRationale] = useState("");
  const [lineContra, setLineContra] = useState("");
  const [lineMeds, setLineMeds] = useState<
    Array<{ medicationId: string; roleNote: string }>
  >([]);
  const [selectedMedToAdd, setSelectedMedToAdd] = useState(
    detail.availableMedications[0]?.id ?? "",
  );

  // --- Aba 4: Referencias ---
  const [sourceQuery, setSourceQuery] = useState("");
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [citationDetail, setCitationDetail] = useState("");
  const [showNewSourceForm, setShowNewSourceForm] = useState(false);
  const [newSrcInstitution, setNewSrcInstitution] = useState("");
  const [newSrcTitle, setNewSrcTitle] = useState("");
  const [newSrcAuthors, setNewSrcAuthors] = useState("");
  const [newSrcDoi, setNewSrcDoi] = useState("");
  const [newSrcType, setNewSrcType] =
    useState<ClinicalSourceType>("clinical_guideline");
  const [newSrcYear, setNewSrcYear] = useState(new Date().getUTCFullYear());
  const [newSrcVersion, setNewSrcVersion] = useState("");
  const [newSrcUrl, setNewSrcUrl] = useState("");
  const [newSrcAccessed, setNewSrcAccessed] = useState(
    new Date().toISOString().slice(0, 10),
  );

  // --- Aba 5: Fluxo Editorial ---
  const [submissionNote, setSubmissionNote] = useState("");
  const [reviewJustification, setReviewJustification] = useState("");
  const [publishSummary, setPublishSummary] = useState("");
  const [publishVisibility, setPublishVisibility] = useState(disease.visibility);
  const [restoreVersionId, setRestoreVersionId] = useState(
    detail.versions[0]?.id ?? "",
  );
  const [restoreJustification, setRestoreJustification] = useState("");

  const filteredSources = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    const linkedIds = new Set(detail.linkedSources.map((s) => s.sourceId));
    return allSources.filter((src) => {
      if (linkedIds.has(src.id)) return false;
      if (!q) return true;
      return `${src.title} ${src.institution} ${src.authors ?? ""} ${src.doi ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [allSources, detail.linkedSources, sourceQuery]);

  async function apiCall(
    url: string,
    init: RequestInit,
    successText: string,
  ): Promise<boolean> {
    setBusy(true);
    setFeedback(null);
    try {
      const response = await fetch(url, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(init.headers ?? {}),
        },
      });
      const data = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!response.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Não foi possível concluir a operação.",
        });
        return false;
      }
      setFeedback({ kind: "ok", text: successText });
      router.refresh();
      return true;
    } catch {
      setFeedback({
        kind: "error",
        text: "Erro de comunicação com o servidor.",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveIdentity(e: React.FormEvent) {
    e.preventDefault();
    await apiCall(
      `/api/admin/diseases/${disease.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          specialtyId,
          parentId: parentId || null,
          name,
          slug,
          summary,
          icd10Codes: parseList(icd10Raw),
          synonyms: parseList(synonymsRaw),
          popularTerms: parseList(popularTermsRaw),
          sortOrder: Number.isFinite(sortOrder) ? sortOrder : 0,
          ...(isReviewer ? { visibility } : {}),
        }),
      },
      "Identificação e organização salvas com sucesso.",
    );
  }

  function startEditSection(sec: AdminDiseaseDetailData["sections"][number]) {
    setEditingSectionId(sec.id);
    setSecType(sec.sectionType);
    setSecTitle(sec.title);
    setSecContent(sec.contentMd);
    setSecCopyable(sec.copyableText ?? "");
  }

  function resetSectionForm() {
    setEditingSectionId(null);
    setSecType("definition");
    setSecTitle("");
    setSecContent("");
    setSecCopyable("");
  }

  async function handleSaveSection(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      sectionType: secType,
      title: secTitle,
      contentMd: secContent,
      copyableText: secCopyable || null,
    };

    const ok = editingSectionId
      ? await apiCall(
          `/api/admin/diseases/${disease.id}/sections/${editingSectionId}`,
          { method: "PATCH", body: JSON.stringify(payload) },
          "Seção clínica atualizada.",
        )
      : await apiCall(
          `/api/admin/diseases/${disease.id}/sections`,
          { method: "POST", body: JSON.stringify(payload) },
          "Seção clínica adicionada.",
        );
    if (ok) resetSectionForm();
  }

  async function handleMoveSection(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= detail.sections.length) return;
    const ids = detail.sections.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(targetIndex, 0, moved);

    await apiCall(
      `/api/admin/diseases/${disease.id}/sections`,
      { method: "PUT", body: JSON.stringify({ orderedSectionIds: ids }) },
      "Ordem das seções atualizada.",
    );
  }

  function startEditLine(
    line: AdminDiseaseDetailData["therapeuticLines"][number],
  ) {
    setEditingLineId(line.id);
    setLineCategory(line.lineCategory);
    setLineCareSetting(line.careSetting);
    setLineTitle(line.title);
    setLineRationale(line.clinicalRationale);
    setLineContra(line.contraindicationsNotes ?? "");
    setLineMeds(
      line.medications.map((m) => ({
        medicationId: m.medicationId,
        roleNote: m.roleNote ?? "",
      })),
    );
  }

  function resetLineForm() {
    setEditingLineId(null);
    setLineCategory("first_line");
    setLineCareSetting("outpatient");
    setLineTitle("");
    setLineRationale("");
    setLineContra("");
    setLineMeds([]);
  }

  async function handleSaveLine(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      lineCategory,
      careSetting: lineCareSetting,
      title: lineTitle,
      clinicalRationale: lineRationale,
      contraindicationsNotes: lineContra || null,
      medications: lineMeds.map((m) => ({
        medicationId: m.medicationId,
        roleNote: m.roleNote || null,
      })),
    };

    const ok = editingLineId
      ? await apiCall(
          `/api/admin/diseases/${disease.id}/therapeutic-lines/${editingLineId}`,
          { method: "PATCH", body: JSON.stringify(payload) },
          "Linha terapêutica atualizada.",
        )
      : await apiCall(
          `/api/admin/diseases/${disease.id}/therapeutic-lines`,
          { method: "POST", body: JSON.stringify(payload) },
          "Linha terapêutica adicionada.",
        );
    if (ok) resetLineForm();
  }

  async function handleAttachSource(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSourceId) return;
    const ok = await apiCall(
      `/api/admin/diseases/${disease.id}/sources`,
      {
        method: "POST",
        body: JSON.stringify({
          sourceId: selectedSourceId,
          citationDetail: citationDetail || null,
        }),
      },
      "Referência científica vinculada ao capítulo.",
    );
    if (ok) {
      setSelectedSourceId("");
      setCitationDetail("");
    }
  }

  async function handleCreateAndAttachSource(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const createRes = await fetch("/api/admin/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institution: newSrcInstitution,
          title: newSrcTitle,
          authors: newSrcAuthors || null,
          doi: newSrcDoi || null,
          sourceType: newSrcType,
          publicationYear: Number(newSrcYear),
          versionLabel: newSrcVersion || null,
          url: newSrcUrl || null,
          accessedAt: new Date(`${newSrcAccessed}T12:00:00Z`).toISOString(),
        }),
      });
      const created = (await createRes.json().catch(() => null)) as {
        id?: string;
        message?: string;
      } | null;
      if (!createRes.ok || !created?.id) {
        setFeedback({
          kind: "error",
          text: created?.message ?? "Não foi possível cadastrar a fonte.",
        });
        return;
      }

      const attachRes = await fetch(`/api/admin/diseases/${disease.id}/sources`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceId: created.id,
          citationDetail: citationDetail || null,
        }),
      });
      if (!attachRes.ok) {
        setFeedback({
          kind: "error",
          text: "Fonte cadastrada, mas houve falha ao vincular ao capítulo.",
        });
        router.refresh();
        return;
      }

      setShowNewSourceForm(false);
      setNewSrcInstitution("");
      setNewSrcTitle("");
      setNewSrcAuthors("");
      setNewSrcDoi("");
      setNewSrcVersion("");
      setNewSrcUrl("");
      setCitationDetail("");
      setFeedback({
        kind: "ok",
        text: "Nova referência cadastrada e vinculada ao capítulo.",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function runWorkflow(action: string, payload: unknown, okText: string) {
    await apiCall(
      `/api/admin/diseases/${disease.id}/workflow`,
      {
        method: "POST",
        body: JSON.stringify({ action, payload }),
      },
      okText,
    );
  }

  const isSelfAuthored =
    disease.lastEditedBy === actorId ||
    disease.submittedForReviewBy === actorId;
  const reviewerBlockedByIndependence =
    actorRole === "clinical_reviewer" && isSelfAuthored;

  const tabs: Array<{ id: EditorTab; label: string; count?: number }> = [
    { id: "identity", label: "Identificação" },
    { id: "sections", label: "Seções clínicas", count: detail.sections.length },
    {
      id: "therapeutic",
      label: "Linhas terapêuticas",
      count: detail.therapeuticLines.length,
    },
    {
      id: "references",
      label: "Referências",
      count: detail.linkedSources.length,
    },
    { id: "workflow", label: "Revisão e publicação" },
  ];

  return (
    <div className="space-y-6">
      {/* Cabecalho do capitulo no editor */}
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
              {disease.specialtyName} · /{disease.specialtySlug}/{disease.slug}
            </p>
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
              {disease.name}
            </h1>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <AdminStatusBadge
                editorialStatus={disease.editorialStatus}
                reviewDecision={disease.reviewDecision}
              />
              <span className="tabular-clinical font-mono text-[var(--color-text-muted)]">
                {disease.currentVersion > 0
                  ? `Versão publicada: v${disease.currentVersion}`
                  : "Ainda não publicado"}
              </span>
              {disease.hasUnpublishedChanges && (
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Alterações pendentes de publicação
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/biblioteca/doencas/${disease.id}/preview`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              Pré-visualizar
            </Link>
            {disease.publishedVersionId && (
              <Link
                href={`/biblioteca/${disease.specialtySlug}/${disease.slug}`}
                className="inline-flex h-9 items-center rounded-md border border-[var(--color-border-subtle)] px-3 text-xs font-medium text-[var(--color-brand-accent-foreground)] hover:bg-[var(--color-surface-subtle)]"
              >
                Abrir página pública
              </Link>
            )}
          </div>
        </div>

        {disease.reviewDecision === "changes_requested" &&
          disease.reviewNotes && (
            <div
              role="note"
              className="border-l-2 border-amber-600 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100"
            >
              <p className="font-semibold">
                Correção solicitada pela revisão clínica:
              </p>
              <p className="mt-1">{disease.reviewNotes}</p>
            </div>
          )}

        {isEditorLocked && (
          <div className="border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-3 text-xs text-[var(--color-text-secondary)]">
            Este capítulo já possui versão publicada ou está arquivado. Pelas
            regras de governança editorial, apenas revisores clínicos ou
            administradores podem editar diretamente entidades publicadas.
          </div>
        )}
      </header>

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

      {/* Abas limpas do editor */}
      <div
        role="tablist"
        aria-label="Seções do editor clínico"
        className="flex flex-wrap gap-1 border-b border-[var(--color-border-subtle)] pb-2"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-[var(--color-brand-accent-soft)] text-[var(--color-brand-primary)]"
                  : "text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]"
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span className="tabular-clinical font-mono text-[10px] opacity-75">
                  ({tab.count})
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* === ABA 1: IDENTIFICACAO & HIERARQUIA === */}
      {activeTab === "identity" && (
        <form onSubmit={handleSaveIdentity} className="max-w-3xl space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Especialidade *
              </span>
              <select
                value={specialtyId}
                disabled={isEditorLocked}
                onChange={(e) => {
                  setSpecialtyId(e.target.value);
                  setParentId("");
                }}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {detail.availableSpecialties.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Capítulo pai (organização hierárquica)
              </span>
              <select
                value={parentId}
                disabled={isEditorLocked}
                onChange={(e) => setParentId(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                <option value="">Capítulo principal (nível raiz)</option>
                {filteredParents.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Título clínico *
              </span>
              <input
                type="text"
                required
                disabled={isEditorLocked}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </label>

            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Slug *
              </span>
              <input
                type="text"
                required
                disabled={isEditorLocked}
                value={slug}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
              />
            </label>
          </div>

          <label className="block space-y-1.5 text-xs">
            <span className="font-medium text-[var(--color-text-primary)]">
              Resumo editorial *
            </span>
            <textarea
              required
              rows={3}
              disabled={isEditorLocked}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-3 text-xs leading-relaxed"
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                CID-10
              </span>
              <input
                type="text"
                disabled={isEditorLocked}
                value={icd10Raw}
                onChange={(e) => setIcd10Raw(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Sinônimos
              </span>
              <input
                type="text"
                disabled={isEditorLocked}
                value={synonymsRaw}
                onChange={(e) => setSynonymsRaw(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Termos populares
              </span>
              <input
                type="text"
                disabled={isEditorLocked}
                value={popularTermsRaw}
                onChange={(e) => setPopularTermsRaw(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Ordem na biblioteca
              </span>
              <input
                type="number"
                min={0}
                disabled={isEditorLocked}
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                className="tabular-clinical h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
              />
            </label>
            <label className="space-y-1.5 text-xs">
              <span className="font-medium text-[var(--color-text-primary)]">
                Visibilidade
              </span>
              <select
                value={visibility}
                disabled={!isReviewer}
                onChange={(e) =>
                  setVisibility(
                    e.target.value as "authenticated_only" | "public_selected",
                  )
                }
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs disabled:opacity-60"
              >
                <option value="authenticated_only">
                  Exclusivo para usuários autenticados
                </option>
                <option value="public_selected">
                  Acesso público selecionado
                </option>
              </select>
            </label>
          </div>

          {!isEditorLocked && (
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-60"
            >
              {busy ? "Salvando..." : "Salvar identificação"}
            </button>
          )}
        </form>
      )}

      {/* === ABA 2: SECOES CLINICAS === */}
      {activeTab === "sections" && (
        <div className="space-y-6">
          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {detail.sections.length === 0 ? (
              <p className="py-4 text-xs text-[var(--color-text-muted)]">
                Nenhuma seção cadastrada. Adicione ao menos uma seção clínica
                antes de enviar para revisão.
              </p>
            ) : (
              detail.sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-text-muted)] uppercase">
                      {String(idx + 1).padStart(2, "0")} ·{" "}
                      {DISEASE_SECTION_LABELS[sec.sectionType]}
                    </p>
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {sec.title}
                    </p>
                    <p className="line-clamp-2 text-xs text-[var(--color-text-secondary)]">
                      {sec.contentMd}
                    </p>
                  </div>

                  {!isEditorLocked && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy || idx === 0}
                        onClick={() => void handleMoveSection(idx, -1)}
                        aria-label={`Mover seção ${sec.title} para cima`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy || idx === detail.sections.length - 1}
                        onClick={() => void handleMoveSection(idx, 1)}
                        aria-label={`Mover seção ${sec.title} para baixo`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditSection(sec)}
                        className="inline-flex h-8 items-center rounded border border-[var(--color-border-subtle)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void apiCall(
                            `/api/admin/diseases/${disease.id}/sections/${sec.id}`,
                            { method: "DELETE" },
                            "Seção removida.",
                          )
                        }
                        aria-label={`Remover seção ${sec.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--color-border-subtle)] text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {!isEditorLocked && (
            <form
              onSubmit={handleSaveSection}
              className="max-w-3xl space-y-4 border-t border-[var(--color-border-subtle)] pt-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                  {editingSectionId
                    ? "Editar seção selecionada"
                    : "Adicionar nova seção clínica"}
                </h2>
                {editingSectionId && (
                  <button
                    type="button"
                    onClick={resetSectionForm}
                    className="text-xs text-[var(--color-text-secondary)] underline"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-[var(--color-text-primary)]">
                    Tipo de seção *
                  </span>
                  <select
                    value={secType}
                    onChange={(e) => {
                      const next = e.target.value as DiseaseSectionType;
                      setSecType(next);
                      if (!secTitle.trim()) {
                        setSecTitle(DISEASE_SECTION_LABELS[next]);
                      }
                    }}
                    className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                  >
                    {DISEASE_SECTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {DISEASE_SECTION_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-medium text-[var(--color-text-primary)]">
                    Título exibido *
                  </span>
                  <input
                    type="text"
                    required
                    value={secTitle}
                    onChange={(e) => setSecTitle(e.target.value)}
                    placeholder="Ex.: Diagnóstico e critérios objetivos"
                    className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                  />
                </label>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[var(--color-text-primary)]">
                    Conteúdo clínico estruturado (Markdown seguro) *
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {SNIPPETS.map((snippet) => (
                      <button
                        key={snippet.label}
                        type="button"
                        onClick={() =>
                          setSecContent((prev) => `${prev}${snippet.insert}`)
                        }
                        className="rounded border border-[var(--color-border-subtle)] px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]"
                      >
                        + {snippet.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  required
                  rows={8}
                  value={secContent}
                  onChange={(e) => setSecContent(e.target.value)}
                  placeholder="Redija a síntese clínica original. Suporta **negrito**, `doses/valores`, listas, tabelas Markdown e alertas (> [!IMPORTANT] ou > [!WARNING])."
                  className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-3 font-mono text-xs leading-relaxed"
                />
              </div>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium text-[var(--color-text-primary)]">
                  Texto alternativo limpo para cópia (opcional)
                </span>
                <textarea
                  rows={2}
                  value={secCopyable}
                  onChange={(e) => setSecCopyable(e.target.value)}
                  placeholder="Se vazio, o sistema gera automaticamente texto puro limpo a partir do conteúdo acima."
                  className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {editingSectionId ? "Salvar seção" : "Adicionar seção"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* === ABA 3: LINHAS TERAPEUTICAS === */}
      {activeTab === "therapeutic" && (
        <div className="space-y-6">
          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {detail.therapeuticLines.length === 0 ? (
              <p className="py-4 text-xs text-[var(--color-text-muted)]">
                Nenhuma linha terapêutica estruturada cadastrada neste capítulo.
              </p>
            ) : (
              detail.therapeuticLines.map((line) => (
                <div
                  key={line.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-mono text-[10px] tracking-[0.1em] text-[var(--color-brand-accent-foreground)] uppercase">
                      {THERAPEUTIC_LINE_CATEGORY_LABELS[line.lineCategory]} ·{" "}
                      {THERAPEUTIC_CARE_SETTING_LABELS[line.careSetting]}
                    </p>
                    <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {line.title}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {line.clinicalRationale}
                    </p>
                    {line.medications.length > 0 && (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        Medicamentos vinculados:{" "}
                        {line.medications
                          .map((m) =>
                            m.roleNote
                              ? `${m.genericName} (${m.roleNote})`
                              : m.genericName,
                          )
                          .join(" · ")}
                      </p>
                    )}
                  </div>

                  {!isEditorLocked && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEditLine(line)}
                        className="inline-flex h-8 items-center rounded border border-[var(--color-border-subtle)] px-2.5 text-xs font-medium"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void apiCall(
                            `/api/admin/diseases/${disease.id}/therapeutic-lines/${line.id}`,
                            { method: "DELETE" },
                            "Linha terapêutica removida.",
                          )
                        }
                        aria-label={`Remover linha ${line.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded border border-[var(--color-border-subtle)] text-red-700 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {!isEditorLocked && (
            <form
              onSubmit={handleSaveLine}
              className="max-w-3xl space-y-4 border-t border-[var(--color-border-subtle)] pt-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                  {editingLineId
                    ? "Editar linha terapêutica"
                    : "Adicionar linha terapêutica"}
                </h2>
                {editingLineId && (
                  <button
                    type="button"
                    onClick={resetLineForm}
                    className="text-xs text-[var(--color-text-secondary)] underline"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs">
                  <span className="font-medium">Categoria terapêutica *</span>
                  <select
                    value={lineCategory}
                    onChange={(e) =>
                      setLineCategory(e.target.value as TherapeuticLineCategory)
                    }
                    className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                  >
                    {THERAPEUTIC_LINE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {THERAPEUTIC_LINE_CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-medium">Contexto assistencial *</span>
                  <select
                    value={lineCareSetting}
                    onChange={(e) =>
                      setLineCareSetting(
                        e.target.value as TherapeuticLineCareSetting,
                      )
                    }
                    className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                  >
                    {THERAPEUTIC_LINE_CARE_SETTINGS.map((s) => (
                      <option key={s} value={s}>
                        {THERAPEUTIC_CARE_SETTING_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium">Título da conduta *</span>
                <input
                  type="text"
                  required
                  value={lineTitle}
                  onChange={(e) => setLineTitle(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium">
                  Recomendação e racional clínico *
                </span>
                <textarea
                  required
                  rows={4}
                  value={lineRationale}
                  onChange={(e) => setLineRationale(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-3 text-xs"
                />
              </label>

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium">
                  Contraindicações e restrições (opcional)
                </span>
                <textarea
                  rows={2}
                  value={lineContra}
                  onChange={(e) => setLineContra(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
                />
              </label>

              {/* Vinculo estruturado a public.medications */}
              <div className="space-y-2 border-l-2 border-[var(--color-border-subtle)] pl-3.5 text-xs">
                <p className="font-medium text-[var(--color-text-primary)]">
                  Medicamentos vinculados (integridade com o catálogo
                  farmacológico)
                </p>
                {detail.availableMedications.length === 0 ? (
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    Ainda não há medicamentos cadastrados no catálogo
                    farmacológico. Quando o catálogo estiver populado, os
                    fármacos poderão ser vinculados estruturalmente aqui sem
                    duplicação textual.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <select
                        value={selectedMedToAdd}
                        onChange={(e) => setSelectedMedToAdd(e.target.value)}
                        className="h-8 flex-1 rounded border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                      >
                        {detail.availableMedications.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.genericName} ({m.pharmacologicalClass})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            !selectedMedToAdd ||
                            lineMeds.some(
                              (x) => x.medicationId === selectedMedToAdd,
                            )
                          ) {
                            return;
                          }
                          setLineMeds((prev) => [
                            ...prev,
                            { medicationId: selectedMedToAdd, roleNote: "" },
                          ]);
                        }}
                        className="h-8 rounded border border-[var(--color-border-strong)] px-3 text-xs font-medium"
                      >
                        Vincular fármaco
                      </button>
                    </div>
                    {lineMeds.map((entry, idx) => {
                      const medInfo = detail.availableMedications.find(
                        (m) => m.id === entry.medicationId,
                      );
                      return (
                        <div
                          key={entry.medicationId}
                          className="flex flex-wrap items-center gap-2"
                        >
                          <span className="font-medium">
                            {medInfo?.genericName ?? entry.medicationId}
                          </span>
                          <input
                            type="text"
                            value={entry.roleNote}
                            onChange={(e) => {
                              const val = e.target.value;
                              setLineMeds((prev) =>
                                prev.map((it, i) =>
                                  i === idx ? { ...it, roleNote: val } : it,
                                ),
                              );
                            }}
                            placeholder="Papel na linha (ex.: primeira escolha)"
                            className="h-7 flex-1 rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setLineMeds((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            className="text-[11px] text-red-700 underline dark:text-red-300"
                          >
                            Remover
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] hover:bg-[var(--color-brand-primary-hover)] disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {editingLineId
                  ? "Salvar linha terapêutica"
                  : "Adicionar linha terapêutica"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* === ABA 4: REFERENCIAS CIENTIFICAS === */}
      {activeTab === "references" && (
        <div className="space-y-6">
          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {detail.linkedSources.length === 0 ? (
              <p className="py-4 text-xs text-[var(--color-text-muted)]">
                Nenhuma referência vinculada. Pela política de fontes, ao menos
                uma referência verificável é obrigatória antes de enviar para
                revisão ou publicar.
              </p>
            ) : (
              detail.linkedSources.map((ref) => (
                <div
                  key={ref.linkId}
                  className="flex flex-wrap items-start justify-between gap-3 py-3.5 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {ref.title}
                    </p>
                    <p className="text-[var(--color-text-secondary)]">
                      {ref.institution} · {ref.publicationYear} ·{" "}
                      {SOURCE_TYPE_LABELS[ref.sourceType]}
                      {ref.authors ? ` · ${ref.authors}` : ""}
                    </p>
                    {ref.citationDetail && (
                      <p className="text-[var(--color-text-muted)]">
                        Citação: {ref.citationDetail}
                      </p>
                    )}
                    {ref.doi && (
                      <p className="font-mono text-[11px] text-[var(--color-text-muted)]">
                        DOI: {ref.doi}
                      </p>
                    )}
                  </div>

                  {!isEditorLocked && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void apiCall(
                          `/api/admin/diseases/${disease.id}/sources/${ref.linkId}`,
                          { method: "DELETE" },
                          "Referência desvinculada do capítulo.",
                        )
                      }
                      className="text-xs text-red-700 underline dark:text-red-300"
                    >
                      Desvincular
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {!isEditorLocked && (
            <div className="max-w-3xl space-y-5">
              <form onSubmit={handleAttachSource} className="space-y-3">
                <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                  Associar fonte já cadastrada
                </h2>

                <input
                  type="search"
                  value={sourceQuery}
                  onChange={(e) => setSourceQuery(e.target.value)}
                  placeholder="Filtrar fontes por título, instituição, autores ou DOI..."
                  className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    required
                    value={selectedSourceId}
                    onChange={(e) => setSelectedSourceId(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                  >
                    <option value="">Selecione uma referência...</option>
                    {filteredSources.map((src) => (
                      <option key={src.id} value={src.id}>
                        {src.title} ({src.institution}, {src.publicationYear})
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    value={citationDetail}
                    onChange={(e) => setCitationDetail(e.target.value)}
                    placeholder="Seção, página ou recomendação específica (opcional)"
                    className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={busy || !selectedSourceId}
                    className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-50"
                  >
                    Associar referência
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewSourceForm((v) => !v)}
                    className="text-xs font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                  >
                    {showNewSourceForm
                      ? "Ocultar cadastro de nova fonte"
                      : "+ Cadastrar nova fonte agora"}
                  </button>
                </div>
              </form>

              {showNewSourceForm && (
                <form
                  onSubmit={handleCreateAndAttachSource}
                  className="space-y-3 border-t border-[var(--color-border-subtle)] pt-4"
                >
                  <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
                    Cadastrar nova fonte científica e vincular
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      type="text"
                      value={newSrcTitle}
                      onChange={(e) => setNewSrcTitle(e.target.value)}
                      placeholder="Título oficial do documento *"
                      className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                    />
                    <input
                      required
                      type="text"
                      value={newSrcInstitution}
                      onChange={(e) => setNewSrcInstitution(e.target.value)}
                      placeholder="Instituição / Sociedade responsável *"
                      className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={newSrcAuthors}
                      onChange={(e) => setNewSrcAuthors(e.target.value)}
                      placeholder="Autores (quando aplicável)"
                      className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                    />
                    <select
                      value={newSrcType}
                      onChange={(e) =>
                        setNewSrcType(e.target.value as ClinicalSourceType)
                      }
                      className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                    >
                      {SOURCE_TYPES.map((st) => (
                        <option key={st} value={st}>
                          {SOURCE_TYPE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      type="number"
                      min={1900}
                      max={2100}
                      value={newSrcYear}
                      onChange={(e) => setNewSrcYear(Number(e.target.value))}
                      placeholder="Ano *"
                      className="tabular-clinical h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newSrcAccessed}
                      onChange={(e) => setNewSrcAccessed(e.target.value)}
                      aria-label="Data de consulta da fonte"
                      className="tabular-clinical h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={newSrcDoi}
                      onChange={(e) => setNewSrcDoi(e.target.value)}
                      placeholder="DOI (ex.: 10.1000/...)"
                      className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 font-mono text-xs"
                    />
                    <input
                      type="url"
                      value={newSrcUrl}
                      onChange={(e) => setNewSrcUrl(e.target.value)}
                      placeholder="URL oficial (https://...)"
                      className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                    />
                    <input
                      type="text"
                      value={newSrcVersion}
                      onChange={(e) => setNewSrcVersion(e.target.value)}
                      placeholder="Versão / Edição (opcional)"
                      className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
                  >
                    Salvar fonte e vincular ao capítulo
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* === ABA 5: FLUXO EDITORIAL, REVISAO, PUBLICACAO E VERSOES === */}
      {activeTab === "workflow" && (
        <div className="max-w-3xl space-y-8">
          {/* Checklist editorial objetivo */}
          <section className="space-y-2 border-b border-[var(--color-border-subtle)] pb-5 text-xs">
            <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              Requisitos de governança clínica
            </h2>
            <ul className="space-y-1 text-[var(--color-text-secondary)]">
              <li>
                {detail.sections.length > 0 ? "✓" : "○"} Seções clínicas
                estruturadas ({detail.sections.length})
              </li>
              <li>
                {detail.linkedSources.length > 0 ? "✓" : "○"} Fontes científicas
                verificáveis vinculadas ({detail.linkedSources.length})
              </li>
              <li>
                {disease.reviewDecision === "approved" ? "✓" : "○"} Aprovação
                formal da revisão clínica
              </li>
            </ul>
          </section>

          {/* 1. Enviar para revisao */}
          {(disease.editorialStatus === "draft" ||
            (isReviewer && disease.editorialStatus === "published")) && (
            <section className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
              <h3 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                Enviar para revisão clínica
              </h3>
              <p className="text-xs text-[var(--color-text-secondary)]">
                Encaminha o rascunho atual para conferência científica
                independente antes da publicação.
              </p>
              <textarea
                rows={2}
                value={submissionNote}
                onChange={(e) => setSubmissionNote(e.target.value)}
                placeholder="Nota opcional para o revisor (ex.: diretrizes consultadas ou ajustes realizados)."
                className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runWorkflow(
                    "submit_review",
                    { submissionNote },
                    "Capítulo enviado para revisão clínica.",
                  )
                }
                className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
              >
                Enviar para revisão
              </button>
            </section>
          )}

          {/* 2. Revisao (somente clinical_reviewer e admin) */}
          {isReviewer && disease.editorialStatus === "in_review" && (
            <section className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6">
              <h3 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                Decisão da revisão clínica
              </h3>

              {reviewerBlockedByIndependence && (
                <div
                  role="alert"
                  className="border-l-2 border-amber-600 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100"
                >
                  Revisão independente obrigatória: você foi o autor da última
                  edição ou submissão deste capítulo e, no papel de revisor
                  clínico, não pode aprová-lo ou publicá-lo. Outro revisor deve
                  conduzir a aprovação.
                </div>
              )}

              <label className="block space-y-1.5 text-xs">
                <span className="font-medium">
                  Justificativa de aprovação ou solicitação de correções *
                </span>
                <textarea
                  rows={3}
                  value={reviewJustification}
                  onChange={(e) => setReviewJustification(e.target.value)}
                  placeholder="Registre os achados da revisão clínica ou os pontos que precisam ser ajustados pelo editor."
                  className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
                />
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busy || reviewerBlockedByIndependence}
                  onClick={() =>
                    void runWorkflow(
                      "approve",
                      { justification: reviewJustification },
                      "Capítulo aprovado na revisão clínica. Pronto para publicação.",
                    )
                  }
                  className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-50"
                >
                  Aprovar capítulo
                </button>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runWorkflow(
                      "request_changes",
                      { justification: reviewJustification },
                      "Capítulo devolvido ao editor com solicitação de correções.",
                    )
                  }
                  className="inline-flex h-9 items-center rounded-lg border border-[var(--color-border-strong)] px-4 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50"
                >
                  Devolver para correção
                </button>
              </div>
            </section>
          )}

          {/* 3. Publicacao (somente quando aprovado e revisor/admin) */}
          {isReviewer &&
            disease.editorialStatus === "in_review" &&
            disease.reviewDecision === "approved" && (
              <section className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6">
                <h3 className="text-sm font-semibold text-[var(--color-brand-primary)]">
                  Publicar versão imutável (v{disease.currentVersion + 1})
                </h3>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  A publicação congela um snapshot imutável com todas as seções,
                  linhas terapêuticas e referências atuais sem sobrescrever
                  versões anteriores.
                </p>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1.5 text-xs sm:col-span-2">
                    <span className="font-medium">
                      Resumo editorial da versão (`change_summary`) *
                    </span>
                    <input
                      type="text"
                      value={publishSummary}
                      onChange={(e) => setPublishSummary(e.target.value)}
                      placeholder="Ex.: Publicação inicial revisada conforme diretriz SBC 2025."
                      className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                    />
                  </label>

                  <label className="space-y-1.5 text-xs">
                    <span className="font-medium">Visibilidade pública</span>
                    <select
                      value={publishVisibility}
                      onChange={(e) =>
                        setPublishVisibility(
                          e.target.value as
                            | "authenticated_only"
                            | "public_selected",
                        )
                      }
                      className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                    >
                      <option value="authenticated_only">
                        Exclusivo para usuários autenticados
                      </option>
                      <option value="public_selected">
                        Acesso público selecionado
                      </option>
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={busy || reviewerBlockedByIndependence}
                  onClick={() =>
                    void runWorkflow(
                      "publish",
                      {
                        changeSummary: publishSummary,
                        visibility: publishVisibility,
                      },
                      `Versão v${disease.currentVersion + 1} publicada com sucesso.`,
                    )
                  }
                  className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-accent)] px-4 text-xs font-medium text-white disabled:opacity-50"
                >
                  Publicar versão v{disease.currentVersion + 1}
                </button>
              </section>
            )}

          {/* 4. Historico de versoes imutaveis e restauracao formal */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--color-brand-primary)]">
              Versões publicadas imutáveis ({detail.versions.length})
            </h3>
            {detail.versions.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)]">
                Nenhuma versão publicada ainda.
              </p>
            ) : (
              <>
                <ol className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
                  {detail.versions.map((v) => (
                    <li
                      key={v.id}
                      className="flex flex-wrap items-baseline justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <span className="tabular-clinical font-mono font-semibold text-[var(--color-brand-primary)]">
                          v{v.versionNumber}
                        </span>
                        {v.restoredFromVersionId && (
                          <span className="ml-2 text-[11px] text-[var(--color-text-muted)]">
                            (restauração formal)
                          </span>
                        )}
                        <p className="text-[var(--color-text-secondary)]">
                          {v.changeSummary}
                        </p>
                      </div>
                      <span className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
                        {formatDatePtBr(v.publishedAt)}
                      </span>
                    </li>
                  ))}
                </ol>

                {isReviewer && (
                  <div className="space-y-3 border-t border-[var(--color-border-subtle)] pt-4">
                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      Preparar restauração de versão anterior (preserva 100% do
                      histórico)
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <select
                        value={restoreVersionId}
                        onChange={(e) => setRestoreVersionId(e.target.value)}
                        className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                      >
                        {detail.versions.map((v) => (
                          <option key={v.id} value={v.id}>
                            v{v.versionNumber} — {v.changeSummary.slice(0, 50)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={restoreJustification}
                        onChange={(e) =>
                          setRestoreJustification(e.target.value)
                        }
                        placeholder="Justificativa da restauração *"
                        className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy || !restoreVersionId}
                      onClick={() =>
                        void runWorkflow(
                          "restore_version",
                          {
                            versionId: restoreVersionId,
                            justification: restoreJustification,
                          },
                          "Versão carregada em rascunho para nova revisão e publicação formal.",
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-3.5 text-xs font-medium hover:bg-[var(--color-surface-subtle)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Carregar versão para nova revisão
                    </button>
                  </div>
                )}
              </>
            )}
          </section>

          {/* Trilha recente de auditoria (revisores e admin) */}
          {detail.recentAudit.length > 0 && (
            <section className="space-y-2 border-t border-[var(--color-border-subtle)] pt-5">
              <h3 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
                Trilha recente de auditoria
              </h3>
              <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] text-xs">
                {detail.recentAudit.map((entry) => (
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
      )}
    </div>
  );
}
