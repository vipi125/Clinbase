import React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import {
  EDITORIAL_ROLES,
  listAdminDiseases,
  listFormLookups,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";

export const dynamic = "force-dynamic";

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatHumanReviewStage(
  stage:
    | "draft_unreviewed"
    | "in_human_review"
    | "human_approved_pending_publish"
    | "published_human_reviewed"
    | "archived",
): string {
  switch (stage) {
    case "published_human_reviewed":
      return "Revisado por humano e publicado";
    case "human_approved_pending_publish":
      return "Aprovado por revisor — aguarda publicação";
    case "in_human_review":
      return "Em revisão clínica humana";
    case "archived":
      return "Arquivado";
    default:
      return "Preparado (aguarda revisão humana)";
  }
}

export default async function AdminDiseasesListPage({
  searchParams,
}: {
  searchParams: Promise<{
    specialtyId?: string;
    status?: string;
    q?: string;
  }>;
}) {
  const access = await requireAdminPageActor(
    "/admin/biblioteca/doencas",
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const sp = await searchParams;
  const statusFilter =
    sp.status === "draft" ||
    sp.status === "in_review" ||
    sp.status === "published" ||
    sp.status === "archived"
      ? sp.status
      : undefined;

  const [diseases, lookups] = await Promise.all([
    listAdminDiseases(access.actor, {
      specialtyId: sp.specialtyId || undefined,
      status: statusFilter,
      query: sp.q || undefined,
    }),
    listFormLookups(access.actor),
  ]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-5">
        <div className="space-y-1">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
            Doenças e Capítulos Clínicos
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Cadastre, organize a hierarquia, redija seções, vincule referências
            e acompanhe o ciclo de revisão.
          </p>
        </div>

        <Link
          href="/admin/biblioteca/doencas/nova"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Nova doença / capítulo
        </Link>
      </header>

      {/* Filtros server-side via GET */}
      <form
        method="GET"
        className="grid gap-3 border-b border-[var(--color-border-subtle)] pb-5 sm:grid-cols-4"
      >
        <input
          type="search"
          name="q"
          defaultValue={sp.q ?? ""}
          placeholder="Buscar por título, slug ou resumo..."
          aria-label="Buscar doenças"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
        />

        <select
          name="specialtyId"
          defaultValue={sp.specialtyId ?? ""}
          aria-label="Filtrar por especialidade"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs text-[var(--color-text-primary)]"
        >
          <option value="">Todas as especialidades</option>
          {lookups.specialties.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>

        <select
          name="status"
          defaultValue={statusFilter ?? ""}
          aria-label="Filtrar por status editorial"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs text-[var(--color-text-primary)]"
        >
          <option value="">Todos os status</option>
          <option value="draft">Rascunho</option>
          <option value="in_review">Em revisão</option>
          <option value="published">Publicado</option>
          <option value="archived">Arquivado</option>
        </select>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="inline-flex h-9 items-center justify-center rounded-md bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)] transition-colors hover:bg-[var(--color-brand-primary-hover)]"
          >
            Filtrar
          </button>
          {(sp.q || sp.specialtyId || statusFilter) && (
            <Link
              href="/admin/biblioteca/doencas"
              className="text-xs text-[var(--color-text-secondary)] underline-offset-4 hover:underline"
            >
              Limpar
            </Link>
          )}
        </div>
      </form>

      {diseases.length === 0 ? (
        <section className="border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <p className="font-semibold text-[var(--color-text-primary)]">
            Nenhum capítulo encontrado para os filtros selecionados
          </p>
          <p className="mt-1">
            Cadastre o primeiro capítulo clínico real clicando em{" "}
            <Link
              href="/admin/biblioteca/doencas/nova"
              className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
            >
              Nova doença / capítulo
            </Link>
            .
          </p>
        </section>
      ) : (
        <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Capítulo / Doença
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Especialidade
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Status
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Fontes e Rastreabilidade
                </th>
                <th scope="col" className="px-3 py-2.5 font-semibold">
                  Versão / Revisão
                </th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {diseases.map((item) => (
                <tr
                  key={item.id}
                  className="transition-colors hover:bg-[var(--color-surface-card)]"
                >
                  <td className="px-3 py-3">
                    <Link
                      href={`/admin/biblioteca/doencas/${item.id}`}
                      className="font-semibold text-[var(--color-brand-primary)] hover:text-[var(--color-brand-accent)]"
                    >
                      {item.name}
                    </Link>
                    <p className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                      /{item.specialtySlug}/{item.slug}
                      {item.icd10Codes.length > 0
                        ? ` · CID-10: ${item.icd10Codes.join(", ")}`
                        : ""}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-[var(--color-text-secondary)]">
                    {item.specialtyName}
                  </td>
                  <td className="px-3 py-3">
                    <AdminStatusBadge
                      editorialStatus={item.editorialStatus}
                      reviewDecision={item.reviewDecision}
                    />
                  </td>
                  <td className="px-3 py-3 text-[11px] text-[var(--color-text-secondary)]">
                    <p className="tabular-clinical font-mono">
                      Fontes: {item.linkedSourcesCount} ({item.verifiedSourcesCount}{" "}
                      verif. · {item.confirmedActiveSourcesCount} vigentes) ·{" "}
                      Afirm.: {item.trackedClaimsCount}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                      Loc.: {item.exactLocationsCount} exata ·{" "}
                      {item.partialLocationsCount} parcial ·{" "}
                      {item.unverifiedLocationsCount} n/verif. | BR:{" "}
                      {item.groundedBrazilianApplicabilityCount} fund. ·{" "}
                      {item.pendingBrazilianApplicabilityCount} pend.
                      {item.claimsWithoutSourceCount > 0
                        ? ` · ${item.claimsWithoutSourceCount} s/ fonte`
                        : ""}
                      {item.identifiedUpdatesCount > 0
                        ? ` · ${item.identifiedUpdatesCount} atualização(ões) identificada(s)`
                        : ""}
                    </p>
                  </td>
                  <td className="tabular-clinical px-3 py-3 text-[11px] text-[var(--color-text-secondary)]">
                    <p className="font-mono">
                      {item.currentVersion > 0
                        ? `v${item.currentVersion}`
                        : "Rascunho v0"}
                    </p>
                    <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                      {formatHumanReviewStage(item.humanReviewStage)}
                      {item.lastReviewedAt
                        ? ` · ${formatShortDate(item.lastReviewedAt)}`
                        : ""}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="inline-flex items-center gap-3">
                      <Link
                        href={`/admin/biblioteca/doencas/${item.id}`}
                        className="font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                      >
                        Editar
                      </Link>
                      <Link
                        href={`/admin/biblioteca/doencas/${item.id}/preview`}
                        className="text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      >
                        Pré-visualizar
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
