import React from "react";
import {
  EDITORIAL_ROLES,
  listAdminSources,
  listFormLookups,
  requireAdminPageActor,
} from "@/services/admin";
import { listAdminEvidenceWorkbenchData } from "@/services/evidence";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { EvidenceWorkbench } from "@/components/admin/EvidenceWorkbench";

export const dynamic = "force-dynamic";

export default async function AdminEvidencePage() {
  const access = await requireAdminPageActor(
    "/admin/evidencias",
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const [diseases, lookups, sources] = await Promise.all([
    listAdminEvidenceWorkbenchData(access.actor),
    listFormLookups(access.actor),
    listAdminSources(access.actor),
  ]);

  const canApprove =
    access.actor.role === "clinical_reviewer" || access.actor.role === "admin";

  return (
    <div className="space-y-6">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Evidências, Rastreabilidade e Aplicabilidade Brasileira
        </h1>
        <p className="max-w-3xl text-sm text-[var(--color-text-secondary)]">
          Relacione recomendações clínicas diretamente às seções do capítulo,
          aponte página/seção/tabela exatas na diretriz original, registre a
          aplicabilidade brasileira (documento nacional, ANVISA e SUS) por
          afirmação e gerencie algoritmos clínicos revisados.
        </p>
      </header>

      <EvidenceWorkbench
        diseases={diseases}
        specialties={lookups.specialties}
        sources={sources}
        canApprove={canApprove}
      />
    </div>
  );
}
