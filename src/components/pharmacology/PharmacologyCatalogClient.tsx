"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  FileText,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { SUS_COMPONENT_LABELS } from "@/services/evidence/constants";
import {
  CLINICAL_REVIEW_STATUS_LABELS,
  formatCentsBrl,
  PHARMACOLOGY_IDENTITY_CLASSIFICATION_LABELS,
} from "@/services/pharmacology/constants";
import type {
  PharmacologyCatalogItem,
  PharmacologyCatalogSearchResult,
} from "@/services/pharmacology/pharmacology-service";

export function PharmacologyCatalogClient({
  initialData,
}: {
  readonly initialData: PharmacologyCatalogSearchResult;
}) {
  const [query, setQuery] = useState("");
  const [susOnly, setSusOnly] = useState(false);
  const [susComponent, setSusComponent] = useState("");
  const [highRiskOnly, setHighRiskOnly] = useState(false);
  const [items, setItems] = useState<readonly PharmacologyCatalogItem[]>(
    initialData.items,
  );
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    // Na carga inicial sem filtros, usa os dados SSR recebidos do servidor
    if (!query.trim() && !susOnly && !susComponent && !highRiskOnly) {
      setItems(initialData.items);
      setErrorText(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setErrorText(null);
      try {
        const params = new URLSearchParams();
        if (query.trim()) params.set("q", query.trim());
        if (susOnly) params.set("sus", "true");
        if (susComponent) params.set("component", susComponent);
        if (highRiskOnly) params.set("highRisk", "true");
        params.set("limit", "40");

        const res = await fetch(`/api/pharmacology/search?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setErrorText("Não foi possível consultar o catálogo farmacológico agora.");
          return;
        }
        const data = (await res.json()) as PharmacologyCatalogSearchResult;
        setItems(Array.isArray(data.items) ? data.items : []);
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          setErrorText("Falha temporária na pesquisa farmacológica.");
        }
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, susOnly, susComponent, highRiskOnly, initialData.items]);

  return (
    <div className="space-y-6">
      {/* Barra de pesquisa e filtros objetivos */}
      <section
        aria-label="Pesquisa e filtros do catálogo farmacológico"
        className="space-y-3 border-b border-[var(--color-border-subtle)] pb-5"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por princípio ativo (DCB), nome comercial confirmado, concentração, forma ou registro ANVISA..."
            aria-label="Pesquisar no catálogo farmacológico brasileiro"
            className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] py-2.5 pr-4 pl-10 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-brand-accent)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={susOnly}
              onChange={(e) => setSusOnly(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--color-brand-accent)]"
            />
            <span>Presente na RENAME 2024</span>
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={highRiskOnly}
              onChange={(e) => setHighRiskOnly(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--color-brand-accent)]"
            />
            <span>Medicamentos de alta vigilância / controle reforçado</span>
          </label>

          <div className="flex items-center gap-2">
            <label
              htmlFor="sus-component-filter"
              className="text-[var(--color-text-muted)]"
            >
              Componente SUS:
            </label>
            <select
              id="sus-component-filter"
              value={susComponent}
              onChange={(e) => setSusComponent(e.target.value)}
              className="rounded border border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
            >
              <option value="">Todos</option>
              <option value="cbaf_atencao_basica">CBAF — Atenção Básica</option>
              <option value="cesaf_estrategico">CESAF — Estratégico</option>
              <option value="ceaf_especializado">CEAF — Especializado</option>
            </select>
          </div>

          <span className="tabular-clinical ml-auto text-[var(--color-text-muted)]">
            {loading
              ? "Pesquisando..."
              : `${items.length} princípio(s) ativo(s) exibido(s)`}
          </span>
        </div>
      </section>

      {errorText && (
        <div
          role="alert"
          className="border-l-2 border-red-600 bg-red-50/70 px-4 py-3 text-xs text-red-900 dark:border-red-400 dark:bg-red-950/30 dark:text-red-200"
        >
          {errorText}
        </div>
      )}

      {/* Lista editorial limpa de principios ativos */}
      {items.length === 0 ? (
        <section className="border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-5">
          <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
            Nenhum medicamento correspondente encontrado
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Tente pesquisar pelo princípio ativo oficial (DCB), por um nome
            comercial registrado na ANVISA ou remova um dos filtros ativos.
            Apenas registros reconciliados com confiança documental confirmada
            são exibidos no catálogo público.
          </p>
        </section>
      ) : (
        <div className="divide-y divide-[var(--color-border-subtle)] border-t border-b border-[var(--color-border-subtle)]">
          {items.map((item) => (
            <article
              key={item.id}
              className="py-4 transition-colors hover:bg-[var(--color-surface-card)]/60"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <Link
                      href={`/medicamentos/${item.slug}`}
                      className="font-[family-name:var(--font-display)] text-base font-semibold text-[var(--color-brand-primary)] transition-colors hover:text-[var(--color-brand-accent)]"
                    >
                      {item.displayName}
                    </Link>
                    <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                      {item.identityClassification === "official_dcb_confirmed"
                        ? "DCB oficial confirmada"
                        : item.identityClassification === "official_rename_name"
                          ? "Denominação RENAME 2024"
                          : item.identityClassification === "official_anvisa_name"
                            ? "Registro ANVISA/CMED"
                            : PHARMACOLOGY_IDENTITY_CLASSIFICATION_LABELS[
                                item.identityClassification
                              ] ?? "Registro oficial"}
                    </span>
                    {item.isHighRiskMedication && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-600/40 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-900 dark:border-amber-400/40 dark:bg-amber-950/30 dark:text-amber-200">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        Alta vigilância
                      </span>
                    )}
                    {item.hospitalRestrictedAny && (
                      <span className="rounded border border-red-600/35 bg-red-50/80 px-1.5 py-0.5 text-[10px] font-medium text-red-900 dark:border-red-400/40 dark:bg-red-950/30 dark:text-red-200">
                        Contém apresentação hospitalar
                      </span>
                    )}
                  </div>

                  {item.therapeuticClasses.length > 0 && (
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {item.therapeuticClasses[0]}
                    </p>
                  )}

                  {item.matchedPresentationHighlight && (
                    <p className="text-xs font-medium text-[var(--color-brand-accent)]">
                      Correspondência: {item.matchedPresentationHighlight}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Link
                    href={`/medicamentos/${item.slug}`}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] px-2.5 py-1 text-xs font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]"
                  >
                    Ver ficha
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href={`/prescricoes?medicamento=${encodeURIComponent(item.slug)}`}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--color-brand-accent)]/40 bg-[var(--color-brand-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-brand-primary)] transition-colors hover:border-[var(--color-brand-accent)]"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    Prescrever
                  </Link>
                </div>
              </div>

              {/* Metadados estruturados claramente diferenciados */}
              <dl className="mt-3 grid gap-x-6 gap-y-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
                    Nomes comerciais confirmados
                  </dt>
                  <dd className="mt-0.5 text-[var(--color-text-primary)]">
                    {item.sampleCommercialNames.length > 0
                      ? item.sampleCommercialNames.slice(0, 4).join(", ")
                      : "—"}
                    <span className="tabular-clinical ml-1 text-[var(--color-text-muted)]">
                      ({item.presentationsCount} apres.)
                    </span>
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
                    Concentrações / Formas
                  </dt>
                  <dd className="tabular-clinical mt-0.5 text-[var(--color-text-primary)]">
                    {item.sampleConcentrations.length > 0
                      ? item.sampleConcentrations.slice(0, 3).join(" · ")
                      : "Ver apresentações"}
                    {item.sampleForms[0] ? ` (${item.sampleForms[0]})` : ""}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
                    SUS / RENAME 2024
                  </dt>
                  <dd className="mt-0.5 text-[var(--color-text-primary)]">
                    {item.renameComponents.length > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[var(--color-brand-primary)]">
                        <ShieldCheck
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-brand-accent)]"
                          aria-hidden="true"
                        />
                        {item.renameComponents
                          .map((c) => SUS_COMPONENT_LABELS[c] ?? c)
                          .join(" / ")}
                      </span>
                    ) : (
                      <span className="text-[var(--color-text-muted)]">
                        Não identificado na RENAME 2024
                      </span>
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
                    Teto CMED PMC 18% (regulatório)
                  </dt>
                  <dd className="tabular-clinical mt-0.5 font-mono text-[var(--color-text-primary)]">
                    {item.cmedPmc18MinCents !== null
                      ? item.cmedPmc18MinCents === item.cmedPmc18MaxCents
                        ? formatCentsBrl(item.cmedPmc18MinCents)
                        : `${formatCentsBrl(item.cmedPmc18MinCents)} – ${formatCentsBrl(item.cmedPmc18MaxCents)}`
                      : "Sem PMC 18% na base"}
                  </dd>
                </div>
              </dl>

              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                <span>
                  Estado:{" "}
                  <strong className="font-medium text-[var(--color-text-secondary)]">
                    {CLINICAL_REVIEW_STATUS_LABELS[item.clinicalReviewStatus] ??
                      item.clinicalReviewStatus}
                  </strong>
                </span>
                {item.sampleStripes.length > 0 && (
                  <span>Tarja: {item.sampleStripes.join(" · ")}</span>
                )}
                {item.linkedPublishedChaptersCount > 0 && (
                  <span className="font-medium text-[var(--color-brand-accent)]">
                    Vinculado a {item.linkedPublishedChaptersCount} capítulo(s)
                    clínico(s) publicado(s)
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Rodape metodologico obrigatorio */}
      <footer className="flex items-start gap-2.5 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
          aria-hidden="true"
        />
        <p>
          <strong>Transparência de proveniência:</strong> dados de registro,
          apresentações, tarjas, restrições e tetos CMED (PF/PMC/PMVG) são
          provenientes dos conjuntos abertos oficiais da ANVISA/CMED; dados do
          SUS provêm da RENAME 2024 (2ª edição, Ministério da Saúde). Presença
          na RENAME não garante estoque local, teto CMED não representa preço
          praticado em balcão e a existência de registro regulatório não substitui
          revisão posológica clínica individualizada.
        </p>
      </footer>
    </div>
  );
}
