import React from "react";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  getPharmacologyMonographDetail,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { MonographReviewWorkspace } from "@/components/admin/MonographReviewWorkspace";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function AdminMedicationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await requireAdminPageActor(
    `/admin/medicamentos/${id}`,
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  try {
    const detail = await getPharmacologyMonographDetail(access.actor, id);
    return (
      <MonographReviewWorkspace
        initialDetail={detail}
        actorRole={access.actor.role}
      />
    );
  } catch (error) {
    if (error instanceof AdminServiceError && error.status === 404) {
      notFound();
    }
    throw error;
  }
}
