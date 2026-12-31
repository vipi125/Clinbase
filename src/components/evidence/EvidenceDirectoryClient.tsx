"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ExternalLink,
  Filter,
  Search,
  ShieldCheck,
} from "lucide-react";
import {
  EVIDENCE_CATEGORIES,
  EVIDENCE_CATEGORY_LABELS,
  SOURCE_ORGANIZATION_KIND_LABELS,
  SOURCE_ORGANIZATION_KINDS,
  SOURCE_SCOPE_LABELS,
  SOURCE_SCOPES,
  SOURCE_VERIFICATION_STATUS_LABELS,
  SUS_COMPONENT_LABELS,
  type EvidenceCategory,
  type SourceOrganizationKind,
  type SourceScope,
} from "@/services/evidence/constants";
import type {
  EnrichedScientificSourceItem,
  GuidelineAlgorithmItem,
  RenameCatalogItem,
  ScientificOrganizationItem,
} from "@/services/evidence/evidence-service";
import type { ClinicalSourceType } from "@/services/library/snapshot";
import { AlgorithmViewer } from "./AlgorithmViewer";
import { EvidenceReferencePanel } from "./EvidenceReferencePanel";

type ActiveTab = "organizations" | "sources" | "rename" | "algorithms";

export interface EvidenceDirectoryClientProps {
  readonly specialties: readonly { id: string; slug: string; name: string }[];
  readonly organizations: readonly ScientificOrganizationItem[];
  readonly sources: readonly EnrichedScientificSourceItem[];
  readonly renameEntries: readonly RenameCatalogItem[];
  readonly algorithms: readonly GuidelineAlgorithmItem[];
  readonly stats: {
    readonly totalOrganizations: number;
    readonly verifiedOrganizations: number;
    readonly totalSources: number;
    readonly totalRenameEntries: number;
    readonly totalAlgorithms: number;
  };
  readonly initialFilters: {
    readonly query: string;
    readonly specialtySlug: string;
    readonly scope: string;
    readonly orgKind: string;
    readonly evidenceCategory: string;
    readonly susComponent: string;
  };
}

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

export function EvidenceDirectoryClient({
  specialties,
  organizations,
  sources,
  renameEntries,
  algorithms,
  stats,
  initialFilters,
}: EvidenceDirectoryClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>("organizations");
  const [query, setQuery] = useState(initialFilters.query);
  const [specialtySlug, setSpecialtySlug] = useState(
    initialFilters.specialtySlug,
  );
  const [scope, setScope] = useState(initialFilters.scope);
  const [orgKind, setOrgKind] = useState(initialFilters.orgKind);
  const [evidenceCategory, setEvidenceCategory] = useState(
    initialFilters.evidenceCategory,
  );
  const [susComponent, setSusComponent] = useState(initialFilters.susComponent);

  function applyFilters(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (specialtySlug) params.set("especialidade", specialtySlug);
    if (scope) params.set("escopo", scope);
    if (orgKind) params.set("tipo", orgKind);
    if (evidenceCategory) params.set("evidencia", evidenceCategory);
    if (susComponent) params.set("sus", susComponent);
    const qs = params.toString();
    router.push(qs ? `/evidencias?${qs}` : "/evidencias");
  }

  function clearFilters() {
    setQuery("");
    setSpecialtySlug("");
    setScope("");
    setOrgKind("");
    setEvidenceCategory("");
    setSusComponent("");
    router.push("/evidencias");
  }

  const hasActiveFilters = Boolean(
    query ||
      specialtySlug ||
      scope ||
      orgKind ||
      evidenceCategory ||
      susComponent,
  );

  const tabs: { id: ActiveTab; label: string; count: number }[] = [
    {
      id: "organizations",
      label: "Sociedades, periódicos e bases",
      count: organizations.length,
    },
    {
      id: "sources",
      label: "Fontes e referências",
      count: sources.length,
    },
    {
      id: "rename",
      label: "RENAME / SUS",
      count: renameEntries.length,
    },
    {
      id: "algorithms",
      label: "Algoritmos e fluxogramas",
      count: algorithms.length,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Metricas objetivas em faixa editorial plana */}
      <dl className="grid grid-cols-2 gap-4 border-y border-[var(--color-border-subtle)] py-4 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Organizações catalogadas
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.totalOrganizations}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {stats.verifiedOrganizations} com URL confirmada (HTTP 2xx/3xx)
          </p>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Especialidades cobertas
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {specialties.length}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Cobertura integral da taxonomia
          </p>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Fontes bibliográficas
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.totalSources}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Com citação ABNT e Vancouver
          </p>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            RENAME e algoritmos
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {stats.totalRenameEntries} / {stats.totalAlgorithms}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Entradas SUS / fluxogramas revisados
          </p>
        </div>
      </dl>

      {/* Formulario de busca e filtros */}
      <form
        onSubmit={applyFilters}
        aria-label="Filtrar catálogo científico e SUS"
        className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6"
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar sociedade, periódico, DOI, PMID, princípio ativo ou algoritmo..."
              aria-label="Termo de busca científica"
              className="h-10 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] pr-3 pl-9 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
            />
          </div>

          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-4 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-opacity hover:opacity-95"
          >
            <Filter className="h-3.5 w-3.5" aria-hidden="true" />
            Filtrar
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-10 items-center rounded-lg border border-[var(--color-border-subtle)] px-3 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-subtle)]"
            >
              Limpar
            </button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={specialtySlug}
            onChange={(e) => setSpecialtySlug(e.target.value)}
            aria-label="Filtrar por especialidade"
            className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            <option value="">Todas as especialidades ({specialties.length})</option>
            {specialties.map((sp) => (
              <option key={sp.id} value={sp.slug}>
                {sp.name}
              </option>
            ))}
          </select>

          <select
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            aria-label="Filtrar por abrangência"
            className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            <option value="">Nacional e Internacional</option>
            {SOURCE_SCOPES.map((sc) => (
              <option key={sc} value={sc}>
                {SOURCE_SCOPE_LABELS[sc as SourceScope]}
              </option>
            ))}
          </select>

          <select
            value={orgKind}
            onChange={(e) => setOrgKind(e.target.value)}
            aria-label="Filtrar por tipo de organização"
            className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            <option value="">Todos os tipos de organização</option>
            {SOURCE_ORGANIZATION_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {SOURCE_ORGANIZATION_KIND_LABELS[kind as SourceOrganizationKind]}
              </option>
            ))}
          </select>

          <select
            value={evidenceCategory}
            onChange={(e) => setEvidenceCategory(e.target.value)}
            aria-label="Filtrar por categoria de evidência"
            className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            <option value="">Todas as categorias de evidência</option>
            {EVIDENCE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {EVIDENCE_CATEGORY_LABELS[cat as EvidenceCategory]}
              </option>
            ))}
          </select>

          <select
            value={susComponent}
            onChange={(e) => setSusComponent(e.target.value)}
            aria-label="Filtrar por componente SUS / RENAME"
            className="h-9 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            <option value="">Todos os componentes SUS</option>
            {Object.entries(SUS_COMPONENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </form>

      {/* Navegacao por abas */}
      <div
        role="tablist"
        aria-label="Categorias do catálogo científico"
        className="flex flex-wrap gap-1 border-b border-[var(--color-border-subtle)]"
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
              className={`border-b-2 px-3.5 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? "border-[var(--color-brand-accent)] text-[var(--color-brand-primary)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              {tab.label}{" "}
              <span className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
                ({tab.count})
              </span>
            </button>
          );
        })}
      </div>

      {/* Aba 1: Organizacoes, Sociedades, Periodicos e Bases */}
      {activeTab === "organizations" && (
        <section aria-label="Sociedades, periódicos e bases de indexação" className="space-y-4">
          {organizations.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhuma organização encontrada para os filtros selecionados.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-subtle)] border-b border-[var(--color-border-subtle)]">
              {organizations.map((org) => {
                const verifiedDate = formatDatePtBr(org.lastVerifiedAt);
                return (
                  <article
                    key={org.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3.5 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h2 className="font-semibold text-[var(--color-text-primary)]">
                          {org.acronym ? `${org.acronym} — ${org.name}` : org.name}
                        </h2>
                        <span className="text-[11px] text-[var(--color-text-muted)]">
                          {SOURCE_ORGANIZATION_KIND_LABELS[org.kind]} ·{" "}
                          {SOURCE_SCOPE_LABELS[org.scope]}
                        </span>
                      </div>

                      {org.description && (
                        <p className="max-w-3xl text-[var(--color-text-secondary)]">
                          {org.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                        <span>
                          Status documental:{" "}
                          <strong className="font-medium text-[var(--color-text-secondary)]">
                            {SOURCE_VERIFICATION_STATUS_LABELS[org.verificationStatus]}
                          </strong>
                          {org.httpStatusCode ? ` (HTTP ${org.httpStatusCode})` : ""}
                        </span>
                        {verifiedDate && (
                          <span className="tabular-clinical">
                            Última verificação documental: {verifiedDate}
                          </span>
                        )}
                        {org.issn && (
                          <span className="font-mono">ISSN: {org.issn}</span>
                        )}
                      </div>

                      {org.specialtyNames.length > 0 && (
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          Especialidades: {org.specialtyNames.join(" · ")}
                        </p>
                      )}
                    </div>

                    {org.officialUrl && (
                      <a
                        href={org.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--color-border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-brand-accent-foreground)] hover:bg-[var(--color-surface-subtle)]"
                      >
                        Site oficial
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Aba 2: Fontes e referencias bibliograficas */}
      {activeTab === "sources" && (
        <section aria-label="Fontes bibliográficas cadastradas" className="space-y-4">
          {sources.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhuma fonte bibliográfica publicada ou correspondente aos filtros
              foi encontrada. Referências científicas são adicionadas conforme a
              curadoria editorial de cada capítulo.
            </p>
          ) : (
            <ol className="divide-y divide-[var(--color-border-subtle)] border-b border-[var(--color-border-subtle)]">
              {sources.map((src, idx) => (
                <li key={src.id} className="py-4">
                  <EvidenceReferencePanel
                    indexNumber={idx + 1}
                    reference={{
                      id: src.id,
                      title: src.title,
                      institution: src.institution,
                      author: src.authors,
                      journalOrPublisher: src.journalOrPublisher,
                      volume: src.volume,
                      issue: src.issue,
                      pages: src.pages,
                      publicationYear: src.publicationYear,
                      sourceType: src.sourceType as ClinicalSourceType,
                      evidenceCategory: src.evidenceCategory,
                      versionLabel: src.versionLabel,
                      doi: src.doi,
                      pmid: src.pmid,
                      pmcid: src.pmcid,
                      nctId: src.nctId,
                      url: src.url,
                      accessedAt: src.accessedAt,
                      verificationStatus: src.verificationStatus,
                      lastVerifiedAt: src.lastVerifiedAt,
                      retractionNote: src.retractionNote,
                      abntCitation: src.abntCitation,
                      vancouverCitation: src.vancouverCitation,
                    }}
                  />
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {/* Aba 3: RENAME / SUS */}
      {activeTab === "rename" && (
        <section aria-label="Consulta estruturada RENAME e componentes do SUS" className="space-y-4">
          <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-3 text-xs text-[var(--color-text-secondary)]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
              aria-hidden="true"
            />
            <p>
              A consulta RENAME/SUS apresenta apenas registros oficialmente
              verificados (CBAF, CESAF, CEAF/PCDT e uso hospitalar). A inclusão
              na RENAME não garante disponibilidade física imediata em todas as
              unidades de saúde, e o registro sanitário na ANVISA não equivale a
              incorporação no SUS.
            </p>
          </div>

          {renameEntries.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhuma entrada verificada da RENAME cadastrada para os filtros
              atuais. As entradas são incorporadas apenas após conferência
              documental da edição vigente do Ministério da Saúde.
            </p>
          ) : (
            <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
              {renameEntries.map((item) => {
                const verifiedDate = formatDatePtBr(item.lastVerifiedAt);
                return (
                  <article key={item.id} className="space-y-1.5 py-3.5 text-xs">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h2 className="font-semibold text-[var(--color-text-primary)]">
                        {item.activeIngredient} — {item.presentation}
                      </h2>
                      <span className="font-mono text-[11px] text-[var(--color-brand-accent-foreground)]">
                        {SUS_COMPONENT_LABELS[item.financingComponent] ??
                          item.financingComponent}
                      </span>
                    </div>
                    <p className="text-[var(--color-text-secondary)]">
                      Forma farmacêutica: {item.pharmaceuticalForm}
                      {item.concentration ? ` · ${item.concentration}` : ""} ·
                      Edição: {item.renameVersion}
                    </p>
                    {item.pcdtReference && (
                      <p className="text-[11px] text-[var(--color-text-secondary)]">
                        PCDT relacionado: {item.pcdtReference}
                      </p>
                    )}
                    {item.dispensingRestrictions && (
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        Critérios / restrições de dispensação:{" "}
                        {item.dispensingRestrictions}
                      </p>
                    )}
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      Status documental:{" "}
                      {SOURCE_VERIFICATION_STATUS_LABELS[item.verificationStatus]}
                      {verifiedDate
                        ? ` · Última verificação documental: ${verifiedDate}`
                        : ""}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Aba 4: Algoritmos e fluxogramas */}
      {activeTab === "algorithms" && (
        <section aria-label="Algoritmos e fluxogramas clínicos" className="space-y-4">
          {algorithms.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)]">
              Nenhum algoritmo ou fluxograma clinicamente revisado publicado
              para os filtros atuais.
            </p>
          ) : (
            <AlgorithmViewer algorithms={algorithms} />
          )}
        </section>
      )}
    </div>
  );
}
