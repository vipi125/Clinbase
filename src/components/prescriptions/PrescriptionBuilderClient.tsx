"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Plus,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { SUS_COMPONENT_LABELS } from "@/services/evidence/constants";
import {
  classifyStripeDispensingGuidance,
  DOSAGE_POPULATION_LABELS,
  INTERACTION_SEVERITY_LABELS,
  THERAPEUTIC_GOAL_LABELS,
} from "@/services/pharmacology/constants";
import {
  evaluatePrescriptionInteractions,
  type InteractionRuleRecord,
} from "@/services/pharmacology/interaction-matcher";
import type {
  PharmacologyCatalogItem,
  PharmacologyCatalogSearchResult,
  PharmacologyDosageDetail,
  PharmacologyIngredientDetail,
  PharmacologyInteractionDetail,
  PharmacologyProductDetail,
} from "@/services/pharmacology/pharmacology-service";

export interface StructuredPrescriptionItem {
  readonly localId: string;
  readonly activeIngredientId?: string | null;
  readonly ingredientSlug: string;
  readonly activeIngredientName: string;
  readonly dcbName?: string | null;
  readonly dcbCode?: string | null;
  readonly isCombination?: boolean;
  readonly commercialName: string;
  readonly anvisaRegistration: string | null;
  readonly presentationRaw: string;
  readonly concentration: string;
  readonly dose: string;
  readonly unit: string;
  readonly route: string;
  readonly frequency: string;
  readonly interval: string;
  readonly duration: string;
  readonly quantity: string;
  readonly usageInstructions: string;
  readonly observations: string;
  readonly stripeClassification: string | null;
  readonly dispensingRestriction: string | null;
  readonly hospitalRestricted: boolean;
  readonly isHighRiskMedication: boolean;
  readonly highRiskCategory: string | null;
  readonly hasVerifiedPosology: boolean;
  readonly appliedSchemeTitle?: string | null;
  readonly appliedSchemeSource?: string | null;
}

export function formatPrescriptionPlainText(params: {
  readonly dateLabel: string;
  readonly prescriberName: string;
  readonly prescriberCrm: string;
  readonly generalNotes: string;
  readonly items: readonly StructuredPrescriptionItem[];
}): string {
  const lines: string[] = [];
  lines.push("PRESCRIÇÃO MÉDICA ESTRUTURADA (RASCUNHO CLÍNICO — CLINBASE)");
  lines.push(`Data: ${params.dateLabel}`);
  if (params.prescriberName.trim() || params.prescriberCrm.trim()) {
    lines.push(
      `Profissional: ${[params.prescriberName.trim(), params.prescriberCrm.trim()].filter(Boolean).join(" · ")}`,
    );
  }
  lines.push("");

  params.items.forEach((item, index) => {
    lines.push(
      `${index + 1}. ${item.activeIngredientName} (${item.commercialName}) — ${item.presentationRaw}`,
    );
    const regimenParts = [
      item.dose.trim()
        ? `Dose: ${item.dose.trim()}${item.unit.trim() ? ` ${item.unit.trim()}` : ""}`
        : null,
      item.route.trim() ? `Via: ${item.route.trim()}` : null,
      item.frequency.trim() ? `Frequência: ${item.frequency.trim()}` : null,
      item.interval.trim() ? `Intervalo: ${item.interval.trim()}` : null,
      item.duration.trim() ? `Duração: ${item.duration.trim()}` : null,
      item.quantity.trim() ? `Quantidade: ${item.quantity.trim()}` : null,
    ].filter(Boolean);

    if (regimenParts.length > 0) {
      lines.push(`   ${regimenParts.join(" | ")}`);
    }
    if (item.usageInstructions.trim()) {
      lines.push(`   Orientações: ${item.usageInstructions.trim()}`);
    }
    if (item.observations.trim()) {
      lines.push(`   Observações: ${item.observations.trim()}`);
    }
    lines.push("");
  });

  if (params.generalNotes.trim()) {
    lines.push(`Observações gerais: ${params.generalNotes.trim()}`);
    lines.push("");
  }

  lines.push(
    "Aviso: texto estruturado localmente pelo prescritor. Conferir dose, via, contraindicações, interações e requisitos legais/receituário especial antes da emissão oficial.",
  );
  return lines.join("\n");
}

export function PrescriptionBuilderClient({
  initialIngredientSlug,
}: {
  readonly initialIngredientSlug?: string | null;
}) {
  // Busca no catalogo oficial real
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    readonly PharmacologyCatalogItem[]
  >([]);
  const [searching, setSearching] = useState(false);

  // Medicamento e apresentacao selecionados para adicionar
  const [selectedDetail, setSelectedDetail] =
    useState<PharmacologyIngredientDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState("");

  // Campos preenchidos explicitamente pelo prescritor (JAMAIS inferidos automaticamente)
  const [dose, setDose] = useState("");
  const [unit, setUnit] = useState("");
  const [route, setRoute] = useState("");
  const [frequency, setFrequency] = useState("");
  const [interval, setInterval] = useState("");
  const [duration, setDuration] = useState("");
  const [quantity, setQuantity] = useState("");
  const [usageInstructions, setUsageInstructions] = useState("");
  const [observations, setObservations] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  // Lista da prescricao (100% client-side em memoria — zero PHI enviado ao servidor)
  const [items, setItems] = useState<readonly StructuredPrescriptionItem[]>([]);
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [appliedScheme, setAppliedScheme] = useState<{
    readonly title: string;
    readonly source: string | null;
  } | null>(null);
  const [knownInteractionsBySlug, setKnownInteractionsBySlug] = useState<
    Record<string, readonly PharmacologyInteractionDetail[]>
  >({});

  function registerDetailInteractions(detail: PharmacologyIngredientDetail) {
    const interactions = detail.interactions ?? [];
    if (interactions.length === 0) return;
    const normalized = interactions.map((inter) => ({
      ...inter,
      activeIngredientAId: inter.activeIngredientAId ?? detail.id,
      sourceIngredientSlug: inter.sourceIngredientSlug ?? detail.slug,
      sourceIngredientName: inter.sourceIngredientName ?? detail.displayName,
    }));
    setKnownInteractionsBySlug((prev) => ({
      ...prev,
      [detail.slug]: normalized,
    }));
  }

  // Esquemas revisados disponiveis para sugestao controlada:
  // REGRA ABSOLUTA: somente monografia PUBLICADA + esquema 'clinically_reviewed' podem alimentar preenchimento automatico.
  const reviewedDosages: readonly PharmacologyDosageDetail[] = useMemo(() => {
    if (!selectedDetail || !selectedDetail.hasPublishedClinicalMonograph) {
      return [];
    }
    return selectedDetail.dosages.filter(
      (d) => d.clinicalReviewStatus === "clinically_reviewed",
    );
  }, [selectedDetail]);

  // Etapa 12C-A (F-14 & F-17): Matcher estruturado em 3 niveis (ID -> equivalencia validada -> regra editorial de classe).
  // Zero split(" ")[0], consulta bidirecional (A×B e B×A), sem duplicatas e bloqueio absoluto de regras draft como confirmadas.
  const interactionEvaluation = useMemo(() => {
    const allRules: InteractionRuleRecord[] = [];
    const seenRuleIds = new Set<string>();
    for (const list of Object.values(knownInteractionsBySlug)) {
      for (const inter of list) {
        if (seenRuleIds.has(inter.id)) continue;
        seenRuleIds.add(inter.id);
        allRules.push(inter);
      }
    }
    return evaluatePrescriptionInteractions(items, allRules);
  }, [items, knownInteractionsBySlug]);

  const detectedPublishedInteractions = interactionEvaluation.confirmedInteractions;
  const unvalidatedCandidateInteractions =
    interactionEvaluation.unvalidatedInteractions;
  const [prescriptionDate, setPrescriptionDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [prescriberName, setPrescriberName] = useState("");
  const [prescriberCrm, setPrescriberCrm] = useState("");
  const [generalNotes, setGeneralNotes] = useState("");
  const [copiedState, setCopiedState] = useState<"idle" | "all" | string>("idle");

  // Carregamento inicial se veio de /medicamentos/[slug] ou capitulo clinico
  useEffect(() => {
    if (!initialIngredientSlug) return;
    let active = true;
    (async () => {
      setLoadingDetail(true);
      try {
        const res = await fetch(
          `/api/pharmacology/${encodeURIComponent(initialIngredientSlug)}`,
        );
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          status: string;
          detail?: PharmacologyIngredientDetail;
        };
        if (data.status === "ok" && data.detail && active) {
          setSelectedDetail(data.detail);
          registerDetailInteractions(data.detail);
          setSelectedProductId("");
          setRoute("");
        }
      } catch {
        // Silencioso em degradacao
      } finally {
        if (active) setLoadingDetail(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialIngredientSlug]);

  // Busca reativa conectada ao PostgreSQL real
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/pharmacology/search?q=${encodeURIComponent(searchQuery.trim())}&limit=8`,
          { signal: controller.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as PharmacologyCatalogSearchResult;
        setSearchResults(Array.isArray(data.items) ? data.items : []);
      } catch {
        // Abort / erro transitorio
      } finally {
        setSearching(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  const selectedProduct: PharmacologyProductDetail | null = useMemo(() => {
    if (!selectedDetail || !selectedProductId) return null;
    return (
      selectedDetail.products.find((p) => p.id === selectedProductId) ?? null
    );
  }, [selectedDetail, selectedProductId]);

  async function handleSelectCatalogIngredient(slug: string) {
    setLoadingDetail(true);
    setFormError(null);
    setEditingLocalId(null);
    try {
      const res = await fetch(`/api/pharmacology/${encodeURIComponent(slug)}`);
      if (!res.ok) {
        setFormError("Não foi possível carregar as apresentações deste medicamento.");
        return;
      }
      const data = (await res.json()) as {
        status: string;
        detail?: PharmacologyIngredientDetail;
      };
      if (data.status === "ok" && data.detail) {
        setSelectedDetail(data.detail);
        registerDetailInteractions(data.detail);
        // Exige selecao explicita da apresentacao confirmada (nao seleciona por aproximacao)
        setSelectedProductId("");
        setAppliedScheme(null);
        setDose("");
        setUnit("");
        setRoute("");
        setFrequency("");
        setInterval("");
        setDuration("");
        setQuantity("");
        setUsageInstructions("");
        setObservations("");
        setSearchResults([]);
        setSearchQuery("");
      }
    } catch {
      setFormError("Falha de rede ao consultar apresentações oficiais.");
    } finally {
      setLoadingDetail(false);
    }
  }

  function handleApplyReviewedScheme(scheme: PharmacologyDosageDetail) {
    // Trava dupla: nunca aplica esquema nao revisado clinicamente ou de monografia nao publicada
    if (
      !selectedDetail?.hasPublishedClinicalMonograph ||
      scheme.clinicalReviewStatus !== "clinically_reviewed"
    ) {
      return;
    }
    setDose(scheme.startingDose ?? scheme.dosePerAdministration ?? scheme.maintenanceDose ?? "");
    setUnit(scheme.doseUnit ?? "");
    setRoute(scheme.route);
    setFrequency(scheme.frequency);
    setInterval(scheme.doseInterval ?? "");
    setDuration(scheme.duration ?? "");
    if (scheme.notes) {
      setObservations(scheme.notes);
    }
    setAppliedScheme({
      title: scheme.schemeTitle ?? scheme.indicationContext,
      source: scheme.sourceLocation ?? null,
    });
    setFormError(null);
  }

  function handleSelectPresentation(productId: string) {
    setSelectedProductId(productId);
    setFormError(null);
    const prod = selectedDetail?.products.find((p) => p.id === productId);
    if (prod?.routeHint && !route) {
      setRoute(prod.routeHint);
    }
  }

  function handleAddOrSaveItem(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!selectedDetail) {
      setFormError("Selecione primeiro um princípio ativo no catálogo oficial.");
      return;
    }
    if (!selectedProduct) {
      setFormError(
        "Selecione explicitamente uma apresentação confirmada da lista oficial (a CLINBASE não escolhe apresentações por aproximação).",
      );
      return;
    }
    if (!dose.trim() || !route.trim() || !frequency.trim()) {
      setFormError(
        "Preencha obrigatoriamente Dose, Via de administração e Frequência antes de incluir o item.",
      );
      return;
    }

    const newItem: StructuredPrescriptionItem = {
      localId:
        editingLocalId ??
        `rx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      activeIngredientId: selectedDetail.id,
      ingredientSlug: selectedDetail.slug,
      activeIngredientName: selectedDetail.displayName,
      dcbName: selectedDetail.dcbName,
      dcbCode: selectedDetail.dcbCode,
      isCombination: selectedDetail.isCombination,
      commercialName: selectedProduct.commercialName,
      anvisaRegistration:
        selectedProduct.anvisaRegistration13 ??
        selectedProduct.anvisaRegistration9,
      presentationRaw: selectedProduct.presentationRaw,
      concentration: selectedProduct.concentrationText ?? "",
      dose: dose.trim(),
      unit: unit.trim(),
      route: route.trim(),
      frequency: frequency.trim(),
      interval: interval.trim(),
      duration: duration.trim(),
      quantity: quantity.trim(),
      usageInstructions: usageInstructions.trim(),
      observations: observations.trim(),
      stripeClassification: selectedProduct.stripeClassification,
      dispensingRestriction: selectedProduct.dispensingRestriction,
      hospitalRestricted: selectedProduct.hospitalRestricted,
      isHighRiskMedication: selectedDetail.isHighRiskMedication,
      highRiskCategory: selectedDetail.highRiskCategory,
      hasVerifiedPosology:
        selectedDetail.hasPublishedClinicalMonograph &&
        reviewedDosages.length > 0,
      appliedSchemeTitle: appliedScheme?.title ?? null,
      appliedSchemeSource: appliedScheme?.source ?? null,
    };

    if (editingLocalId) {
      setItems((prev) =>
        prev.map((it) => (it.localId === editingLocalId ? newItem : it)),
      );
      setEditingLocalId(null);
    } else {
      setItems((prev) => [...prev, newItem]);
    }

    // Limpa campos posologicos para o proximo item
    setAppliedScheme(null);
    setDose("");
    setUnit("");
    setFrequency("");
    setInterval("");
    setDuration("");
    setQuantity("");
    setUsageInstructions("");
    setObservations("");
  }

  function handleMoveItem(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      if (moved) next.splice(target, 0, moved);
      return next;
    });
  }

  function handleRemoveItem(localId: string) {
    setItems((prev) => prev.filter((it) => it.localId !== localId));
    if (editingLocalId === localId) setEditingLocalId(null);
  }

  async function handleStartEdit(item: StructuredPrescriptionItem) {
    setEditingLocalId(item.localId);
    setDose(item.dose);
    setUnit(item.unit);
    setRoute(item.route);
    setFrequency(item.frequency);
    setInterval(item.interval);
    setDuration(item.duration);
    setQuantity(item.quantity);
    setUsageInstructions(item.usageInstructions);
    setObservations(item.observations);
    setFormError(null);

    if (!selectedDetail || selectedDetail.slug !== item.ingredientSlug) {
      setLoadingDetail(true);
      try {
        const res = await fetch(
          `/api/pharmacology/${encodeURIComponent(item.ingredientSlug)}`,
        );
        if (res.ok) {
          const data = (await res.json()) as {
            status: string;
            detail?: PharmacologyIngredientDetail;
          };
          if (data.status === "ok" && data.detail) {
            setSelectedDetail(data.detail);
            registerDetailInteractions(data.detail);
            const matchProd = data.detail.products.find(
              (p) =>
                p.commercialName === item.commercialName &&
                p.presentationRaw === item.presentationRaw,
            );
            setSelectedProductId(matchProd?.id ?? "");
          }
        }
      } finally {
        setLoadingDetail(false);
      }
    } else {
      registerDetailInteractions(selectedDetail);
      const matchProd = selectedDetail.products.find(
        (p) =>
          p.commercialName === item.commercialName &&
          p.presentationRaw === item.presentationRaw,
      );
      setSelectedProductId(matchProd?.id ?? "");
    }
  }

  async function handleCopyAll() {
    if (items.length === 0) return;
    const text = formatPrescriptionPlainText({
      dateLabel: prescriptionDate,
      prescriberName,
      prescriberCrm,
      generalNotes,
      items,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState("all");
      setTimeout(() => setCopiedState("idle"), 2000);
    } catch {
      setFormError("Não foi possível acessar a área de transferência do navegador.");
    }
  }

  async function handleCopySingleItem(item: StructuredPrescriptionItem) {
    const text = formatPrescriptionPlainText({
      dateLabel: prescriptionDate,
      prescriberName: "",
      prescriberCrm: "",
      generalNotes: "",
      items: [item],
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(item.localId);
      setTimeout(() => setCopiedState("idle"), 1800);
    } catch {
      // Silencioso
    }
  }

  const selectedDispensing = selectedProduct
    ? classifyStripeDispensingGuidance(
        selectedProduct.stripeClassification,
        selectedProduct.dispensingRestriction,
        selectedProduct.hospitalRestricted,
      )
    : null;

  return (
    <div className="space-y-8">
      {/* Guardrails obrigatorios de seguranca e privacidade */}
      <section
        aria-label="Regras de segurança e privacidade da prescrição"
        className="grid gap-3 border-b border-[var(--color-border-subtle)] pb-6 md:grid-cols-2 print:hidden"
      >
        <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <p>
            <strong>Privacidade (zero PHI no servidor):</strong> todos os campos
            preenchidos nesta prescrição permanecem{" "}
            <strong>exclusivamente na memória local do seu navegador</strong>.
            Nenhum dado de paciente ou identificação profissional é enviado ao
            banco de dados.
          </p>
        </div>

        <div className="flex items-start gap-2.5 border-l-2 border-amber-600 bg-amber-50/50 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)] dark:border-amber-400 dark:bg-amber-950/20">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
            aria-hidden="true"
          />
          <p>
            <strong>Limitações regulatórias e clínicas:</strong> esta versão
            estrutura prescrições comuns em texto limpo.{" "}
            <strong>Não realiza checagem completa de interações</strong>,{" "}
            <strong>não gera doses automaticamente</strong> e{" "}
            <strong>
              não substitui receituários controlados oficiais (Portaria
              344/1998) nem assinatura digital ICP-Brasil
            </strong>
            .
          </p>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        {/* Coluna esquerda: Busca no catalogo oficial + Formulario do item (oculta na impressao) */}
        <section
          aria-labelledby="add-med-heading"
          className="space-y-5 print:hidden"
        >
          <div className="space-y-1">
            <h2
              id="add-med-heading"
              className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
            >
              {editingLocalId
                ? "1. Editar item da prescrição"
                : "1. Selecionar medicamento e apresentação confirmada"}
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Pesquise no catálogo oficial brasileiro (ANVISA/CMED/RENAME) e
              selecione a apresentação exata antes de informar a posologia.
            </p>
          </div>

          {/* Campo de busca de medicamentos */}
          <div className="space-y-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar princípio ativo (ex.: amoxicilina, carvedilol) ou nome comercial..."
                aria-label="Pesquisar medicamento para prescrição"
                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] py-2 pr-3 pl-9 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand-accent)] focus:outline-none"
              />
            </div>

            {searching && (
              <p className="text-xs text-[var(--color-text-muted)]">
                Consultando catálogo oficial...
              </p>
            )}

            {searchResults.length > 0 && (
              <ul
                aria-label="Resultados de medicamentos encontrados"
                className="divide-y divide-[var(--color-border-subtle)] rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-card)]"
              >
                {searchResults.map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectCatalogIngredient(hit.slug)}
                      className="flex w-full items-start justify-between gap-3 px-3 py-2.5 text-left text-xs transition-colors hover:bg-[var(--color-surface-canvas)]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--color-brand-primary)]">
                          {hit.displayName}
                        </p>
                        <p className="truncate text-[11px] text-[var(--color-text-muted)]">
                          {hit.sampleCommercialNames.slice(0, 3).join(", ")} ·{" "}
                          {hit.presentationsCount} apresentação(ões)
                        </p>
                      </div>
                      <span className="shrink-0 font-medium text-[var(--color-brand-accent)]">
                        Selecionar
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {loadingDetail && (
            <p className="text-xs text-[var(--color-text-muted)]">
              Carregando apresentações confirmadas e dados regulatórios...
            </p>
          )}

          {/* Formulario do item selecionado */}
          {selectedDetail && (
            <form
              onSubmit={handleAddOrSaveItem}
              className="space-y-4 border-t border-[var(--color-border-subtle)] pt-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--color-text-muted)] uppercase">
                    Princípio ativo selecionado
                  </p>
                  <p className="text-base font-semibold text-[var(--color-brand-primary)]">
                    {selectedDetail.displayName}
                  </p>
                </div>
                <Link
                  href={`/medicamentos/${selectedDetail.slug}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent)] hover:underline"
                >
                  Abrir ficha completa
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>

              {selectedDetail.isHighRiskMedication && (
                <div className="flex items-start gap-2 border-l-2 border-amber-600 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <p>
                    <strong>Alta vigilância:</strong>{" "}
                    {selectedDetail.highRiskCategory}. Confirme rigorosamente
                    dose, função renal/hepática e interações.
                  </p>
                </div>
              )}

              {/* Status RENAME resumido */}
              <div className="text-xs text-[var(--color-text-secondary)]">
                <strong>SUS / RENAME 2024:</strong>{" "}
                {selectedDetail.renameEntries.length > 0
                  ? Array.from(
                      new Set(
                        selectedDetail.renameEntries.map(
                          (r) =>
                            SUS_COMPONENT_LABELS[r.financingComponent] ??
                            r.financingComponent,
                        ),
                      ),
                    ).join(" · ")
                  : "Não identificado na extração da RENAME 2024"}
              </div>

              {/* Selecao explicita de apresentacao confirmada */}
              <div className="space-y-1">
                <label
                  htmlFor="rx-presentation-select"
                  className="block text-xs font-medium text-[var(--color-text-primary)]"
                >
                  Apresentação oficial confirmada (ANVISA) *
                </label>
                <select
                  id="rx-presentation-select"
                  value={selectedProductId}
                  onChange={(e) => handleSelectPresentation(e.target.value)}
                  className="w-full rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
                >
                  <option value="">
                    — Selecione explicitamente a apresentação —
                  </option>
                  {selectedDetail.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.commercialName} — {p.presentationRaw} (Reg.{" "}
                      {p.anvisaRegistration9 ?? "n/d"})
                    </option>
                  ))}
                </select>
              </div>

              {selectedDispensing && selectedDispensing.requiresSpecialNotice && (
                <div
                  role="status"
                  className="border-l-2 border-red-600 bg-red-50/70 px-3 py-2 text-xs text-red-950 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100"
                >
                  <p className="font-semibold">{selectedDispensing.label}</p>
                  <p className="mt-0.5">{selectedDispensing.guidance}</p>
                </div>
              )}

              {/* Esquemas terapeuticos revisados disponiveis (somente clinically_reviewed + monografia publicada) */}
              {reviewedDosages.length > 0 ? (
                <div className="space-y-2 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-3 py-2.5 text-xs">
                  <p className="font-semibold text-[var(--color-brand-primary)]">
                    Esquemas revisados disponíveis ({reviewedDosages.length}) — seleção opcional com ajuste manual livre
                  </p>
                  <div className="divide-y divide-[var(--color-border-subtle)]">
                    {reviewedDosages.map((sch) => (
                      <div
                        key={sch.id}
                        className="flex flex-wrap items-start justify-between gap-2 py-2"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-medium text-[var(--color-text-primary)]">
                            {sch.schemeTitle ?? sch.indicationContext}
                          </p>
                          <p className="text-[11px] text-[var(--color-text-secondary)]">
                            {DOSAGE_POPULATION_LABELS[sch.population] ?? sch.population} ·{" "}
                            {THERAPEUTIC_GOAL_LABELS[sch.therapeuticGoal] ?? sch.therapeuticGoal} ·{" "}
                            {sch.startingDose ?? sch.dosePerAdministration ?? "ver fonte"} · Via {sch.route} · {sch.frequency}
                          </p>
                          {sch.sourceLocation && (
                            <p className="text-[10px] text-[var(--color-text-muted)]">
                              Fonte: {sch.sourceLocation}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplyReviewedScheme(sch)}
                          className="shrink-0 rounded border border-[var(--color-brand-accent)] bg-[var(--color-brand-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-brand-primary)] hover:opacity-90"
                        >
                          Aplicar esquema revisado
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-3 py-2 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                  <strong>Posologia não revisada na CLINBASE:</strong> preencha
                  dose, via, frequência e duração conforme avaliação clínica e
                  bula/diretriz vigente. Nenhum valor posológico é gerado
                  automaticamente (esquemas em rascunho não alimentam sugestões).
                </p>
              )}

              {/* Campos de prescricao */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="rx-dose"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Dose *
                  </label>
                  <input
                    id="rx-dose"
                    type="text"
                    value={dose}
                    onChange={(e) => setDose(e.target.value)}
                    placeholder="Ex.: 500 ou 1 comprimido"
                    className="tabular-clinical mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rx-unit"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Unidade
                  </label>
                  <input
                    id="rx-unit"
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="mg, mcg, mL, UI, comp."
                    className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rx-route"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Via *
                  </label>
                  <input
                    id="rx-route"
                    type="text"
                    value={route}
                    onChange={(e) => setRoute(e.target.value)}
                    placeholder="Oral, EV, SC, Inalatória..."
                    className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="rx-frequency"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Frequência *
                  </label>
                  <input
                    id="rx-frequency"
                    type="text"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value)}
                    placeholder="Ex.: 1x/dia, 8/8h, 12/12h"
                    className="tabular-clinical mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rx-interval"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Intervalo / Horário
                  </label>
                  <input
                    id="rx-interval"
                    type="text"
                    value={interval}
                    onChange={(e) => setInterval(e.target.value)}
                    placeholder="Ex.: após refeições, manhã"
                    className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rx-duration"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Duração
                  </label>
                  <input
                    id="rx-duration"
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="Ex.: 7 dias, uso contínuo"
                    className="tabular-clinical mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rx-quantity"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Quantidade total a dispensar
                  </label>
                  <input
                    id="rx-quantity"
                    type="text"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="Ex.: 1 caixa (30 comprimidos)"
                    className="tabular-clinical mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="rx-instructions"
                    className="block text-xs font-medium text-[var(--color-text-secondary)]"
                  >
                    Orientações de uso
                  </label>
                  <input
                    id="rx-instructions"
                    type="text"
                    value={usageInstructions}
                    onChange={(e) => setUsageInstructions(e.target.value)}
                    placeholder="Ex.: ingerir com água, não partir"
                    className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="rx-observations"
                  className="block text-xs font-medium text-[var(--color-text-secondary)]"
                >
                  Observações clínicas do item
                </label>
                <input
                  id="rx-observations"
                  type="text"
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder="Ex.: monitorar potássio e creatinina em 14 dias"
                  className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-700 dark:text-red-300"
                >
                  {formError}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-brand-primary)] px-3.5 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  {editingLocalId
                    ? "Salvar alterações do item"
                    : "Adicionar à prescrição"}
                </button>
                {editingLocalId && (
                  <button
                    type="button"
                    onClick={() => setEditingLocalId(null)}
                    className="rounded-md border border-[var(--color-border-strong)] px-3 py-2 text-xs text-[var(--color-text-secondary)]"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>
            </form>
          )}
        </section>

        {/* Coluna direita: Revisao, copia e impressao da prescricao */}
        <section
          aria-labelledby="preview-rx-heading"
          className="space-y-5 border-t border-[var(--color-border-subtle)] pt-6 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-7 print:border-0 print:pl-0"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <h2
              id="preview-rx-heading"
              className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
            >
              2. Revisão da prescrição ({items.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyAll}
                disabled={items.length === 0}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-brand-accent)] disabled:opacity-40"
              >
                {copiedState === "all" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--color-brand-accent)]" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    Copiar prescrição
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                disabled={items.length === 0}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-brand-accent)] disabled:opacity-40"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Imprimir
              </button>
            </div>
          </div>

          {/* Metadados opcionais do cabecalho (somente locais na memoria) */}
          <div className="grid gap-3 sm:grid-cols-3 print:hidden">
            <div>
              <label
                htmlFor="rx-date"
                className="block text-[11px] font-medium text-[var(--color-text-muted)]"
              >
                Data
              </label>
              <input
                id="rx-date"
                type="date"
                value={prescriptionDate}
                onChange={(e) => setPrescriptionDate(e.target.value)}
                className="tabular-clinical mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
            <div>
              <label
                htmlFor="rx-prescriber-name"
                className="block text-[11px] font-medium text-[var(--color-text-muted)]"
              >
                Profissional (opcional, local)
              </label>
              <input
                id="rx-prescriber-name"
                type="text"
                value={prescriberName}
                onChange={(e) => setPrescriberName(e.target.value)}
                placeholder="Nome completo"
                className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
            <div>
              <label
                htmlFor="rx-prescriber-crm"
                className="block text-[11px] font-medium text-[var(--color-text-muted)]"
              >
                Registro CRM/UF (opcional)
              </label>
              <input
                id="rx-prescriber-crm"
                type="text"
                value={prescriberCrm}
                onChange={(e) => setPrescriberCrm(e.target.value)}
                placeholder="CRM-UF 00000"
                className="tabular-clinical mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
          </div>

          {/* Cabecalho visivel na impressao */}
          <div className="hidden border-b border-black pb-3 print:block">
            <h1 className="text-lg font-bold">PRESCRIÇÃO MÉDICA</h1>
            <p className="text-xs">Data: {prescriptionDate}</p>
            {(prescriberName.trim() || prescriberCrm.trim()) && (
              <p className="text-xs">
                {[prescriberName.trim(), prescriberCrm.trim()]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          {/* Checagem estruturada de interacoes publicadas entre itens (F-14 & F-17) */}
          {items.length >= 2 && (
            <div
              role="region"
              aria-label="Avaliação de interações medicamentosas da prescrição"
              className="space-y-2 border-l-2 border-amber-600 bg-amber-50/50 px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)] dark:border-amber-400 dark:bg-amber-950/20 print:hidden"
            >
              {detectedPublishedInteractions.length > 0 ? (
                <>
                  <p className="font-semibold text-amber-950 dark:text-amber-100">
                    Alertas de interação clinicamente confirmados e publicados (
                    {detectedPublishedInteractions.length})
                  </p>
                  <ul className="space-y-1.5">
                    {detectedPublishedInteractions.map((al) => (
                      <li key={al.key} className="leading-relaxed">
                        <strong>
                          {al.drugA} + {al.drugB} (
                          {INTERACTION_SEVERITY_LABELS[al.severity] ?? al.severity}):
                        </strong>{" "}
                        {al.effect} <em>Conduta:</em> {al.management}
                        {al.sourceCitation && (
                          <span className="ml-1 text-[11px] text-[var(--color-text-muted)]">
                            [Fonte: {al.sourceCitation}
                            {al.sourceLocation ? ` · ${al.sourceLocation}` : ""}]
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              ) : unvalidatedCandidateInteractions.length > 0 ? (
                <p>
                  <strong>
                    Possível interação ainda não validada ({unvalidatedCandidateInteractions.length}):
                  </strong>{" "}
                  existe registro editorial em rascunho no painel para este par,
                  mas ele <strong>não é apresentado como interação clinicamente confirmada</strong>{" "}
                  enquanto não passar por revisão clínica humana e publicação.
                  Realize conferência clínica completa.
                </p>
              ) : (
                <p>
                  <strong>Cobertura parcial de interações:</strong>{" "}
                  {interactionEvaluation.noRegisteredInteractionNotice}
                </p>
              )}
            </div>
          )}

          {/* Lista de itens estruturados */}
          {items.length === 0 ? (
            <div className="border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              Nenhum medicamento incluído ainda. Pesquise um princípio ativo ou
              nome comercial à esquerda, selecione uma apresentação oficial
              confirmada e informe a posologia.
            </div>
          ) : (
            <ol className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
              {items.map((item, idx) => {
                const disp = classifyStripeDispensingGuidance(
                  item.stripeClassification,
                  item.dispensingRestriction,
                  item.hospitalRestricted,
                );
                return (
                  <li key={item.localId} className="space-y-2 py-3.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[var(--color-brand-primary)]">
                          <span className="tabular-clinical mr-1.5 font-mono">
                            {idx + 1}.
                          </span>
                          {item.activeIngredientName}{" "}
                          <span className="font-normal text-[var(--color-text-secondary)]">
                            ({item.commercialName})
                          </span>
                        </p>
                        <p className="text-[11px] text-[var(--color-text-secondary)]">
                          {item.presentationRaw}
                          {item.anvisaRegistration
                            ? ` · Reg. ANVISA ${item.anvisaRegistration}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 print:hidden">
                        <button
                          type="button"
                          onClick={() => handleMoveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Mover item para cima"
                          className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveItem(idx, 1)}
                          disabled={idx === items.length - 1}
                          aria-label="Mover item para baixo"
                          className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopySingleItem(item)}
                          aria-label="Copiar item"
                          className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-brand-accent)]"
                        >
                          {copiedState === item.localId ? (
                            <Check className="h-3.5 w-3.5 text-[var(--color-brand-accent)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--color-brand-accent)] hover:underline"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.localId)}
                          aria-label="Remover item"
                          className="rounded p-1 text-[var(--color-text-muted)] hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="tabular-clinical text-[var(--color-text-primary)]">
                      <strong>Posologia:</strong> {item.dose}
                      {item.unit ? ` ${item.unit}` : ""} · Via {item.route} ·{" "}
                      {item.frequency}
                      {item.interval ? ` (${item.interval})` : ""}
                      {item.duration ? ` · Duração: ${item.duration}` : ""}
                      {item.quantity ? ` · Qtd.: ${item.quantity}` : ""}
                    </p>

                    {item.usageInstructions && (
                      <p className="text-[var(--color-text-secondary)]">
                        <strong>Orientações:</strong> {item.usageInstructions}
                      </p>
                    )}
                    {item.observations && (
                      <p className="text-[var(--color-text-muted)]">
                        <strong>Obs.:</strong> {item.observations}
                      </p>
                    )}

                    {/* Alertas documentais do item (nao impressos na receita final) */}
                    <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] print:hidden">
                      {!item.hasVerifiedPosology && (
                        <span className="rounded border border-[var(--color-border-strong)] px-1.5 py-0.5 text-[var(--color-text-muted)]">
                          Posologia preenchida pelo prescritor (não revisada na
                          base)
                        </span>
                      )}
                      {item.isHighRiskMedication && (
                        <span className="rounded border border-amber-600/40 bg-amber-50 px-1.5 py-0.5 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                          Alta vigilância
                        </span>
                      )}
                      {disp.requiresSpecialNotice && (
                        <span className="rounded border border-red-600/40 bg-red-50 px-1.5 py-0.5 text-red-900 dark:bg-red-950/30 dark:text-red-200">
                          {disp.label}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {/* Observacoes gerais */}
          <div className="print:hidden">
            <label
              htmlFor="rx-general-notes"
              className="block text-xs font-medium text-[var(--color-text-secondary)]"
            >
              Observações gerais da prescrição (opcional)
            </label>
            <textarea
              id="rx-general-notes"
              rows={2}
              value={generalNotes}
              onChange={(e) => setGeneralNotes(e.target.value)}
              placeholder="Ex.: retornar em 14 dias com exames laboratoriais ou procurar pronto-socorro se sinais de alarme."
              className="mt-1 w-full rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
            />
          </div>

          {generalNotes.trim() && (
            <p className="hidden text-xs print:block">
              <strong>Observações gerais:</strong> {generalNotes}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
