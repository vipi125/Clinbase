import React from "react";
import {
  EDITORIAL_ROLES,
  getPharmacologyEditorialDashboard,
  requireAdminPageActor,
} from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { PharmacologyEditorialWorkbench } from "@/components/admin/PharmacologyEditorialWorkbench";

export const dynamic = "force-dynamic";

export default async function AdminMedicationsPage() {
  const access = await requireAdminPageActor(
    "/admin/medicamentos",
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const initialData = await getPharmacologyEditorialDashboard(access.actor);

  return (
    <PharmacologyEditorialWorkbench
      initialData={initialData}
      actorRole={access.actor.role}
    />
  );
}
