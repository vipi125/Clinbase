import React from "react";
import type { Metadata } from "next";
import { EDITORIAL_ROLES, requireAdminPageActor } from "@/services/admin";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { AdminNav } from "@/components/admin/AdminNav";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Núcleo Editorial · CLINBASE",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const access = await requireAdminPageActor("/admin", EDITORIAL_ROLES);

  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminNav actorRole={access.actor.role} />
      {children}
    </div>
  );
}
