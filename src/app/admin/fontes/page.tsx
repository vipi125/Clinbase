import React from "react";
import Link from "next/link";
import {
  EDITORIAL_ROLES,
  listAdminSources,
  requireAdminPageActor,
} from "@/services/admin";
import {
  SOURCE_TYPE_LABELS,
  SOURCE_TYPES,
  type ClinicalSourceType,
} from "@/services/library";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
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

  const sources = await listAdminSources(access.actor, {
    query: sp.q || undefined,
    sourceType,
  });

  return (
    <div className="space-y-6">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Biblioteca de Referências Científicas
        </h1>
        <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Fontes oficiais, diretrizes, PCDTs, bulas ANVISA e literatura primária
          verificável para fundamentação dos capítulos clínicos.
        </p>
      </header>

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

      <ScientificDiscoveryPanel />

      <SourcesManager sources={sources} />
    </div>
  );
}
