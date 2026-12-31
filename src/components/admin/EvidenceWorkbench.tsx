"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import {
  ALGORITHM_ORIGIN_LABELS,
  ALGORITHM_ORIGIN_TYPES,
  BRAZILIAN_ALIGNMENT_LABELS,
  BRAZILIAN_ALIGNMENT_STATUSES,
  LOCATION_PRECISION_LABELS,
  LOCATION_PRECISIONS,
  type AlgorithmOriginType,
  type BrazilianAlignmentStatus,
  type LocationPrecision,
} from "@/services/evidence/constants";
import type { AdminEvidenceWorkbenchDiseaseSummary } from "@/services/evidence/evidence-service";

export interface EvidenceWorkbenchProps {
  readonly diseases: readonly AdminEvidenceWorkbenchDiseaseSummary[];
  readonly specialties: readonly { id: string; slug: string; name: string }[];
  readonly sources: readonly {
    id: string;
    title: string;
    institution: string;
    publicationYear: number;
  }[];
  readonly canApprove: boolean;
}

export function EvidenceWorkbench({
  diseases,
  specialties,
  sources,
  canApprove,
}: EvidenceWorkbenchProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [deletingClaimId, setDeletingClaimId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);

  // 1. Afirmacao clinica + secao inline + localizacao exata
  const [claimDiseaseId, setClaimDiseaseId] = useState(diseases[0]?.id ?? "");
  const [claimSectionId, setClaimSectionId] = useState("");
  const [statementText, setStatementText] = useState("");
  const [recommendationSummary, setRecommendationSummary] = useState("");
  const [originalScaleLabel, setOriginalScaleLabel] = useState("");
  const [evidenceQualityLabel, setEvidenceQualityLabel] = useState("");
  const [strengthLabel, setStrengthLabel] = useState("");

  const [linkSourceId, setLinkSourceId] = useState(sources[0]?.id ?? "");
  const [precision, setPrecision] = useState<LocationPrecision>("exact");
  const [documentPage, setDocumentPage] = useState("");
  const [viewerPage, setViewerPage] = useState("");
  const [sectionLabel, setSectionLabel] = useState("");
  const [subsectionLabel, setSubsectionLabel] = useState("");
  const [paragraphLabel, setParagraphLabel] = useState("");
  const [recommendationNumber, setRecommendationNumber] = useState("");
  const [tableLabel, setTableLabel] = useState("");
  const [figureLabel, setFigureLabel] = useState("");
  const [deepLinkUrl, setDeepLinkUrl] = useState("");
  const [locatorInstructions, setLocatorInstructions] = useState("");

  // 2. Aplicabilidade brasileira (por capitulo ou diretamente por afirmacao)
  const [appDiseaseId, setAppDiseaseId] = useState(diseases[0]?.id ?? "");
  const [appClaimId, setAppClaimId] = useState("");
  const [appNationalSourceId, setAppNationalSourceId] = useState("");
  const [alignmentStatus, setAlignmentStatus] =
    useState<BrazilianAlignmentStatus>("regulatory_pending_verification");
  const [intlRecNote, setIntlRecNote] = useState("");
  const [brSocietyNote, setBrSocietyNote] = useState("");
  const [msProtocolNote, setMsProtocolNote] = useState("");
  const [anvisaStatus, setAnvisaStatus] = useState("");
  const [susStatus, setSusStatus] = useState("");
  const [divergenceSummary, setDivergenceSummary] = useState("");

  // 3. Algoritmo / fluxograma
  const [algSpecialtyId, setAlgSpecialtyId] = useState(specialties[0]?.id ?? "");
  const [algDiseaseId, setAlgDiseaseId] = useState("");
  const [algSourceId, setAlgSourceId] = useState(sources[0]?.id ?? "");
  const [algTitle, setAlgTitle] = useState("");
  const [algOrigin, setAlgOrigin] = useState<AlgorithmOriginType>(
    "clinbase_editorial_adaptation",
  );
  const [algVersion, setAlgVersion] = useState("");
  const [algLocation, setAlgLocation] = useState("");
  const [algLicense, setAlgLicense] = useState("");
  const [algExternalUrl, setAlgExternalUrl] = useState("");
  const [algDiagram, setAlgDiagram] = useState("");
  const [algAllowPrint, setAlgAllowPrint] = useState(false);
  const [algReviewed, setAlgReviewed] = useState(false);

  const selectedClaimDisease = useMemo(
    () => diseases.find((d) => d.id === claimDiseaseId) ?? null,
    [diseases, claimDiseaseId],
  );

  const selectedAppDisease = useMemo(
    () => diseases.find((d) => d.id === appDiseaseId) ?? null,
    [diseases, appDiseaseId],
  );

  async function handleCreateClaimAndLink(e: React.FormEvent) {
    e.preventDefault();
    if (!claimDiseaseId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const claimRes = await fetch("/api/admin/evidence/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diseaseId: claimDiseaseId,
          sectionId: claimSectionId || null,
          statementText,
          recommendationSummary: recommendationSummary || null,
          originalScaleLabel: originalScaleLabel || null,
          evidenceQualityLabel: evidenceQualityLabel || null,
          strengthLabel: strengthLabel || null,
        }),
      });
      const created = (await claimRes.json().catch(() => null)) as {
        id?: string;
        message?: string;
      } | null;
      if (!claimRes.ok || !created?.id) {
        setFeedback({
          kind: "error",
          text: created?.message ?? "Erro ao registrar afirmação clínica.",
        });
        return;
      }

      if (linkSourceId) {
        const linkRes = await fetch("/api/admin/evidence/claims", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            claimId: created.id,
            sourceId: linkSourceId,
            precision,
            documentPage: documentPage || null,
            viewerPage: viewerPage || null,
            sectionLabel: sectionLabel || null,
            subsectionLabel: subsectionLabel || null,
            paragraphLabel: paragraphLabel || null,
            recommendationNumber: recommendationNumber || null,
            tableLabel: tableLabel || null,
            figureLabel: figureLabel || null,
            deepLinkUrl: deepLinkUrl || null,
            locatorInstructions: locatorInstructions || null,
          }),
        });
        if (!linkRes.ok) {
          setFeedback({
            kind: "error",
            text: "Afirmação criada, mas houve falha ao vincular a localização da fonte.",
          });
          return;
        }
      }

      setStatementText("");
      setRecommendationSummary("");
      setDocumentPage("");
      setViewerPage("");
      setSectionLabel("");
      setSubsectionLabel("");
      setParagraphLabel("");
      setRecommendationNumber("");
      setTableLabel("");
      setDeepLinkUrl("");
      setLocatorInstructions("");
      setFeedback({
        kind: "ok",
        text: "Recomendação clínica e localização documental registradas com sucesso.",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteClaim(claimId: string) {
    setDeletingClaimId(claimId);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/admin/evidence/claims?id=${encodeURIComponent(claimId)}`,
        { method: "DELETE" },
      );
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text:
            data?.message ??
            "Não foi possível remover a afirmação clínica selecionada.",
        });
        return;
      }
      setFeedback({
        kind: "ok",
        text: "Afirmação clínica removida do rascunho.",
      });
      router.refresh();
    } finally {
      setDeletingClaimId(null);
    }
  }

  async function handleSaveApplicability(e: React.FormEvent) {
    e.preventDefault();
    if (!appDiseaseId && !appClaimId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/evidence/applicability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diseaseId: appClaimId ? null : appDiseaseId,
          claimId: appClaimId || null,
          nationalSourceId: appNationalSourceId || null,
          alignmentStatus,
          internationalRecommendationNote: intlRecNote || null,
          brazilianSocietyNote: brSocietyNote || null,
          msProtocolNote: msProtocolNote || null,
          anvisaRegulatoryStatus: anvisaStatus || null,
          susIncorporationStatus: susStatus || null,
          divergenceSummary: divergenceSummary || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Falha ao registrar aplicabilidade brasileira.",
        });
        return;
      }
      setFeedback({
        kind: "ok",
        text: appClaimId
          ? "Aplicabilidade brasileira vinculada diretamente à recomendação selecionada."
          : "Avaliação geral de aplicabilidade brasileira do capítulo registrada.",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAlgorithm(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/evidence/algorithms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          specialtyId: algSpecialtyId,
          diseaseId: algDiseaseId || null,
          sourceId: algSourceId,
          title: algTitle,
          originType: algOrigin,
          versionLabel: algVersion || null,
          sourceLocationNote: algLocation || null,
          licenseNote: algLicense || null,
          externalUrl: algExternalUrl || null,
          diagramDefinition: algDiagram || null,
          allowDownloadPrint: algAllowPrint,
          isClinicallyReviewed: canApprove ? algReviewed : false,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (!res.ok) {
        setFeedback({
          kind: "error",
          text: data?.message ?? "Falha ao cadastrar algoritmo clínico.",
        });
        return;
      }
      setAlgTitle("");
      setAlgDiagram("");
      setFeedback({
        kind: "ok",
        text: "Algoritmo / fluxograma registrado com identificação de origem e direitos de uso.",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-10">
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

      {/* 1. Afirmacoes clinicas inline por secao + localizacao exata */}
      <section className="max-w-4xl space-y-5 border-b border-[var(--color-border-subtle)] pb-8">
        <div>
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Rastreabilidade por afirmação clínica
          </p>
          <h2 className="text-base font-semibold text-[var(--color-brand-primary)]">
            Vincular recomendação clínica a uma seção do capítulo e à passagem
            exata na fonte
          </h2>
        </div>

        {diseases.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)]">
            Cadastre primeiro um capítulo clínico em Doenças para vincular
            recomendações e localizações documentais.
          </p>
        ) : (
          <>
            <form onSubmit={handleCreateClaimAndLink} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <select
                  required
                  value={claimDiseaseId}
                  onChange={(e) => {
                    setClaimDiseaseId(e.target.value);
                    setClaimSectionId("");
                  }}
                  aria-label="Capítulo clínico da recomendação"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                >
                  {diseases.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.specialtyName})
                    </option>
                  ))}
                </select>

                <select
                  value={claimSectionId}
                  onChange={(e) => setClaimSectionId(e.target.value)}
                  aria-label="Seção do capítulo onde a recomendação será exibida"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                >
                  <option value="">Geral do capítulo (bloco de evidências)</option>
                  {(selectedClaimDisease?.sections ?? []).map((sec) => (
                    <option key={sec.id} value={sec.id}>
                      Inline na seção: {sec.title}
                    </option>
                  ))}
                </select>

                <select
                  value={linkSourceId}
                  onChange={(e) => setLinkSourceId(e.target.value)}
                  aria-label="Publicação que sustenta a recomendação"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                >
                  <option value="">Sem fonte vinculada ainda</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.institution}, {s.publicationYear})
                    </option>
                  ))}
                </select>
              </div>

              <textarea
                required
                rows={2}
                value={statementText}
                onChange={(e) => setStatementText(e.target.value)}
                placeholder="Recomendação ou afirmação clínica rastreável *"
                className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
              />

              <input
                type="text"
                value={recommendationSummary}
                onChange={(e) => setRecommendationSummary(e.target.value)}
                placeholder="Contexto clínico resumido ou população-alvo (opcional)"
                className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />

              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  value={originalScaleLabel}
                  onChange={(e) => setOriginalScaleLabel(e.target.value)}
                  placeholder="Classificação original (ex.: Classe I / Nível A)"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />
                <input
                  type="text"
                  value={evidenceQualityLabel}
                  onChange={(e) => setEvidenceQualityLabel(e.target.value)}
                  placeholder="Grau de evidência (ex.: GRADE Alta)"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />
                <input
                  type="text"
                  value={strengthLabel}
                  onChange={(e) => setStrengthLabel(e.target.value)}
                  placeholder="Força da recomendação (ex.: Forte)"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <select
                  value={precision}
                  onChange={(e) =>
                    setPrecision(e.target.value as LocationPrecision)
                  }
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2 text-xs"
                >
                  {LOCATION_PRECISIONS.map((p) => (
                    <option key={p} value={p}>
                      {LOCATION_PRECISION_LABELS[p]}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={documentPage}
                  onChange={(e) => setDocumentPage(e.target.value)}
                  placeholder="Página documento"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={viewerPage}
                  onChange={(e) => setViewerPage(e.target.value)}
                  placeholder="Página PDF"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={recommendationNumber}
                  onChange={(e) => setRecommendationNumber(e.target.value)}
                  placeholder="Nº recomendação"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={sectionLabel}
                  onChange={(e) => setSectionLabel(e.target.value)}
                  placeholder="Seção na fonte"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={subsectionLabel}
                  onChange={(e) => setSubsectionLabel(e.target.value)}
                  placeholder="Subseção"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={paragraphLabel}
                  onChange={(e) => setParagraphLabel(e.target.value)}
                  placeholder="Parágrafo"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                />
                <input
                  type="text"
                  value={tableLabel}
                  onChange={(e) => setTableLabel(e.target.value)}
                  placeholder="Tabela"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="url"
                  value={deepLinkUrl}
                  onChange={(e) => setDeepLinkUrl(e.target.value)}
                  placeholder="Link direto para a passagem (https://...)"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />
                <input
                  type="text"
                  value={locatorInstructions}
                  onChange={(e) => setLocatorInstructions(e.target.value)}
                  placeholder="Instruções para localizar a passagem (quando não houver âncora)"
                  className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
                />
              </div>

              <input
                type="hidden"
                value={figureLabel}
                onChange={(e) => setFigureLabel(e.target.value)}
              />

              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
              >
                Salvar recomendação e localização
              </button>
            </form>

            {/* Afirmacoes ja cadastradas no capitulo selecionado */}
            {selectedClaimDisease && selectedClaimDisease.claims.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                  Recomendações registradas em {selectedClaimDisease.name} (
                  {selectedClaimDisease.claims.length})
                </p>
                <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
                  {selectedClaimDisease.claims.map((cl) => (
                    <div
                      key={cl.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="font-medium text-[var(--color-text-primary)]">
                          {cl.statementText}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--color-text-muted)]">
                          <span>
                            Posição:{" "}
                            <strong className="font-medium text-[var(--color-text-secondary)]">
                              {cl.sectionTitle
                                ? `Inline em "${cl.sectionTitle}"`
                                : "Geral do capítulo"}
                            </strong>
                          </span>
                          <span>
                            Fontes: {cl.linkCount}
                            {cl.hasExactLocation
                              ? " (localização exata)"
                              : cl.linkCount > 0
                                ? " (parcial/pendente)"
                                : " (sem fonte)"}
                          </span>
                          <span>
                            Brasil:{" "}
                            {cl.brazilianAlignmentStatus
                              ? BRAZILIAN_ALIGNMENT_LABELS[
                                  cl.brazilianAlignmentStatus
                                ]
                              : "Não avaliada"}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={deletingClaimId === cl.id}
                        onClick={() => handleDeleteClaim(cl.id)}
                        className="inline-flex h-8 items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2 text-[11px] text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-60"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Remover
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* 2. Camada de Aplicabilidade Brasileira (por afirmacao ou geral) */}
      <section className="max-w-4xl space-y-4 border-b border-[var(--color-border-subtle)] pb-8">
        <div>
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Aplicabilidade no Brasil
          </p>
          <h2 className="text-base font-semibold text-[var(--color-brand-primary)]">
            Registrar documento nacional, ANVISA, SUS e divergências por
            recomendação ou capítulo
          </h2>
        </div>

        {diseases.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)]">
            Cadastre primeiro um capítulo clínico para registrar sua avaliação de
            aplicabilidade brasileira.
          </p>
        ) : (
          <form onSubmit={handleSaveApplicability} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <select
                required
                value={appDiseaseId}
                onChange={(e) => {
                  setAppDiseaseId(e.target.value);
                  setAppClaimId("");
                }}
                aria-label="Capítulo para aplicabilidade brasileira"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {diseases.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.specialtyName})
                  </option>
                ))}
              </select>

              <select
                value={appClaimId}
                onChange={(e) => setAppClaimId(e.target.value)}
                aria-label="Recomendação específica para aplicabilidade brasileira"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                <option value="">Aplicar ao capítulo inteiro</option>
                {(selectedAppDisease?.claims ?? []).map((cl, idx) => (
                  <option key={cl.id} value={cl.id}>
                    Rec. {idx + 1}: {cl.statementText.slice(0, 68)}
                  </option>
                ))}
              </select>

              <select
                value={alignmentStatus}
                onChange={(e) =>
                  setAlignmentStatus(e.target.value as BrazilianAlignmentStatus)
                }
                aria-label="Estado de alinhamento brasileiro"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {BRAZILIAN_ALIGNMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {BRAZILIAN_ALIGNMENT_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={appNationalSourceId}
              onChange={(e) => setAppNationalSourceId(e.target.value)}
              aria-label="Documento nacional correspondente"
              className="h-9 w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
            >
              <option value="">
                Documento nacional correspondente (opcional — selecione da
                biblioteca de fontes)
              </option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} ({s.institution}, {s.publicationYear})
                </option>
              ))}
            </select>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={intlRecNote}
                onChange={(e) => setIntlRecNote(e.target.value)}
                placeholder="Recomendação internacional"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
              <input
                type="text"
                value={brSocietyNote}
                onChange={(e) => setBrSocietyNote(e.target.value)}
                placeholder="Sociedade médica brasileira"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
              <input
                type="text"
                value={msProtocolNote}
                onChange={(e) => setMsProtocolNote(e.target.value)}
                placeholder="Protocolo oficial MS / PCDT"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
              <input
                type="text"
                value={anvisaStatus}
                onChange={(e) => setAnvisaStatus(e.target.value)}
                placeholder="Situação regulatória na ANVISA"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
              <input
                type="text"
                value={susStatus}
                onChange={(e) => setSusStatus(e.target.value)}
                placeholder="Incorporação / disponibilização no SUS"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
              />
            </div>

            <textarea
              rows={2}
              value={divergenceSummary}
              onChange={(e) => setDivergenceSummary(e.target.value)}
              placeholder="Divergências documentadas entre diretriz internacional e protocolo nacional"
              className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 text-xs"
            />

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
            >
              Registrar aplicabilidade brasileira
            </button>
          </form>
        )}
      </section>

      {/* 3. Algoritmos e Fluxogramas */}
      <section className="max-w-4xl space-y-4">
        <div>
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Protocolos visuais e direitos autorais
          </p>
          <h2 className="text-base font-semibold text-[var(--color-brand-primary)]">
            Cadastrar algoritmo clínico ou fluxograma
          </h2>
        </div>

        {sources.length === 0 ? (
          <p className="text-xs text-[var(--color-text-muted)]">
            Cadastre ao menos uma fonte científica em Fontes antes de registrar
            algoritmos ou fluxogramas.
          </p>
        ) : (
          <form onSubmit={handleSaveAlgorithm} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                type="text"
                value={algTitle}
                onChange={(e) => setAlgTitle(e.target.value)}
                placeholder="Título do algoritmo / fluxograma *"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
              />
              <select
                value={algSpecialtyId}
                onChange={(e) => setAlgSpecialtyId(e.target.value)}
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {specialties.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={algDiseaseId}
                onChange={(e) => setAlgDiseaseId(e.target.value)}
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                <option value="">Sem vínculo específico a capítulo</option>
                {diseases.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={algOrigin}
                onChange={(e) =>
                  setAlgOrigin(e.target.value as AlgorithmOriginType)
                }
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {ALGORITHM_ORIGIN_TYPES.map((ot) => (
                  <option key={ot} value={ot}>
                    {ALGORITHM_ORIGIN_LABELS[ot]}
                  </option>
                ))}
              </select>
              <select
                required
                value={algSourceId}
                onChange={(e) => setAlgSourceId(e.target.value)}
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
              >
                {sources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.publicationYear})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={algVersion}
                onChange={(e) => setAlgVersion(e.target.value)}
                placeholder="Versão / edição"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
              <input
                type="text"
                value={algLocation}
                onChange={(e) => setAlgLocation(e.target.value)}
                placeholder="Localização na fonte (ex.: Figura 2, p. 14)"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
              <input
                type="text"
                value={algLicense}
                onChange={(e) => setAlgLicense(e.target.value)}
                placeholder="Licença / permissão de uso"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
              <input
                type="url"
                value={algExternalUrl}
                onChange={(e) => setAlgExternalUrl(e.target.value)}
                placeholder="Link oficial do algoritmo externo (https://...)"
                className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
              />
            </div>

            <textarea
              rows={4}
              value={algDiagram}
              onChange={(e) => setAlgDiagram(e.target.value)}
              placeholder="Passos estruturados do fluxograma (1 passo por linha)"
              className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-2.5 font-mono text-xs"
            />

            <div className="flex flex-wrap items-center gap-5 text-xs text-[var(--color-text-secondary)]">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={algAllowPrint}
                  onChange={(e) => setAlgAllowPrint(e.target.checked)}
                />
                Permitir impressão / download (somente quando licenciado)
              </label>

              {canApprove && (
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={algReviewed}
                    onChange={(e) => setAlgReviewed(e.target.checked)}
                  />
                  Marcar como revisado clinicamente
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-9 items-center rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
            >
              Salvar algoritmo / fluxograma
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
