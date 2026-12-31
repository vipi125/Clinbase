import React from "react";
import { ExternalLink } from "lucide-react";
import { EDITORIAL_ROLES, requireAdminPageActor } from "@/services/admin";
import {
  searchScientificIntelligence,
  SOURCE_VERIFICATION_STATUS_LABELS,
} from "@/services/evidence";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { SusRenameManager } from "@/components/admin/SusRenameManager";

export const dynamic = "force-dynamic";

export default async function AdminSusPage() {
  const access = await requireAdminPageActor("/admin/sus", EDITORIAL_ROLES);
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const data = await searchScientificIntelligence(access.actor, {
    scope: "national_br",
  });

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
    </div>
  );
}
