import React from "react";
import { EDITORIAL_ROLES, requireAdminPageActor } from "@/services/admin";
import { listMonitoringEvents } from "@/services/evidence";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { MonitoringConsole } from "@/components/admin/MonitoringConsole";

export const dynamic = "force-dynamic";

export default async function AdminMonitoringPage() {
  const access = await requireAdminPageActor(
    "/admin/monitoramento",
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const { events, summary } = await listMonitoringEvents(access.actor);
  const canResolve =
    access.actor.role === "clinical_reviewer" || access.actor.role === "admin";

  return (
    <div className="space-y-6">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Monitoramento Científico e Alertas Editoriais
        </h1>
        <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Fluxo formal: Detecção → Verificação documental → Análise de impacto →
          Alerta editorial → Revisão humana. Nenhuma atualização é publicada
          automaticamente.
        </p>
      </header>

      <dl className="grid divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] sm:grid-cols-3 lg:grid-cols-6 sm:divide-x sm:divide-y-0">
        {[
          { label: "Alertas abertos", value: summary.openAlerts },
          { label: "Impacto crítico", value: summary.criticalAlerts },
          { label: "Falha verificação", value: summary.failedSources },
          { label: "Fontes retratadas", value: summary.retractedSources },
          { label: "Substituídas", value: summary.supersededSources },
          { label: "Afirmações sem fonte", value: summary.claimsWithoutLinks },
        ].map((item) => (
          <div key={item.label} className="px-3.5 py-3">
            <dt className="text-[11px] text-[var(--color-text-secondary)]">
              {item.label}
            </dt>
            <dd className="tabular-clinical mt-1 font-mono text-xl font-semibold text-[var(--color-brand-primary)]">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>

      <MonitoringConsole events={events} canResolve={canResolve} />
    </div>
  );
}
