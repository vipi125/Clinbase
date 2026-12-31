import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  EDITORIAL_ROLES,
  getAdminDiseaseDetail,
  listAdminSources,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { DiseaseEditorWorkspace } from "@/components/admin/DiseaseEditorWorkspace";

export const dynamic = "force-dynamic";

export default async function AdminDiseaseEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await requireAdminPageActor(
    `/admin/biblioteca/doencas/${id}`,
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const [detail, allSources] = await Promise.all([
    getAdminDiseaseDetail(access.actor, id),
    listAdminSources(access.actor),
  ]);

  if (!detail) {
    notFound();
  }

  return (
    <div className="space-y-4">
      <Link
        href="/admin/biblioteca/doencas"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-brand-accent)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Voltar para doenças e capítulos
      </Link>

      <DiseaseEditorWorkspace
        actorId={access.actor.actorId}
        actorRole={access.actor.role}
        detail={detail}
        allSources={allSources}
      />
    </div>
  );
}
