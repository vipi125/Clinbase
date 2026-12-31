import React from "react";
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import {
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
  getServerActorContext,
  isDatabaseConnectivityError,
} from "@/auth";
import { ANONYMOUS_ACTOR, type VerifiedActorContext } from "@/db/actor";
import { LibraryUnavailableState } from "@/components/library/LibraryUnavailableState";
import { EvidenceDirectoryClient } from "@/components/evidence/EvidenceDirectoryClient";
import {
  EVIDENCE_CATEGORIES,
  SOURCE_ORGANIZATION_KINDS,
  SOURCE_SCOPES,
  type EvidenceCategory,
  type SourceOrganizationKind,
  type SourceScope,
} from "@/services/evidence/constants";
import { searchScientificIntelligence } from "@/services/evidence/evidence-service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fontes, Evidências e SUS · CLINBASE",
  description:
    "Catálogo verificado de sociedades médicas, periódicos científicos, bases de evidência, RENAME/SUS e algoritmos clínicos da CLINBASE.",
};

async function resolveSafeActor(): Promise<VerifiedActorContext> {
  try {
    return await getServerActorContext();
  } catch (error) {
    if (
      error instanceof AuthDatabaseUnavailableError ||
      error instanceof AuthConfigurationError ||
      isDatabaseConnectivityError(error)
    ) {
      return ANONYMOUS_ACTOR;
    }
    throw error;
  }
}

export default async function EvidenciasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const pick = (key: string) => {
    const val = sp[key];
    return typeof val === "string" ? val.trim() : "";
  };

  const query = pick("q");
  const specialtySlug = pick("especialidade");
  const rawScope = pick("escopo");
  const rawOrgKind = pick("tipo");
  const rawEvidenceCategory = pick("evidencia");
  const susComponent = pick("sus");

  const scope = (SOURCE_SCOPES as readonly string[]).includes(rawScope)
    ? (rawScope as SourceScope)
    : undefined;
  const orgKind = (SOURCE_ORGANIZATION_KINDS as readonly string[]).includes(
    rawOrgKind,
  )
    ? (rawOrgKind as SourceOrganizationKind)
    : undefined;
  const evidenceCategory = (EVIDENCE_CATEGORIES as readonly string[]).includes(
    rawEvidenceCategory,
  )
    ? (rawEvidenceCategory as EvidenceCategory)
    : undefined;

  let data;
  try {
    const actor = await resolveSafeActor();
    data = await searchScientificIntelligence(actor, {
      query: query || undefined,
      specialtySlug: specialtySlug || undefined,
      scope,
      orgKind,
      evidenceCategory,
      susComponent: susComponent || undefined,
    });
  } catch (error) {
    if (
      isDatabaseConnectivityError(error) ||
      (error instanceof Error && /HYPERDRIVE|database/i.test(error.message))
    ) {
      return (
        <LibraryUnavailableState
          heading="Fontes, Evidências e SUS"
          backHref="/"
          backLabel="Voltar para o início"
        />
      );
    }
    throw error;
  }

  return (
    <div className="space-y-8 pb-10">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Inteligência científica · Rastreabilidade · SUS
        </p>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
          Fontes, Evidências e Integração SUS
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
          Consulte sociedades médicas nacionais e internacionais, periódicos
          científicos, bases de indexação, referências com citação ABNT e
          Vancouver, registros verificados da RENAME e fluxogramas clínicos por
          especialidade.
        </p>

        <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <p>
            A CLINBASE distingue descoberta bibliográfica, verificação
            documental real (status HTTP/DOI e data) e revisão clínica
            qualificada. Nenhuma atualização científica altera recomendações
            publicadas sem aprovação humana formal.
          </p>
        </div>
      </header>

      <EvidenceDirectoryClient
        specialties={data.specialties}
        organizations={data.organizations}
        sources={data.sources}
        renameEntries={data.renameEntries}
        algorithms={data.algorithms}
        stats={data.stats}
        initialFilters={{
          query,
          specialtySlug,
          scope: scope ?? "",
          orgKind: orgKind ?? "",
          evidenceCategory: evidenceCategory ?? "",
          susComponent,
        }}
      />
    </div>
  );
}
