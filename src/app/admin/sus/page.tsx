import React from "react";
import { ExternalLink } from "lucide-react";
import { EDITORIAL_ROLES, requireAdminPageActor } from "@/services/admin";
import {
  searchScientificIntelligence,
  SOURCE_VERIFICATION_STATUS_LABELS,
} from "@/services/evidence";
import { loadPharmacologyQuarantineOverview } from "@/services/pharmacology";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { SusRenameManager } from "@/components/admin/SusRenameManager";

export const dynamic = "force-dynamic";

export default async function AdminSusPage() {
  const access = await requireAdminPageActor("/admin/sus", EDITORIAL_ROLES);
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const [data, quarantine] = await Promise.all([
    searchScientificIntelligence(access.actor, {
      scope: "national_br",
    }),
    loadPharmacologyQuarantineOverview(access.actor, 20),
  ]);

  const canVerify =
    access.actor.role === "clinical_reviewer" || access.actor.role === "admin";

  return (
    <div className="space-y-8">
      <header className="space-y-1.5 border-b border-[var(--color-border-subtle)] pb-5">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)]">
          Fontes Brasileiras Oficiais, SUS e RENAME
        </h1>
        <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
          Catálogo estruturado de instâncias oficiais (Ministério da Saúde,
          CONITEC, ANVISA, RENAME, DATASUS, BVS/BIREME, Fiocruz, INCA, CFM e
          sociedades médicas brasileiras) e registro verificado da RENAME.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Instâncias e organizações brasileiras cadastradas (
          {data.organizations.length})
        </h2>
        <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                <th className="px-3 py-2 font-semibold">Organização</th>
                <th className="px-3 py-2 font-semibold">Especialidades</th>
                <th className="px-3 py-2 font-semibold">Verificação HTTP</th>
                <th className="px-3 py-2 text-right font-semibold">Portal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {data.organizations.map((org) => (
                <tr key={org.id}>
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {org.acronym ? `${org.acronym} — ${org.name}` : org.name}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-[var(--color-text-secondary)]">
                    {org.specialtyNames.join(", ") || "Transversal"}
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-[var(--color-text-muted)]">
                    {SOURCE_VERIFICATION_STATUS_LABELS[org.verificationStatus]}
                    {org.httpStatusCode ? ` (HTTP ${org.httpStatusCode})` : ""}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {org.officialUrl && (
                      <a
                        href={org.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                      >
                        Abrir <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <SusRenameManager entries={data.renameEntries} canVerify={canVerify} />

      {/* Auditoria administrativa da quarentena farmacologica e historico de ingestao nacional */}
      <section className="space-y-4 border-t border-[var(--color-border-subtle)] pt-6">
        <div className="space-y-1">
          <h2 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            Quarentena Farmacológica ANVISA/CMED ({quarantine.totalQuarantined}{" "}
            registros isolados)
          </h2>
          <p className="max-w-3xl text-xs text-[var(--color-text-secondary)]">
            Registros com divergência documental entre ANVISA Dados Abertos e
            CMED permanecem bloqueados por quarentena explícita + FORCE RLS (não
            aparecem no catálogo público nem alimentam prescrições) até auditoria
            humana.
          </p>
        </div>

        {quarantine.sampleItems.length > 0 && (
          <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                  <th className="px-3 py-2 font-semibold">Reg. ANVISA (9d)</th>
                  <th className="px-3 py-2 font-semibold">Produto / Titular</th>
                  <th className="px-3 py-2 font-semibold">Substância CMED</th>
                  <th className="px-3 py-2 font-semibold">Motivo da Quarentena</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {quarantine.sampleItems.map((q) => (
                  <tr key={q.id} className="align-top">
                    <td className="tabular-clinical px-3 py-2 font-mono">
                      {q.anvisaRegistration9 ?? "—"}
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-medium text-[var(--color-text-primary)]">
                        {q.commercialName}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {q.holderName}
                      </p>
                    </td>
                    <td className="px-3 py-2 text-[var(--color-text-secondary)]">
                      {q.ingredientDisplayName}
                    </td>
                    <td className="px-3 py-2 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                      {q.quarantineReason ?? "Conflito documental detectado na reconciliação."}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {quarantine.recentRuns.length > 0 && (
          <div className="space-y-2">
            <h3 className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              Últimas execuções de ingestão farmacológica ({quarantine.recentRuns.length})
            </h3>
            <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-strong)] bg-[var(--color-surface-card)]">
                    <th className="px-3 py-2 font-semibold">Fonte / Competência</th>
                    <th className="px-3 py-2 font-semibold">Status</th>
                    <th className="px-3 py-2 text-right font-semibold">Lidas / Conf. / Quar.</th>
                    <th className="px-3 py-2 font-semibold">Diff vs. execução anterior</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {quarantine.recentRuns.map((run) => (
                    <tr key={run.id}>
                      <td className="px-3 py-2">
                        <p className="font-medium text-[var(--color-text-primary)]">
                          {run.sourceName}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {run.competenceLabel ?? run.sourceKey}
                        </p>
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">
                        {run.status}
                      </td>
                      <td className="tabular-clinical px-3 py-2 text-right">
                        {run.rowsRead.toLocaleString("pt-BR")} /{" "}
                        {run.confirmedCount.toLocaleString("pt-BR")} /{" "}
                        {run.conflictingCount.toLocaleString("pt-BR")}
                      </td>
                      <td className="tabular-clinical px-3 py-2 text-[11px] text-[var(--color-text-secondary)]">
                        {run.diffSummary
                          ? `+${run.diffSummary.inserted} novos · ${run.diffSummary.updated} alt. · ${run.diffSummary.unchanged} iguais · +${run.diffSummary.newlyQuarantined} quar.`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
