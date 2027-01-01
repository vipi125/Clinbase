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
  const s = dashboard.summary;

  return (
    <div className="space-y-6">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-brand-accent-foreground)] uppercase">
          Inteligência Científica, Cobertura das 29 Especialidades e Monitoramento Nacional
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Monitoramento Científico, Cobertura Nacional e Alertas Editoriais
        </h1>
        <p className="max-w-3xl text-sm text-[var(--color-text-secondary)]">
          Descoberta direcionada por especialidade em bases internacionais e
          fontes oficiais brasileiras (CONITEC, Ministério da Saúde, ANVISA Dados
          Abertos e periódicos nacionais), correspondência com nível de
          confiança explicável e fila de triagem auditável. Nenhuma alteração
          clínica é aplicada ou publicada automaticamente.
        </p>
      </header>

      <dl
        aria-label="Indicadores reais de cobertura e monitoramento científico"
        className="grid grid-cols-2 divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)] sm:grid-cols-3 lg:grid-cols-6 sm:divide-x"
      >
        {[
          {
            label: "Especialidades cobertas",
            value: `${s.configuredSpecialties}/${s.totalSpecialties}`,
            sub: `${s.testedSpecialties} testada(s)`,
          },
          {
            label: "Organizações / Fontes",
            value: `${s.monitoredOrganizations}`,
            sub: `${s.activeSourcesCount} fontes ativas`,
          },
          {
            label: "Provedores ativos",
            value: `${s.operationalProvidersCount}`,
            sub: `${s.totalDiscoveredDocuments} doc. coletados`,
          },
          {
            label: "Alta prioridade / Críticos",
            value: `${s.criticalAlerts + s.highImpactAlerts}`,
            sub: `${s.criticalAlerts} crítico(s) · ${s.highImpactAlerts} alto(s)`,
            emphasis: s.criticalAlerts > 0,
          },
          {
            label: "Aguardando análise",
            value: `${s.awaitingDecision}`,
            sub: `${s.newAlerts} novo(s) · ${s.resolvedAlerts} resolvido(s)`,
          },
          {
            label: "Sinais BR / Farmacologia",
            value: `${s.nationalAlertsCount}`,
            sub: `${s.pharmacologyAlertsCount} farmacovig. · ${s.failedRunsCount} falha(s)`,
          },
        ].map((item) => (
          <div key={item.label} className="px-3.5 py-3">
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
            <p className="tabular-clinical mt-0.5 text-[11px] text-[var(--color-text-muted)]">
              {item.sub}
            </p>
          </div>
        ))}
      </dl>

      <MonitoringConsole
        events={dashboard.events}
        runs={dashboard.runs}
        specialtyCoverageMatrix={dashboard.specialtyCoverageMatrix}
        filterOptions={dashboard.filterOptions}
        canCloseAlerts={canCloseAlerts}
      />
    </div>
  );
}
