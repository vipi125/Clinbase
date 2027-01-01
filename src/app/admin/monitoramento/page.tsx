import React from "react";
import { EDITORIAL_ROLES, requireAdminPageActor } from "@/services/admin";
import { listContinuousMonitoringDashboard } from "@/services/evidence";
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

  const dashboard = await listContinuousMonitoringDashboard(access.actor);
  const canCloseAlerts =
    access.actor.role === "clinical_reviewer" || access.actor.role === "admin";

  return (
    <div className="space-y-6">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-brand-accent-foreground)] uppercase">
          Inteligência Científica e Monitoramento Contínuo
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Monitoramento de Evidências, Diretrizes e Alertas Editoriais
        </h1>
        <p className="max-w-3xl text-sm text-[var(--color-text-secondary)]">
          Descoberta controlada em bases científicas, correspondência explicável
          com fontes, afirmações clínicas e capítulos, diferenciação entre
          evidência internacional e protocolos brasileiros e fila de triagem
          auditável. Nenhuma alteração clínica é aplicada ou publicada
          automaticamente.
        </p>
      </header>

      <dl
        aria-label="Indicadores de monitoramento científico"
        className="grid grid-cols-2 divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] sm:grid-cols-4 lg:grid-cols-8 sm:divide-x sm:divide-y-0"
      >
        {[
          { label: "Alertas novos", value: dashboard.summary.newAlerts },
          {
            label: "Aguardando análise",
            value: dashboard.summary.awaitingDecision,
          },
          {
            label: "Impacto crítico",
            value: dashboard.summary.criticalAlerts,
            emphasis: dashboard.summary.criticalAlerts > 0,
          },
          {
            label: "Alto impacto",
            value: dashboard.summary.highImpactAlerts,
          },
          {
            label: "Fontes atualizadas",
            value: dashboard.summary.updatedSources,
          },
          {
            label: "Capítulos afetados",
            value: dashboard.summary.impactedChaptersCount,
          },
          {
            label: "Claims afetadas",
            value: dashboard.summary.impactedClaimsCount,
          },
          { label: "Resolvidos", value: dashboard.summary.resolvedAlerts },
        ].map((item) => (
          <div key={item.label} className="px-3 py-3">
            <dt className="text-[11px] leading-tight text-[var(--color-text-secondary)]">
              {item.label}
            </dt>
            <dd
              className={`tabular-clinical mt-1 font-mono text-xl font-semibold ${
                item.emphasis
                  ? "text-red-700 dark:text-red-300"
                  : "text-[var(--color-brand-primary)]"
              }`}
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>

      <MonitoringConsole
        events={dashboard.events}
        runs={dashboard.runs}
        filterOptions={dashboard.filterOptions}
        canCloseAlerts={canCloseAlerts}
      />
    </div>
  );
}
