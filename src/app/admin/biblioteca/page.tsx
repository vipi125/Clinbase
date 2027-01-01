import React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  EDITORIAL_ROLES,
  listAdminLibraryOverview,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";

export const dynamic = "force-dynamic";

export default async function AdminLibraryOverviewPage() {
  const access = await requireAdminPageActor(
    "/admin/biblioteca",
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const specialties = await listAdminLibraryOverview(access.actor);

  const totals = specialties.reduce(
    (acc, sp) => ({
      withChapters: acc.withChapters + (sp.total > 0 ? 1 : 0),
      drafts: acc.drafts + sp.drafts,
      inReview: acc.inReview + sp.inReview,
      published: acc.published + sp.published,
      trackedClaims: acc.trackedClaims + sp.trackedClaims,
      claimsWithoutSource: acc.claimsWithoutSource + sp.claimsWithoutSource,
      incompleteLocations: acc.incompleteLocations + sp.incompleteLocations,
      pendingBrazil: acc.pendingBrazil + sp.pendingBrazilianApplicability,
    }),
    {
      withChapters: 0,
      drafts: 0,
      inReview: 0,
      published: 0,
      trackedClaims: 0,
      claimsWithoutSource: 0,
      incompleteLocations: 0,
      pendingBrazil: 0,
    },
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div className="space-y-1">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
            Biblioteca Editorial por Especialidade
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Cobertura editorial e rastreabilidade científica nas{" "}
            {specialties.length} especialidades cadastradas.
          </p>
        </div>

        <Link
          href="/admin/biblioteca/doencas/nova"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nova doença
        </Link>
      </header>

      {/* Indicadores objetivos de cobertura e pendencias cientificas */}
      <dl className="grid grid-cols-2 gap-4 border-b border-[var(--color-border-subtle)] pb-5 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Especialidades com temas
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {totals.withChapters} / {specialties.length}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {totals.published} publicado(s) · {totals.drafts} rascunho(s) ·{" "}
            {totals.inReview} em revisão
          </p>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Afirmações rastreadas
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {totals.trackedClaims}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {totals.claimsWithoutSource} sem fonte vinculada
          </p>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Localizações incompletas
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {totals.incompleteLocations}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Parciais ou pendentes de página exata
          </p>
        </div>

        <div>
          <dt className="text-[11px] text-[var(--color-text-muted)]">
            Aplicabilidade BR pendente
          </dt>
          <dd className="tabular-clinical mt-0.5 font-mono text-lg font-semibold text-[var(--color-brand-primary)]">
            {totals.pendingBrazil}
          </dd>
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            Sem avaliação ou em verificação regulatória
          </p>
        </div>
      </dl>

      <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
              <th scope="col" className="px-3 py-2.5 font-semibold">
                Especialidade
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Rascunhos
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Revisão
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Publicados
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Catálogo (BR/Intl)
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Afirmações
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Pendências (Loc/BR)
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                Ações
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border-subtle)]">
            {specialties.map((sp) => (
              <tr
                key={sp.id}
                className="transition-colors hover:bg-[var(--color-surface-card)]"
              >
                <td className="px-3 py-3 font-medium text-[var(--color-text-primary)]">
                  {sp.name}
                </td>
                <td className="tabular-clinical px-3 py-3 text-right font-mono text-[var(--color-text-secondary)]">
                  {sp.drafts}
                </td>
                <td className="tabular-clinical px-3 py-3 text-right font-mono text-[var(--color-text-secondary)]">
                  {sp.inReview}
                </td>
                <td className="tabular-clinical px-3 py-3 text-right font-mono font-semibold text-[var(--color-brand-primary)]">
                  {sp.published}
                </td>
                <td className="tabular-clinical px-3 py-3 text-right font-mono text-[var(--color-text-muted)]">
                  {sp.catalogNationalOrgs}/{sp.catalogInternationalOrgs}
                </td>
                <td className="tabular-clinical px-3 py-3 text-right font-mono text-[var(--color-text-secondary)]">
                  {sp.trackedClaims}
                  {sp.claimsWithoutSource > 0 && (
                    <span className="ml-1 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                      ({sp.claimsWithoutSource} s/ fonte)
                    </span>
                  )}
                </td>
                <td className="tabular-clinical px-3 py-3 text-right font-mono text-[var(--color-text-muted)]">
                  {sp.incompleteLocations} / {sp.pendingBrazilianApplicability}
                </td>
                <td className="px-3 py-3 text-right">
                  <div className="inline-flex items-center gap-3">
                    <Link
                      href={`/admin/biblioteca/doencas?specialtyId=${sp.id}`}
                      className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                    >
                      Capítulos ({sp.total})
                    </Link>
                    <Link
                      href={`/admin/biblioteca/doencas/nova?specialtyId=${sp.id}`}
                      className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                    >
                      + Novo
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
