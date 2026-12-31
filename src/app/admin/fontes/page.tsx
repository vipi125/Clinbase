import React from "react";
import Link from "next/link";
import {
  EDITORIAL_ROLES,
  listAdminSources,
  requireAdminPageActor,
  REVIEWER_ROLES,
} from "@/services/admin";
import { listAdminSourceOrganizations } from "@/services/evidence/organization-registry-service";
import {
  SOURCE_TYPE_LABELS,
  SOURCE_TYPES,
  type ClinicalSourceType,
} from "@/services/library";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { OrganizationRegistryManager } from "@/components/admin/OrganizationRegistryManager";
import { ScientificDiscoveryPanel } from "@/components/admin/ScientificDiscoveryPanel";
import { SourcesManager } from "@/components/admin/SourcesManager";

export const dynamic = "force-dynamic";

export default async function AdminSourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sourceType?: string }>;
}) {
  const access = await requireAdminPageActor("/admin/fontes", EDITORIAL_ROLES);
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const sp = await searchParams;
  const sourceType =
    sp.sourceType &&
    (SOURCE_TYPES as readonly string[]).includes(sp.sourceType)
      ? (sp.sourceType as ClinicalSourceType)
      : undefined;

  const [orgRegistry, sources] = await Promise.all([
    listAdminSourceOrganizations(access.actor, { includeInactive: true }),
    listAdminSources(access.actor, {
      query: sp.q || undefined,
      sourceType,
    }),
  ]);

  const canManageLifecycle = REVIEWER_ROLES.includes(access.actor.role);

  return (
    <div className="space-y-8">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Catálogo Científico e Biblioteca de Fontes
        </h1>
        <p className="max-w-3xl text-sm text-[var(--color-text-secondary)]">
          Gerencie organizações médicas, periódicos, bases de indexação e
          publicações verificáveis (diretrizes, PCDTs, bulas ANVISA e estudos
          primários) com verificação documental real e histórico preservado.
        </p>
      </header>

      {/* 1. Catalogo de Organizacoes, Periodicos e Bases Cientificas */}
      <OrganizationRegistryManager
        organizations={orgRegistry.organizations}
        specialties={orgRegistry.specialties}
        stats={orgRegistry.stats}
        canManageLifecycle={canManageLifecycle}
      />

      {/* 2. Descoberta Bibliografica Assistida (Crossref, PubMed, Europe PMC, ClinicalTrials, OpenAlex) */}
      <ScientificDiscoveryPanel />

      {/* 3. Publicacoes e Referencias Individuais (public.sources) */}
      <section aria-labelledby="publications-heading" className="space-y-5">
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Publicações vinculáveis aos capítulos
          </p>
          <h2
            id="publications-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
          >
            Referências bibliográficas cadastradas ({sources.length})
          </h2>
        </div>

        <form
          method="GET"
          className="grid gap-3 border-b border-[var(--color-border-subtle)] pb-4 sm:grid-cols-3"
        >
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ""}
            placeholder="Pesquisar título, instituição, autores ou DOI..."
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs"
          />
          <select
            name="sourceType"
            defaultValue={sourceType ?? ""}
            className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
          >
            <option value="">Todos os tipos de fonte</option>
            {SOURCE_TYPES.map((st) => (
              <option key={st} value={st}>
                {SOURCE_TYPE_LABELS[st]}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex h-9 items-center rounded-md bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)]"
            >
              Filtrar
            </button>
            {(sp.q || sourceType) && (
              <Link
                href="/admin/fontes"
                className="text-xs text-[var(--color-text-secondary)] underline"
              >
                Limpar
              </Link>
            )}
          </div>
        </form>

        <SourcesManager
          sources={sources}
          canManageLifecycle={canManageLifecycle}
        />
      </section>
    </div>
  );
}
