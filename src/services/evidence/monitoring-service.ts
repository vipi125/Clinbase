import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { AuthenticatedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { diseases, specialties } from "@/db/schema/clinical";
import {
  auditLogs,
  contentSources,
  contentVersions,
  sources,
} from "@/db/schema/governance";
import { profiles } from "@/db/schema/profiles";
import {
  brazilianApplicabilityAssessments,
  claimSourceLinks,
  clinicalClaims,
  scientificMonitoringEvents,
  scientificMonitoringRuns,
  sourceOrganizations,
  sourceOrganizationSpecialties,
  type MonitoringDecisionRecord,
  type MonitoringMatchDetails,
  type MonitoringProviderDiagnostic,
} from "@/db/schema/scientific";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  resolveAdminRuntimeEnv,
  REVIEWER_ROLES,
} from "@/services/admin/guard";
import {
  MONITORING_IMPACT_PRIORITY_RANK,
  type ComparisonAvailability,
  type MonitoringDocumentType,
  type MonitoringEventStatus,
  type MonitoringImpactLevel,
  type SourceScope,
  type SourceVerificationStatus,
} from "./constants";
import {
  ExternalDiscoveryError,
  lookupCrossrefByDoi,
  searchClinicalTrials,
  searchCrossref,
  searchEuropePmc,
  searchOpenAlex,
  searchPubMed,
  type DiscoveredPublication,
  type DiscoveryFetchOptions,
  type DiscoveryProvider,
} from "./discovery-service";
import {
  analyzeDiscoveredPublication,
  deduplicateDiscoveredPublications,
  type MonitoringCatalogSnapshot,
} from "./monitoring-intelligence";
import {
  runMonitoringScanSchema,
  transitionMonitoringEventSchema,
} from "./schemas";

export interface EnrichedMonitoringChapterRef {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly specialtyName: string;
  readonly editorialStatus: string;
  readonly hasPublishedSnapshot: boolean;
}

export interface EnrichedMonitoringClaimRef {
  readonly id: string;
  readonly diseaseId: string;
  readonly diseaseName: string;
  readonly statementText: string;
  readonly brazilianAlignmentStatus: string | null;
}

export interface EnrichedMonitoringEventItem {
  readonly id: string;
  readonly runId: string | null;
  readonly sourceId: string | null;
  readonly sourceTitle: string | null;
  readonly previousSourceId: string | null;
  readonly previousSourceTitle: string | null;
  readonly organizationId: string | null;
  readonly organizationName: string | null;
  readonly organizationAcronym: string | null;
  readonly specialtyId: string | null;
  readonly specialtyName: string | null;
  readonly discoveryProvider: string | null;
  readonly documentType: MonitoringDocumentType | null;
  readonly eventType: string;
  readonly impactLevel: MonitoringImpactLevel;
  readonly status: MonitoringEventStatus;
  readonly title: string;
  readonly discoveredTitle: string | null;
  readonly summary: string;
  readonly externalReferenceUrl: string | null;
  readonly externalIdentifier: string | null;
  readonly discoveredDoi: string | null;
  readonly discoveredPmid: string | null;
  readonly discoveredVersion: string | null;
  readonly discoveredPublishedDate: string | null;
  readonly discoveredUpdatedDate: string | null;
  readonly comparisonAvailability: ComparisonAvailability;
  readonly assignedTo: string | null;
  readonly assignedToName: string | null;
  readonly impactedDiseaseIds: readonly string[];
  readonly impactedClaimIds: readonly string[];
  readonly impactedChapters: readonly EnrichedMonitoringChapterRef[];
  readonly impactedClaims: readonly EnrichedMonitoringClaimRef[];
  readonly matchDetails: MonitoringMatchDetails;
  readonly detectedAt: string;
  readonly verifiedAt: string | null;
  readonly resolvedBy: string | null;
  readonly resolvedAt: string | null;
  readonly resolutionNotes: string | null;
  readonly updatedAt: string;
}

export interface MonitoringRunSummaryItem {
  readonly id: string;
  readonly triggerMode: string;
  readonly triggeredBy: string | null;
  readonly triggeredByName: string | null;
  readonly providers: readonly string[];
  readonly scopeFilter: Record<string, unknown>;
  readonly status: string;
  readonly discoveredCount: number;
  readonly deduplicatedCount: number;
  readonly alertsCreatedCount: number;
  readonly alertsUpdatedCount: number;
  readonly providerDiagnostics: readonly MonitoringProviderDiagnostic[];
  readonly startedAt: string;
  readonly finishedAt: string | null;
}

export interface ContinuousMonitoringSummary {
  readonly newAlerts: number;
  readonly awaitingDecision: number;
  readonly criticalAlerts: number;
  readonly highImpactAlerts: number;
  readonly updatedSources: number;
  readonly retractedSources: number;
  readonly failedSources: number;
  readonly impactedChaptersCount: number;
  readonly impactedClaimsCount: number;
  readonly resolvedAlerts: number;
  readonly claimsWithoutLinks: number;
}

export interface ContinuousMonitoringDashboardResult {
  readonly events: readonly EnrichedMonitoringEventItem[];
  readonly summary: ContinuousMonitoringSummary;
  readonly runs: readonly MonitoringRunSummaryItem[];
  readonly filterOptions: {
    readonly specialties: readonly { id: string; name: string; slug: string }[];
    readonly organizations: readonly { id: string; name: string; acronym: string | null }[];
    readonly chapters: readonly { id: string; name: string; specialtyName: string }[];
  };
}

export interface ContinuousMonitoringFilters {
  readonly specialtyId?: string;
  readonly organizationId?: string;
  readonly documentType?: string;
  readonly impactLevel?: MonitoringImpactLevel;
  readonly status?: MonitoringEventStatus;
  readonly diseaseId?: string;
  readonly periodDays?: number;
  readonly search?: string;
  readonly sortBy?: "priority" | "recent";
}

export interface ExecuteMonitoringRunResult {
  readonly runId: string;
  readonly status: "completed" | "partial_failure" | "failed";
  readonly queriesExecuted: readonly string[];
  readonly discoveredCount: number;
  readonly deduplicatedCount: number;
  readonly alertsCreatedCount: number;
  readonly alertsUpdatedCount: number;
  readonly alertIds: readonly string[];
  readonly providerDiagnostics: readonly MonitoringProviderDiagnostic[];
}

function assertEditorial(actor: AuthenticatedActorContext): void {
  if (!EDITORIAL_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN",
      "Permissão editorial insuficiente para acessar o monitoramento científico.",
    );
  }
}

const CLOSED_STATUSES = new Set<MonitoringEventStatus>([
  "resolved",
  "dismissed",
  "no_content_change",
]);

function mapLegacyEventTypeToDocType(
  eventType: string,
): MonitoringDocumentType {
  switch (eventType) {
    case "retraction":
      return "retraction";
    case "erratum":
      return "erratum";
    case "expression_of_concern":
      return "expression_of_concern";
    case "source_superseded":
      return "superseded_document";
    case "guideline_update":
      return "guideline_update";
    case "new_guideline":
      return "new_guideline";
    case "new_pcdt":
    case "conitec_decision":
    case "rename_update":
      return "brazilian_protocol_update";
    case "anvisa_safety_alert":
      return "regulatory_change";
    case "clinical_trial":
      return "clinical_trial";
    case "systematic_review":
      return "systematic_review";
    case "meta_analysis":
      return "meta_analysis";
    default:
      return "other";
  }
}

export async function listContinuousMonitoringDashboard(
  actor: AuthenticatedActorContext,
  filters: ContinuousMonitoringFilters = {},
  options: RuntimeConnectionOptions = {},
): Promise<ContinuousMonitoringDashboardResult> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      // Execucao sequencial na mesma conexao pg.Client (evita DeprecationWarning do pg@9)
      const allEventRows = await tx
        .select()
        .from(scientificMonitoringEvents)
        .orderBy(desc(scientificMonitoringEvents.detectedAt))
        .limit(200);
      const runRows = await tx
        .select()
        .from(scientificMonitoringRuns)
        .orderBy(desc(scientificMonitoringRuns.startedAt))
        .limit(12);
      const spRows = await tx
        .select({
          id: specialties.id,
          name: specialties.name,
          slug: specialties.slug,
        })
        .from(specialties)
        .where(eq(specialties.isActive, true))
        .orderBy(asc(specialties.name));
      const orgRows = await tx
        .select({
          id: sourceOrganizations.id,
          name: sourceOrganizations.name,
          acronym: sourceOrganizations.acronym,
        })
        .from(sourceOrganizations)
        .where(eq(sourceOrganizations.isActive, true))
        .orderBy(asc(sourceOrganizations.name));
      const diseaseRows = await tx
        .select({
          id: diseases.id,
          slug: diseases.slug,
          name: diseases.name,
          specialtyId: diseases.specialtyId,
          editorialStatus: diseases.editorialStatus,
          publishedVersionId: diseases.publishedVersionId,
        })
        .from(diseases)
        .orderBy(asc(diseases.name));
      const sourceRows = await tx
        .select({
          id: sources.id,
          title: sources.title,
          institution: sources.institution,
          organizationId: sources.organizationId,
        })
        .from(sources);
      const claimRows = await tx
        .select({
          id: clinicalClaims.id,
          diseaseId: clinicalClaims.diseaseId,
          statementText: clinicalClaims.statementText,
        })
        .from(clinicalClaims);
      const claimLinksRows = await tx
        .select({
          claimId: claimSourceLinks.claimId,
          sourceId: claimSourceLinks.sourceId,
        })
        .from(claimSourceLinks);
      const brAppRows = await tx
        .select({
          claimId: brazilianApplicabilityAssessments.claimId,
          alignmentStatus: brazilianApplicabilityAssessments.alignmentStatus,
        })
        .from(brazilianApplicabilityAssessments)
        .orderBy(desc(brazilianApplicabilityAssessments.updatedAt));
      const profileRows = await tx
        .select({
          id: profiles.id,
          fullName: profiles.fullName,
        })
        .from(profiles);
      const publishedVersions = await tx
        .select({ entityId: contentVersions.entityId })
        .from(contentVersions)
        .where(eq(contentVersions.entityType, "disease"));
      const srcStatsArr = await tx
        .select({
          failedSources: sql<number>`count(*) FILTER (WHERE ${sources.verificationStatus} = 'verification_failed')::int`,
          retractedSources: sql<number>`count(*) FILTER (WHERE ${sources.verificationStatus} = 'retracted')::int`,
          supersededSources: sql<number>`count(*) FILTER (WHERE ${sources.verificationStatus} IN ('superseded', 'corrected'))::int`,
        })
        .from(sources);
      const unlinkedClaimsArr = await tx
        .select({ total: sql<number>`count(*)::int` })
        .from(clinicalClaims)
        .where(
          sql`NOT EXISTS (SELECT 1 FROM public.claim_source_links l WHERE l.claim_id = ${clinicalClaims.id})`,
        );

      const spById = new Map(spRows.map((s) => [s.id, s]));
      const orgById = new Map(orgRows.map((o) => [o.id, o]));
      const srcById = new Map(sourceRows.map((s) => [s.id, s]));
      const profileNameById = new Map(profileRows.map((p) => [p.id, p.fullName]));
      const publishedDiseaseIds = new Set(publishedVersions.map((v) => v.entityId));

      const diseaseById = new Map(
        diseaseRows.map((d) => [
          d.id,
          {
            ...d,
            specialtyName: spById.get(d.specialtyId)?.name ?? "Especialidade",
            hasPublishedSnapshot:
              Boolean(d.publishedVersionId) || publishedDiseaseIds.has(d.id),
          },
        ]),
      );

      const brStatusByClaim = new Map<string, string>();
      for (const a of brAppRows) {
        if (a.claimId && !brStatusByClaim.has(a.claimId)) {
          brStatusByClaim.set(a.claimId, a.alignmentStatus);
        }
      }

      const claimById = new Map(
        claimRows.map((c) => [
          c.id,
          {
            ...c,
            diseaseName: diseaseById.get(c.diseaseId)?.name ?? "Capítulo",
            brazilianAlignmentStatus: brStatusByClaim.get(c.id) ?? null,
          },
        ]),
      );

      const claimIdsBySource = new Map<string, string[]>();
      for (const lk of claimLinksRows) {
        const list = claimIdsBySource.get(lk.sourceId) ?? [];
        list.push(lk.claimId);
        claimIdsBySource.set(lk.sourceId, list);
      }

      // Enriquecimento unificado (novos eventos + eventos legados da Etapa 5.1/5.2)
      const enrichedAll: EnrichedMonitoringEventItem[] = allEventRows.map((row) => {
        const impactedDiseaseIds = Array.isArray(row.impactedDiseaseIds)
          ? row.impactedDiseaseIds
          : [];
        const storedClaimIds = Array.isArray(row.impactedClaimIds)
          ? row.impactedClaimIds
          : [];

        // Fallback seguro para eventos legados que ainda nao populavam impacted_claim_ids
        const effectiveClaimIds =
          storedClaimIds.length > 0
            ? storedClaimIds
            : row.sourceId
              ? Array.from(new Set(claimIdsBySource.get(row.sourceId) ?? []))
              : [];

        const impactedChapters: EnrichedMonitoringChapterRef[] = impactedDiseaseIds
          .map((id) => diseaseById.get(id))
          .filter((d): d is NonNullable<typeof d> => Boolean(d))
          .map((d) => ({
            id: d.id,
            slug: d.slug,
            name: d.name,
            specialtyName: d.specialtyName,
            editorialStatus: d.editorialStatus,
            hasPublishedSnapshot: d.hasPublishedSnapshot,
          }));

        const impactedClaims: EnrichedMonitoringClaimRef[] = effectiveClaimIds
          .map((id) => claimById.get(id))
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
          .map((c) => ({
            id: c.id,
            diseaseId: c.diseaseId,
            diseaseName: c.diseaseName,
            statementText: c.statementText,
            brazilianAlignmentStatus: c.brazilianAlignmentStatus,
          }));

        const src = row.sourceId ? srcById.get(row.sourceId) ?? null : null;
        const prevSrc = row.previousSourceId
          ? srcById.get(row.previousSourceId) ?? null
          : null;
        const effectiveOrgId =
          row.organizationId ?? src?.organizationId ?? null;
        const org = effectiveOrgId ? orgById.get(effectiveOrgId) ?? null : null;
        const effectiveSpecialtyId =
          row.specialtyId ??
          (impactedDiseaseIds[0]
            ? diseaseById.get(impactedDiseaseIds[0])?.specialtyId ?? null
            : null);
        const sp = effectiveSpecialtyId
          ? spById.get(effectiveSpecialtyId) ?? null
          : null;

        const docType =
          (row.documentType as MonitoringDocumentType | null) ??
          mapLegacyEventTypeToDocType(row.eventType);

        return {
          id: row.id,
          runId: row.runId ?? null,
          sourceId: row.sourceId ?? null,
          sourceTitle: src?.title ?? null,
          previousSourceId: row.previousSourceId ?? null,
          previousSourceTitle: prevSrc?.title ?? null,
          organizationId: effectiveOrgId,
          organizationName: org?.name ?? src?.institution ?? null,
          organizationAcronym: org?.acronym ?? null,
          specialtyId: effectiveSpecialtyId,
          specialtyName: sp?.name ?? null,
          discoveryProvider: row.discoveryProvider ?? null,
          documentType: docType,
          eventType: row.eventType,
          impactLevel: row.impactLevel as MonitoringImpactLevel,
          status: row.status as MonitoringEventStatus,
          title: row.title,
          discoveredTitle: row.discoveredTitle ?? null,
          summary: row.summary,
          externalReferenceUrl: row.externalReferenceUrl ?? null,
          externalIdentifier: row.externalIdentifier ?? null,
          discoveredDoi: row.discoveredDoi ?? null,
          discoveredPmid: row.discoveredPmid ?? null,
          discoveredVersion: row.discoveredVersion ?? null,
          discoveredPublishedDate: row.discoveredPublishedDate ?? null,
          discoveredUpdatedDate: row.discoveredUpdatedDate ?? null,
          comparisonAvailability:
            (row.comparisonAvailability as ComparisonAvailability) ??
            "metadata_only",
          assignedTo: row.assignedTo ?? null,
          assignedToName: row.assignedTo
            ? (profileNameById.get(row.assignedTo) ?? null)
            : null,
          impactedDiseaseIds,
          impactedClaimIds: effectiveClaimIds,
          impactedChapters,
          impactedClaims,
          matchDetails: (row.matchDetails ?? {}) as MonitoringMatchDetails,
          detectedAt: row.detectedAt.toISOString(),
          verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
          resolvedBy: row.resolvedBy ?? null,
          resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
          resolutionNotes: row.resolutionNotes ?? null,
          updatedAt: row.updatedAt.toISOString(),
        };
      });

      // Indicadores reais globais (sempre sobre o conjunto total persistido)
      const openEvents = enrichedAll.filter((e) => !CLOSED_STATUSES.has(e.status));
      const uniqueImpactedChapters = new Set<string>();
      const uniqueImpactedClaims = new Set<string>();
      for (const e of openEvents) {
        for (const dId of e.impactedDiseaseIds) uniqueImpactedChapters.add(dId);
        for (const cId of e.impactedClaimIds) uniqueImpactedClaims.add(cId);
      }

      const srcStats = srcStatsArr[0];
      const summary: ContinuousMonitoringSummary = {
        newAlerts: enrichedAll.filter((e) => e.status === "detected").length,
        awaitingDecision: openEvents.length,
        criticalAlerts: openEvents.filter((e) => e.impactLevel === "critical")
          .length,
        highImpactAlerts: openEvents.filter((e) => e.impactLevel === "high")
          .length,
        updatedSources: Number(srcStats?.supersededSources ?? 0),
        retractedSources: Number(srcStats?.retractedSources ?? 0),
        failedSources: Number(srcStats?.failedSources ?? 0),
        impactedChaptersCount: uniqueImpactedChapters.size,
        impactedClaimsCount: uniqueImpactedClaims.size,
        resolvedAlerts: enrichedAll.filter(
          (e) => e.status === "resolved" || e.status === "no_content_change",
        ).length,
        claimsWithoutLinks: Number(unlinkedClaimsArr[0]?.total ?? 0),
      };

      // Aplicar filtros selecionados pelo editor
      const nowMs = Date.now();
      let filtered = enrichedAll.filter((ev) => {
        if (filters.specialtyId && ev.specialtyId !== filters.specialtyId) {
          return false;
        }
        if (
          filters.organizationId &&
          ev.organizationId !== filters.organizationId
        ) {
          return false;
        }
        if (filters.documentType && ev.documentType !== filters.documentType) {
          return false;
        }
        if (filters.impactLevel && ev.impactLevel !== filters.impactLevel) {
          return false;
        }
        if (filters.status && ev.status !== filters.status) {
          return false;
        }
        if (
          filters.diseaseId &&
          !ev.impactedDiseaseIds.includes(filters.diseaseId)
        ) {
          return false;
        }
        if (filters.periodDays && filters.periodDays > 0) {
          const evMs = new Date(ev.detectedAt).getTime();
          if (nowMs - evMs > filters.periodDays * 86_400_000) {
            return false;
          }
        }
        if (filters.search && filters.search.trim().length > 0) {
          const q = filters.search.trim().toLowerCase();
          const haystack = `${ev.title} ${ev.summary} ${ev.organizationName ?? ""} ${ev.specialtyName ?? ""} ${ev.discoveredDoi ?? ""} ${ev.discoveredPmid ?? ""}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });

      const sortBy = filters.sortBy ?? "priority";
      filtered = [...filtered].sort((a, b) => {
        if (sortBy === "priority") {
          const aClosed = CLOSED_STATUSES.has(a.status) ? 1 : 0;
          const bClosed = CLOSED_STATUSES.has(b.status) ? 1 : 0;
          if (aClosed !== bClosed) return aClosed - bClosed;

          const prioDiff =
            MONITORING_IMPACT_PRIORITY_RANK[b.impactLevel] -
            MONITORING_IMPACT_PRIORITY_RANK[a.impactLevel];
          if (prioDiff !== 0) return prioDiff;
        }
        return (
          new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
        );
      });

      return {
        events: filtered,
        summary,
        runs: runRows.map((r) => ({
          id: r.id,
          triggerMode: r.triggerMode,
          triggeredBy: r.triggeredBy ?? null,
          triggeredByName: r.triggeredBy
            ? (profileNameById.get(r.triggeredBy) ?? null)
            : null,
          providers: Array.isArray(r.providers) ? r.providers : [],
          scopeFilter: (r.scopeFilter ?? {}) as Record<string, unknown>,
          status: r.status,
          discoveredCount: r.discoveredCount,
          deduplicatedCount: r.deduplicatedCount,
          alertsCreatedCount: r.alertsCreatedCount,
          alertsUpdatedCount: r.alertsUpdatedCount,
          providerDiagnostics: Array.isArray(r.providerDiagnostics)
            ? r.providerDiagnostics
            : [],
          startedAt: r.startedAt.toISOString(),
          finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
        })),
        filterOptions: {
          specialties: spRows,
          organizations: orgRows,
          chapters: diseaseRows.map((d) => ({
            id: d.id,
            name: d.name,
            specialtyName: spById.get(d.specialtyId)?.name ?? "Especialidade",
          })),
        },
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

function buildSearchQueriesForScope(params: {
  readonly customQuery: string | null;
  readonly selectedOrganization: {
    readonly name: string;
    readonly acronym: string | null;
  } | null;
  readonly selectedSpecialty: {
    readonly name: string;
    readonly slug: string;
  } | null;
  readonly specialtyDiseases: readonly { readonly name: string }[];
}): readonly string[] {
  if (params.customQuery) {
    return [params.customQuery];
  }

  if (params.selectedOrganization) {
    const label =
      params.selectedOrganization.acronym ?? params.selectedOrganization.name;
    return [`${label} clinical practice guideline update`];
  }

  if (params.selectedSpecialty) {
    const firstDisease = params.specialtyDiseases[0]?.name;
    if (firstDisease) {
      return [`${firstDisease} guideline update`];
    }
    return [`${params.selectedSpecialty.name} clinical guideline`];
  }

  // Varredura padrao controlada (maximo 3 consultas de alta relevancia clinica sobre capitulos nucleares)
  return [
    "heart failure reduced ejection fraction guideline ESC AHA ACC",
    "chronic obstructive pulmonary disease GOLD guideline update",
    "community-acquired pneumonia guideline ATS IDSA",
  ];
}

async function runSingleProviderQuery(
  provider: DiscoveryProvider,
  query: string,
  limit: number,
  fetchOptions: DiscoveryFetchOptions,
): Promise<readonly DiscoveredPublication[]> {
  switch (provider) {
    case "europepmc":
      return searchEuropePmc(query, limit, fetchOptions);
    case "pubmed":
      return searchPubMed(query, limit, fetchOptions);
    case "crossref":
      return searchCrossref(query, limit, fetchOptions);
    case "openalex":
      return searchOpenAlex(query, limit, fetchOptions);
    case "clinicaltrials":
      return searchClinicalTrials(query, limit, fetchOptions);
  }
}

/**
 * Executa uma varredura real, controlada e idempotente de monitoramento cientifico:
 * 1. Abre registro auditavel em scientific_monitoring_runs.
 * 2. Consulta os provedores selecionados com timeout, retry limitado e protecao SSRF.
 * 3. Executa auditoria de retratacao/substituicao de fontes cadastradas (opcional).
 * 4. Deduplica, relaciona ao catalogo (organizacoes, fontes, capitulos, claims, Brasil/SUS).
 * 5. Persiste alertas de forma idempotente sem alterar snapshots nem conteudo publicado.
 */
export async function executeScientificMonitoringRun(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions & {
    readonly fetchImpl?: typeof fetch;
    readonly timeoutMs?: number;
  } = {},
): Promise<ExecuteMonitoringRunResult> {
  assertEditorial(actor);
  const parsed = runMonitoringScanSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Parâmetros de varredura inválidos.",
    );
  }
  const input = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  // Fase 1: abrir run e carregar snapshot do catalogo em transacao RLS segura
  const phase1 = await withActorTransaction(
    actor,
    async (tx) => {
      const [runRow] = await tx
        .insert(scientificMonitoringRuns)
        .values({
          triggerMode: input.triggerMode,
          triggeredBy: actor.actorId,
          providers: [...input.providers],
          scopeFilter: {
            specialtyId: input.specialtyId,
            organizationId: input.organizationId,
            customQuery: input.customQuery,
            maxPerProvider: input.maxPerProvider,
            includeRetractionAudit: input.includeRetractionAudit,
          },
          status: "running",
        })
        .returning({ id: scientificMonitoringRuns.id });

      if (!runRow) {
        throw new AdminServiceError(
          500,
          "MONITORING_RUN_CREATE_FAILED",
          "Não foi possível iniciar a execução de monitoramento.",
        );
      }

      const spRows = await tx
        .select({
          id: specialties.id,
          slug: specialties.slug,
          name: specialties.name,
        })
        .from(specialties)
        .where(eq(specialties.isActive, true));
      const orgRows = await tx
        .select({
          id: sourceOrganizations.id,
          slug: sourceOrganizations.slug,
          acronym: sourceOrganizations.acronym,
          name: sourceOrganizations.name,
          kind: sourceOrganizations.kind,
          scope: sourceOrganizations.scope,
          officialUrl: sourceOrganizations.officialUrl,
        })
        .from(sourceOrganizations)
        .where(eq(sourceOrganizations.isActive, true));
      const orgSpRows = await tx
        .select({
          organizationId: sourceOrganizationSpecialties.organizationId,
          specialtyId: sourceOrganizationSpecialties.specialtyId,
        })
        .from(sourceOrganizationSpecialties);
      const sourceRows = await tx.select().from(sources);
      const contentSrcRows = await tx
        .select({
          entityId: contentSources.entityId,
          sourceId: contentSources.sourceId,
        })
        .from(contentSources)
        .where(eq(contentSources.entityType, "disease"));
      const diseaseRows = await tx
        .select({
          id: diseases.id,
          slug: diseases.slug,
          name: diseases.name,
          specialtyId: diseases.specialtyId,
          editorialStatus: diseases.editorialStatus,
          publishedVersionId: diseases.publishedVersionId,
        })
        .from(diseases);
      const claimRows = await tx
        .select({
          id: clinicalClaims.id,
          diseaseId: clinicalClaims.diseaseId,
          statementText: clinicalClaims.statementText,
          recommendationSummary: clinicalClaims.recommendationSummary,
        })
        .from(clinicalClaims);
      const claimLinkRows = await tx
        .select({
          claimId: claimSourceLinks.claimId,
          sourceId: claimSourceLinks.sourceId,
        })
        .from(claimSourceLinks);
      const brAppRows = await tx
        .select()
        .from(brazilianApplicabilityAssessments);
      const versionRows = await tx
        .select({ entityId: contentVersions.entityId })
        .from(contentVersions)
        .where(eq(contentVersions.entityType, "disease"));

      const spById = new Map(spRows.map((s) => [s.id, s]));
      const publishedSet = new Set(versionRows.map((v) => v.entityId));

      const orgSpecialtiesMap = new Map<string, string[]>();
      for (const row of orgSpRows) {
        const list = orgSpecialtiesMap.get(row.organizationId) ?? [];
        list.push(row.specialtyId);
        orgSpecialtiesMap.set(row.organizationId, list);
      }

      const sourceDiseaseMap = new Map<string, Set<string>>();
      for (const cs of contentSrcRows) {
        const set = sourceDiseaseMap.get(cs.sourceId) ?? new Set<string>();
        set.add(cs.entityId);
        sourceDiseaseMap.set(cs.sourceId, set);
      }

      const sourceClaimMap = new Map<string, Set<string>>();
      const claimSourceMap = new Map<string, string[]>();
      for (const cl of claimLinkRows) {
        const sSet = sourceClaimMap.get(cl.sourceId) ?? new Set<string>();
        sSet.add(cl.claimId);
        sourceClaimMap.set(cl.sourceId, sSet);

        const cList = claimSourceMap.get(cl.claimId) ?? [];
        cList.push(cl.sourceId);
        claimSourceMap.set(cl.claimId, cList);
      }

      const diseaseById = new Map(diseaseRows.map((d) => [d.id, d]));

      // Adiciona tambem diseaseId das claims ligadas a fonte
      for (const claim of claimRows) {
        for (const sId of claimSourceMap.get(claim.id) ?? []) {
          const dSet = sourceDiseaseMap.get(sId) ?? new Set<string>();
          dSet.add(claim.diseaseId);
          sourceDiseaseMap.set(sId, dSet);
        }
      }

      const catalog: MonitoringCatalogSnapshot = {
        specialties: spRows,
        organizations: orgRows.map((o) => ({
          ...o,
          scope: o.scope as SourceScope,
          specialtyIds: orgSpecialtiesMap.get(o.id) ?? [],
        })),
        sources: sourceRows.map((s) => ({
          id: s.id,
          organizationId: s.organizationId ?? null,
          title: s.title,
          institution: s.institution,
          scope: s.scope as SourceScope,
          sourceType: s.sourceType,
          evidenceCategory: s.evidenceCategory ?? null,
          publicationYear: s.publicationYear,
          publishedDate: s.publishedDate ?? null,
          lastUpdatedDate: s.lastUpdatedDate ?? null,
          versionLabel: s.versionLabel ?? null,
          doi: s.doi ?? null,
          pmid: s.pmid ?? null,
          nctId: s.nctId ?? null,
          url: s.url ?? null,
          verificationStatus: s.verificationStatus as SourceVerificationStatus,
          supersededBySourceId: s.supersededBySourceId ?? null,
          isActive: s.isActive,
          linkedDiseaseIds: Array.from(sourceDiseaseMap.get(s.id) ?? []),
          linkedClaimIds: Array.from(sourceClaimMap.get(s.id) ?? []),
        })),
        diseases: diseaseRows.map((d) => ({
          id: d.id,
          slug: d.slug,
          name: d.name,
          specialtyId: d.specialtyId,
          specialtyName: spById.get(d.specialtyId)?.name ?? "Especialidade",
          editorialStatus: d.editorialStatus,
          hasPublishedSnapshot:
            Boolean(d.publishedVersionId) || publishedSet.has(d.id),
        })),
        claims: claimRows.map((c) => {
          const d = diseaseById.get(c.diseaseId);
          return {
            id: c.id,
            diseaseId: c.diseaseId,
            diseaseName: d?.name ?? "Capítulo",
            specialtyId: d?.specialtyId ?? "",
            statementText: c.statementText,
            recommendationSummary: c.recommendationSummary ?? null,
            linkedSourceIds: claimSourceMap.get(c.id) ?? [],
          };
        }),
        brazilianAssessments: brAppRows.map((a) => ({
          id: a.id,
          diseaseId: a.diseaseId ?? null,
          claimId: a.claimId ?? null,
          alignmentStatus: a.alignmentStatus,
          internationalEvidenceNote: a.internationalEvidenceNote ?? null,
          internationalRecommendationNote:
            a.internationalRecommendationNote ?? null,
          brazilianSocietyNote: a.brazilianSocietyNote ?? null,
          msProtocolNote: a.msProtocolNote ?? null,
          anvisaRegulatoryStatus: a.anvisaRegulatoryStatus ?? null,
          susIncorporationStatus: a.susIncorporationStatus ?? null,
          susAvailabilityNote: a.susAvailabilityNote ?? null,
          divergenceSummary: a.divergenceSummary ?? null,
          nationalSourceId: a.nationalSourceId ?? null,
        })),
      };

      return { runId: runRow.id, catalog };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  // Fase 2: consultas externas controladas (fora da transacao SQL para nao prender conexao!)
  const selectedOrg = input.organizationId
    ? phase1.catalog.organizations.find((o) => o.id === input.organizationId) ??
      null
    : null;
  const selectedSp = input.specialtyId
    ? phase1.catalog.specialties.find((s) => s.id === input.specialtyId) ?? null
    : null;
  const spDiseases = selectedSp
    ? phase1.catalog.diseases.filter((d) => d.specialtyId === selectedSp.id)
    : [];

  const queries = buildSearchQueriesForScope({
    customQuery: input.customQuery ?? null,
    selectedOrganization: selectedOrg,
    selectedSpecialty: selectedSp,
    specialtyDiseases: spDiseases,
  });

  const fetchOptions: DiscoveryFetchOptions = {
    fetchImpl: options.fetchImpl,
    timeoutMs: options.timeoutMs ?? 8000,
    maxRetries: 1,
    minPublicationYear: input.customQuery ? undefined : 2025,
  };

  const allDiscovered: DiscoveredPublication[] = [];
  const diagnostics: MonitoringProviderDiagnostic[] = [];

  if (input.triggerMode !== "retraction_audit") {
    for (const provider of input.providers) {
      const started = Date.now();
      let fetchedForProvider = 0;
      let providerStatus: MonitoringProviderDiagnostic["status"] = "ok";
      let errorMsg: string | null = null;

      for (const query of queries) {
        try {
          const items = await runSingleProviderQuery(
            provider,
            query,
            input.maxPerProvider,
            fetchOptions,
          );
          allDiscovered.push(...items);
          fetchedForProvider += items.length;
        } catch (err) {
          if (err instanceof ExternalDiscoveryError) {
            if (err.code === "RATE_LIMITED") providerStatus = "rate_limited";
            else if (err.code === "TIMEOUT") providerStatus = "timeout";
            else providerStatus = "error";
            errorMsg = err.message;
          } else {
            providerStatus = "error";
            errorMsg =
              err instanceof Error ? err.message : "Erro na consulta externa.";
          }
          break;
        }
      }

      diagnostics.push({
        provider,
        status: providerStatus,
        fetched: fetchedForProvider,
        durationMs: Date.now() - started,
        error: errorMsg,
      });
    }
  }

  // Auditoria de retratacao/errata em fontes cadastradas com DOI (limite controlado de 5 DOIs)
  if (input.includeRetractionAudit) {
    const started = Date.now();
    const sourcesWithDoi = phase1.catalog.sources
      .filter(
        (s) =>
          Boolean(s.doi) &&
          s.isActive &&
          s.verificationStatus !== "superseded" &&
          (!input.organizationId || s.organizationId === input.organizationId),
      )
      .slice(0, 5);

    let checked = 0;
    let auditError: string | null = null;
    let auditStatus: MonitoringProviderDiagnostic["status"] = "ok";

    for (const src of sourcesWithDoi) {
      try {
        const result = await lookupCrossrefByDoi(src.doi!, fetchOptions);
        checked += 1;
        if (
          result &&
          (result.isRetractedFlag ||
            result.isCorrectionFlag ||
            result.isExpressionOfConcernFlag)
        ) {
          allDiscovered.push(result);
        }
      } catch (err) {
        auditStatus =
          err instanceof ExternalDiscoveryError && err.code === "TIMEOUT"
            ? "timeout"
            : err instanceof ExternalDiscoveryError &&
                err.code === "RATE_LIMITED"
              ? "rate_limited"
              : "error";
        auditError =
          err instanceof Error ? err.message : "Falha na auditoria Crossref DOI.";
        break;
      }
    }

    diagnostics.push({
      provider: "crossref_retraction_audit",
      status: auditStatus,
      fetched: checked,
      durationMs: Date.now() - started,
      error: auditError,
    });
  }

  // Deduplicacao em memoria + analise de impacto explicavel
  const { unique, duplicateCount: inBatchDuplicates } =
    deduplicateDiscoveredPublications(allDiscovered);

  let deduplicatedCount = inBatchDuplicates;
  const candidates = unique.map((pub) =>
    analyzeDiscoveredPublication(pub, phase1.catalog, {
      restrictToSpecialtyId: input.specialtyId ?? null,
    }),
  );

  // Fase 3: persistencia idempotente de alertas + fechamento da run + audit_logs
  const hasAnySuccess = diagnostics.some((d) => d.status === "ok");
  const hasAnyFailure = diagnostics.some((d) => d.status !== "ok");
  const runStatus: ExecuteMonitoringRunResult["status"] =
    hasAnyFailure && !hasAnySuccess
      ? "failed"
      : hasAnyFailure
        ? "partial_failure"
        : "completed";

  const persisted = await withActorTransaction(
    actor,
    async (tx) => {
      let alertsCreatedCount = 0;
      let alertsUpdatedCount = 0;
      const alertIds: string[] = [];

      const relevantCandidates = candidates.filter((c) => {
        if (!c.shouldCreateAlert) {
          deduplicatedCount += 1;
          return false;
        }
        return true;
      });

      const dedupKeys = relevantCandidates.map((c) => c.dedupKey);
      const existingRows =
        dedupKeys.length > 0
          ? await tx
              .select({
                id: scientificMonitoringEvents.id,
                dedupKey: scientificMonitoringEvents.dedupKey,
                status: scientificMonitoringEvents.status,
                matchDetails: scientificMonitoringEvents.matchDetails,
              })
              .from(scientificMonitoringEvents)
              .where(inArray(scientificMonitoringEvents.dedupKey, dedupKeys))
          : [];

      const existingByDedup = new Map(
        existingRows
          .filter((r): r is typeof r & { dedupKey: string } => Boolean(r.dedupKey))
          .map((r) => [r.dedupKey, r]),
      );

      const now = new Date();

      for (const candidate of relevantCandidates) {
        const existing = existingByDedup.get(candidate.dedupKey);

        if (existing) {
          const exStatus = existing.status as MonitoringEventStatus;
          if (exStatus === "resolved" || exStatus === "dismissed") {
            deduplicatedCount += 1;
            continue;
          }

          // Preserva integralmente o historico de decisoes humanas ja registrado
          const prevDetails = (existing.matchDetails ?? {}) as MonitoringMatchDetails;
          const mergedDetails: MonitoringMatchDetails = {
            ...candidate.matchDetails,
            decisionHistory: prevDetails.decisionHistory ?? [],
          };

          await tx
            .update(scientificMonitoringEvents)
            .set({
              runId: phase1.runId,
              organizationId: candidate.organizationId,
              specialtyId: candidate.specialtyId,
              previousSourceId: candidate.previousSourceId,
              documentType: candidate.documentType,
              comparisonAvailability: candidate.comparisonAvailability,
              impactedDiseaseIds: [...candidate.impactedDiseaseIds],
              impactedClaimIds: [...candidate.impactedClaimIds],
              matchDetails: mergedDetails,
              updatedAt: now,
            })
            .where(eq(scientificMonitoringEvents.id, existing.id));

          alertsUpdatedCount += 1;
          alertIds.push(existing.id);
          continue;
        }

        const initialStatus: MonitoringEventStatus =
          candidate.impactLevel === "critical" ||
          candidate.impactLevel === "high" ||
          candidate.impactedDiseaseIds.length > 0
            ? "alert_opened"
            : "detected";

        const [created] = await tx
          .insert(scientificMonitoringEvents)
          .values({
            runId: phase1.runId,
            sourceId: candidate.previousSourceId,
            previousSourceId: candidate.previousSourceId,
            organizationId: candidate.organizationId,
            specialtyId: candidate.specialtyId,
            discoveryProvider: candidate.publication.provider,
            documentType: candidate.documentType,
            eventType: candidate.eventType,
            impactLevel: candidate.impactLevel,
            status: initialStatus,
            title: candidate.alertTitle,
            discoveredTitle: candidate.publication.title,
            summary: candidate.alertSummary,
            externalReferenceUrl: candidate.publication.url,
            externalIdentifier:
              candidate.publication.doi ??
              candidate.publication.pmid ??
              candidate.publication.nctId ??
              null,
            discoveredDoi: candidate.publication.doi,
            discoveredPmid: candidate.publication.pmid,
            discoveredVersion: candidate.publication.versionLabel ?? null,
            discoveredPublishedDate: candidate.publication.publishedDate,
            discoveredUpdatedDate: candidate.publication.updatedDate ?? null,
            dedupKey: candidate.dedupKey,
            impactedDiseaseIds: [...candidate.impactedDiseaseIds],
            impactedClaimIds: [...candidate.impactedClaimIds],
            comparisonAvailability: candidate.comparisonAvailability,
            matchDetails: candidate.matchDetails,
            detectedAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing({ target: scientificMonitoringEvents.dedupKey })
          .returning({ id: scientificMonitoringEvents.id });

        if (created) {
          alertsCreatedCount += 1;
          alertIds.push(created.id);
        } else {
          deduplicatedCount += 1;
        }
      }

      // Garante tambem alertas para fontes cadastradas ja marcadas como retratadas com vinculos ativos
      const retractedWithLinks = phase1.catalog.sources.filter(
        (s) =>
          s.verificationStatus === "retracted" &&
          (s.linkedDiseaseIds.length > 0 || s.linkedClaimIds.length > 0),
      );
      for (const rSrc of retractedWithLinks) {
        const retKey = `retracted_source_guard:${rSrc.id}`;
        const [ins] = await tx
          .insert(scientificMonitoringEvents)
          .values({
            runId: phase1.runId,
            sourceId: rSrc.id,
            previousSourceId: rSrc.id,
            organizationId: rSrc.organizationId,
            discoveryProvider: "internal_retraction_guard",
            documentType: "retraction",
            eventType: "retraction",
            impactLevel: "critical",
            status: "alert_opened",
            title: `Fonte retratada com vínculos ativos: ${rSrc.title}`.slice(
              0,
              290,
            ),
            discoveredTitle: rSrc.title,
            summary: `Fonte cadastrada marcada como retratada possui ${rSrc.linkedDiseaseIds.length} capítulo(s) e ${rSrc.linkedClaimIds.length} claim(s) vinculados. Revisão clínica imediata obrigatória; conteúdo publicado preservado até decisão humana.`,
            externalReferenceUrl: rSrc.url,
            externalIdentifier: rSrc.doi ?? rSrc.pmid ?? null,
            discoveredDoi: rSrc.doi,
            discoveredPmid: rSrc.pmid,
            dedupKey: retKey,
            impactedDiseaseIds: [...rSrc.linkedDiseaseIds],
            impactedClaimIds: [...rSrc.linkedClaimIds],
            comparisonAvailability: "metadata_only",
            detectedAt: now,
            updatedAt: now,
          })
          .onConflictDoNothing({ target: scientificMonitoringEvents.dedupKey })
          .returning({ id: scientificMonitoringEvents.id });

        if (ins) {
          alertsCreatedCount += 1;
          alertIds.push(ins.id);
        }
      }

      await tx
        .update(scientificMonitoringRuns)
        .set({
          status: runStatus,
          discoveredCount: allDiscovered.length,
          deduplicatedCount,
          alertsCreatedCount,
          alertsUpdatedCount,
          providerDiagnostics: diagnostics,
          finishedAt: now,
        })
        .where(eq(scientificMonitoringRuns.id, phase1.runId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "monitoring.run_executed",
        entityType: "scientific_monitoring_run",
        entityId: phase1.runId,
        metadata: {
          triggerMode: input.triggerMode,
          providers: input.providers,
          status: runStatus,
          discoveredCount: allDiscovered.length,
          deduplicatedCount,
          alertsCreatedCount,
          alertsUpdatedCount,
        },
      });

      return { alertsCreatedCount, alertsUpdatedCount, alertIds };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  return {
    runId: phase1.runId,
    status: runStatus,
    queriesExecuted: queries,
    discoveredCount: allDiscovered.length,
    deduplicatedCount,
    alertsCreatedCount: persisted.alertsCreatedCount,
    alertsUpdatedCount: persisted.alertsUpdatedCount,
    alertIds: persisted.alertIds,
    providerDiagnostics: diagnostics,
  };
}

/**
 * Triagem editorial auditavel de alertas de monitoramento:
 * - Editor pode triar (verified, impact_assessed, under_review, action_required, no_content_change),
 *   assumir responsabilidade e revisar classificacao de impacto.
 * - Revisor clinico / Admin tambem podem encerrar (resolved, dismissed).
 * - Descartar NUNCA exclui o registro nem apaga decisionHistory / audit_logs.
 */
export async function triageMonitoringEvent(
  actor: AuthenticatedActorContext,
  eventId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly id: string;
  readonly status: MonitoringEventStatus;
  readonly impactLevel: MonitoringImpactLevel;
  readonly decisionHistoryCount: number;
}> {
  assertEditorial(actor);
  const parsed = transitionMonitoringEventSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados de triagem inválidos.",
    );
  }

  const { status, impactLevel, assignToSelf, resolutionNotes } = parsed.data;
  const isClosingAction = status === "resolved" || status === "dismissed";

  if (isClosingAction && !REVIEWER_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN_REVIEWER_ONLY",
      "Apenas revisores clínicos ou administradores podem resolver ou descartar alertas definitivamente.",
    );
  }

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [current] = await tx
        .select()
        .from(scientificMonitoringEvents)
        .where(eq(scientificMonitoringEvents.id, eventId))
        .limit(1);

      if (!current) {
        throw new AdminServiceError(
          404,
          "MONITORING_EVENT_NOT_FOUND",
          "Alerta de monitoramento não encontrado.",
        );
      }

      const now = new Date();
      const prevDetails = (current.matchDetails ?? {}) as MonitoringMatchDetails;
      const prevHistory = Array.isArray(prevDetails.decisionHistory)
        ? prevDetails.decisionHistory
        : [];

      const nextImpact = (impactLevel ??
        current.impactLevel) as MonitoringImpactLevel;

      const decisionEntry: MonitoringDecisionRecord = {
        at: now.toISOString(),
        actorId: actor.actorId,
        actorRole: actor.role,
        action:
          status === "action_required"
            ? "request_clinical_review"
            : status === "no_content_change"
              ? "mark_no_content_change"
              : status === "under_review"
                ? "start_triage_review"
                : status === "dismissed"
                  ? "dismiss_preserve_history"
                  : status === "resolved"
                    ? "resolve_after_formal_review"
                    : "status_transition",
        previousStatus: current.status,
        nextStatus: status,
        previousImpactLevel:
          nextImpact !== current.impactLevel ? current.impactLevel : null,
        nextImpactLevel: nextImpact !== current.impactLevel ? nextImpact : null,
        note: resolutionNotes ?? null,
      };

      const nextHistory = [...prevHistory, decisionEntry];
      const nextDetails: MonitoringMatchDetails = {
        ...prevDetails,
        decisionHistory: nextHistory,
      };

      const updatePayload: Partial<typeof scientificMonitoringEvents.$inferInsert> =
        {
          status,
          impactLevel: nextImpact,
          matchDetails: nextDetails,
          updatedAt: now,
        };

      if (resolutionNotes !== undefined) {
        updatePayload.resolutionNotes = resolutionNotes;
      }
      if (assignToSelf || status === "under_review" || status === "action_required") {
        updatePayload.assignedTo = actor.actorId;
      }
      if (status === "verified" && !current.verifiedAt) {
        updatePayload.verifiedAt = now;
      }
      if (isClosingAction) {
        updatePayload.resolvedBy = actor.actorId;
        updatePayload.resolvedAt = now;
      }

      const [updated] = await tx
        .update(scientificMonitoringEvents)
        .set(updatePayload)
        .where(eq(scientificMonitoringEvents.id, eventId))
        .returning({ id: scientificMonitoringEvents.id });

      if (!updated) {
        throw new AdminServiceError(
          403,
          "MONITORING_UPDATE_FORBIDDEN",
          "Operação bloqueada por política RLS para este estado/papel.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "monitoring.event_triaged",
        entityType: "scientific_monitoring_event",
        entityId: eventId,
        metadata: {
          previousStatus: current.status,
          nextStatus: status,
          previousImpactLevel: current.impactLevel,
          nextImpactLevel: nextImpact,
          assignedTo: updatePayload.assignedTo ?? current.assignedTo ?? null,
          resolutionNotes: resolutionNotes ?? null,
        },
      });

      return {
        id: eventId,
        status,
        impactLevel: nextImpact,
        decisionHistoryCount: nextHistory.length,
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}
