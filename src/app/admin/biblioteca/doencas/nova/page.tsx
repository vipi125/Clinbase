import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  EDITORIAL_ROLES,
  listFormLookups,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { CreateDiseaseForm } from "@/components/admin/CreateDiseaseForm";

export const dynamic = "force-dynamic";

export default async function NewDiseasePage({
  searchParams,
}: {
  searchParams: Promise<{ specialtyId?: string }>;
}) {
  const access = await requireAdminPageActor(
    "/admin/biblioteca/doencas/nova",
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const sp = await searchParams;
  const lookups = await listFormLookups(access.actor);

  return (
    <div className="space-y-6">
      <header className="space-y-2 border-b border-[var(--color-border-subtle)] pb-5">
        <Link
          href="/admin/biblioteca/doencas"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Voltar para doenças
        </Link>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Nova doença ou capítulo clínico
        </h1>
        <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Defina a identificação inicial e a posição hierárquica. Em seguida,
          você poderá estruturar as seções clínicas, linhas terapêuticas e
          referências científicas.
        </p>
      </header>

      <CreateDiseaseForm
        actorRole={access.actor.role}
        initialSpecialtyId={sp.specialtyId}
        specialties={lookups.specialties}
        parentCandidates={lookups.parentCandidates}
      />
    </div>
  );
}
