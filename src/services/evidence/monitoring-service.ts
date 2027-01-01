import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import type {
  AuthenticatedActorContext,
  SystemMonitorActorContext,
} from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { diseases, medications, specialties } from "@/db/schema/clinical";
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
  fetchAnvisaOpenDataChanges,
  fetchConitecUpdates,
  fetchMinisterioSaudeRss,
  searchBrazilianMedicalSocieties,
} from "./brazilian-discovery-service";
import {
  MONITORING_IMPACT_PRIORITY_RANK,
  type ComparisonAvailability,
  type MonitoringDocumentType,
  type MonitoringEvidenceTier,
  type MonitoringEventStatus,
  type MonitoringImpactLevel,
  type MonitoringMatchConfidence,
  type MonitoringNationalStage,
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
import {
  getClustersForSpecialty,
  getSpecialtyMonitoringProfile,
} from "./specialty-taxonomy";

export type MonitoringExecutionActor =
  | AuthenticatedActorContext
  | SystemMonitorActorContext;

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
  readonly evidenceTier: MonitoringEvidenceTier;
  readonly matchConfidence: MonitoringMatchConfidence;
  readonly nationalStage: MonitoringNationalStage | null;
  readonly pharmacologyImpact: boolean;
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

export type SpecialtyCoverageStatus =
  | "verified_active"
  | "configured_untested"
  | "partial_coverage"
  | "provider_failure"
  | "needs_editorial_review";

export interface SpecialtyCoverageMatrixRow {
  readonly specialtyId: string;
  readonly slug: string;
  readonly name: string;
  readonly nationalOrgCount: number;
  readonly internationalOrgCount: number;
  readonly activeSourcesCount: number;
  readonly chaptersCount: number;
  readonly chapterNames: readonly string[];
  readonly claimsCount: number;
  readonly clustersCount: number;
  readonly clusterLabels: readonly string[];
  readonly searchQueryConfigured: string | null;
  readonly brazilianJournals: readonly string[];
  readonly eventsCount: number;
  readonly openAlertsCount: number;
  readonly lastSuccessfulRunAt: string | null;
  readonly coverageStatus: SpecialtyCoverageStatus;
  readonly gaps: readonly string[];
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
  // Indicadores de cobertura cientifica (Etapa 7)
  readonly totalSpecialties: number;
  readonly configuredSpecialties: number;
  readonly testedSpecialties: number;
  readonly monitoredOrganizations: number;
  readonly activeSourcesCount: number;
  readonly operationalProvidersCount: number;
  readonly lastSuccessfulRunAt: string | null;
  readonly totalDiscoveredDocuments: number;
  readonly nationalAlertsCount: number;
  readonly pharmacologyAlertsCount: number;
  readonly failedRunsCount: number;
}

export interface ContinuousMonitoringDashboardResult {
  readonly events: readonly EnrichedMonitoringEventItem[];
  readonly summary: ContinuousMonitoringSummary;
  readonly runs: readonly MonitoringRunSummaryItem[];
  readonly specialtyCoverageMatrix: readonly SpecialtyCoverageMatrixRow[];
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
  readonly matchConfidence?: MonitoringMatchConfidence;
  readonly nationalOnly?: boolean;
  readonly pharmacologyOnly?: boolean;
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

function assertCanExecuteMonitoring(
  actor: MonitoringExecutionActor,
  triggerMode: "manual" | "scheduled" | "retraction_audit",
): void {
  if (actor.kind === "system_monitor") {
    if (triggerMode !== "scheduled") {
      throw new AdminServiceError(
        403,
        "FORBIDDEN_SYSTEM_MONITOR_MODE",
        "Ator de sistema 'system_monitor' só pode executar varreduras em modo 'scheduled'.",
      );
    }
    return;
  }
  if (triggerMode === "scheduled") {
    throw new AdminServiceError(
      403,
      "FORBIDDEN_HUMAN_SCHEDULED",
      "Execuções agendadas devem utilizar exclusivamente o ator de sistema dedicado 'system_monitor'.",
    );
  }
  assertEditorial(actor);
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
      // Execucao sequencial na mesma conexao pg.Client (compativel com pg@8 e pg@9)
      const allEventRows = await tx
        .select()
        .from(scientificMonitoringEvents)
        .orderBy(desc(scientificMonitoringEvents.detectedAt))
        .limit(500);
      const runRows = await tx
        .select()
        .from(scientificMonitoringRuns)
        .orderBy(desc(scientificMonitoringRuns.startedAt))
        .limit(100);
      const spRows = await tx
        .select({
          id: specialties.id,
          name: specialties.name,
          slug: specialties.slug,
        })
        .from(specialties)
        .where(eq(specialties.isActive, true))
        .orderBy(asc(specialties.sortOrder), asc(specialties.name));
      const orgRows = await tx
        .select({
          id: sourceOrganizations.id,
          name: sourceOrganizations.name,
          acronym: sourceOrganizations.acronym,
          scope: sourceOrganizations.scope,
        })
        .from(sourceOrganizations)
        .where(eq(sourceOrganizations.isActive, true))
        .orderBy(asc(sourceOrganizations.name));
      const orgSpRows = await tx
        .select({
          organizationId: sourceOrganizationSpecialties.organizationId,
          specialtyId: sourceOrganizationSpecialties.specialtyId,
        })
        .from(sourceOrganizationSpecialties);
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
          isActive: sources.isActive,
        })
        .from(sources);
      const contentSrcRows = await tx
        .select({
          entityId: contentSources.entityId,
          sourceId: contentSources.sourceId,
        })
        .from(contentSources)
        .where(eq(contentSources.entityType, "disease"));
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
          activeSources: sql<number>`count(*) FILTER (WHERE ${sources.isActive} = true)::int`,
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

      // Enriquecimento unificado
      const enrichedAll: EnrichedMonitoringEventItem[] = allEventRows.map((row) => {
        const impactedDiseaseIds = Array.isArray(row.impactedDiseaseIds)
          ? row.impactedDiseaseIds
          : [];
        const storedClaimIds = Array.isArray(row.impactedClaimIds)
          ? row.impactedClaimIds
          : [];
        const effectiveClaimIds =
          storedClaimIds.length > 0
            ? storedClaimIds
            : row.sourceId && !row.runId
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
          evidenceTier:
            (row.evidenceTier as MonitoringEvidenceTier) ?? "other",
          matchConfidence:
            (row.matchConfidence as MonitoringMatchConfidence) ??
            "uncertain_match",
          nationalStage:
            (row.nationalStage as MonitoringNationalStage | null) ?? null,
          pharmacologyImpact: Boolean(row.pharmacologyImpact),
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

      // Matriz REAL de cobertura cientifica das 29 especialidades
      const orgsBySp = new Map<string, { nat: number; intl: number }>();
      for (const link of orgSpRows) {
        const org = orgById.get(link.organizationId);
        if (!org) continue;
        const curr = orgsBySp.get(link.specialtyId) ?? { nat: 0, intl: 0 };
        if (org.scope === "national_br") curr.nat += 1;
        else curr.intl += 1;
        orgsBySp.set(link.specialtyId, curr);
      }

      const activeSourcesBySp = new Map<string, Set<string>>();
      for (const cs of contentSrcRows) {
        const dis = diseaseById.get(cs.entityId);
        const src = srcById.get(cs.sourceId);
        if (!dis || !src?.isActive) continue;
        const set = activeSourcesBySp.get(dis.specialtyId) ?? new Set<string>();
        set.add(cs.sourceId);
        activeSourcesBySp.set(dis.specialtyId, set);
      }

      const successfulRuns = runRows.filter(
        (r) => r.status === "completed" || r.status === "partial_failure",
      );
      const lastGlobalSuccessRunAt =
        successfulRuns[0]?.finishedAt?.toISOString() ??
        successfulRuns[0]?.startedAt?.toISOString() ??
        null;

      const specialtyCoverageMatrix: SpecialtyCoverageMatrixRow[] = spRows.map(
        (sp) => {
          const spOrgs = orgsBySp.get(sp.id) ?? { nat: 0, intl: 0 };
          const spChapters = diseaseRows.filter((d) => d.specialtyId === sp.id);
          const spChapterIds = new Set(spChapters.map((d) => d.id));
          const spClaimsCount = claimRows.filter((c) =>
            spChapterIds.has(c.diseaseId),
          ).length;
          const spClusters = getClustersForSpecialty(sp.slug);
          const spProfile = getSpecialtyMonitoringProfile(sp.slug);
          const spEvents = enrichedAll.filter(
            (e) =>
              e.specialtyId === sp.id ||
              e.impactedDiseaseIds.some((dId) => spChapterIds.has(dId)),
          );
          const spOpenAlerts = spEvents.filter(
            (e) => !CLOSED_STATUSES.has(e.status),
          ).length;

          // Verifica ultima execucao (qualquer status) e ultima execucao bem-sucedida desta especialidade
          const matchesRunScope = (r: (typeof runRows)[number]): boolean => {
            const scope = (r.scopeFilter ?? {}) as {
              specialtyId?: string | null;
              specialtyIds?: readonly string[];
            };
            if (scope.specialtyId === sp.id) return true;
            if (Array.isArray(scope.specialtyIds) && scope.specialtyIds.includes(sp.id)) {
              return true;
            }
            return spEvents.some((e) => e.runId === r.id);
          };

          const latestSpRun = runRows.find(matchesRunScope) ?? null;
          const spRun = successfulRuns.find(matchesRunScope) ?? null;

          const lastRunAt =
            spRun?.finishedAt?.toISOString() ??
            spRun?.startedAt?.toISOString() ??
            null;

          const activeSrcCount = activeSourcesBySp.get(sp.id)?.size ?? 0;
          const gaps: string[] = [];
          if (spOrgs.nat === 0) gaps.push("Sem sociedade nacional cadastrada");
          if (spOrgs.intl === 0) gaps.push("Sem sociedade internacional cadastrada");
          if (spClusters.length === 0) gaps.push("Sem clusters clínicos configurados");
          if (!spProfile) gaps.push("Sem estratégia de busca dedicada");
          if (activeSrcCount === 0) gaps.push("Sem fontes ativas vinculadas aos capítulos");
          if (!lastRunAt) gaps.push("Ainda não executada em varredura dedicada");
          if (latestSpRun?.status === "failed") {
            gaps.push("Última varredura falhou em todos os provedores");
          } else if (latestSpRun?.status === "partial_failure") {
            gaps.push("Última varredura teve falha parcial de provedor");
          }

          const hasHighOrCriticalOpen = spEvents.some(
            (e) =>
              !CLOSED_STATUSES.has(e.status) &&
              (e.impactLevel === "critical" || e.impactLevel === "high"),
          );

          let coverageStatus: SpecialtyCoverageStatus;
          if (latestSpRun && latestSpRun.status === "failed" && !spRun) {
            coverageStatus = "provider_failure";
          } else if (!lastRunAt) {
            coverageStatus =
              spClusters.length > 0 && spProfile
                ? "configured_untested"
                : "partial_coverage";
          } else if (
            spClusters.length === 0 ||
            !spProfile ||
            spOrgs.nat === 0 ||
            spOrgs.intl === 0 ||
            activeSrcCount === 0 ||
            latestSpRun?.status === "partial_failure"
          ) {
            coverageStatus = "partial_coverage";
          } else if (hasHighOrCriticalOpen && spEvents.length > 0 && spChapters.every((d) => !d.publishedVersionId)) {
            coverageStatus = "needs_editorial_review";
          } else {
            coverageStatus = "verified_active";
          }

          return {
            specialtyId: sp.id,
            slug: sp.slug,
            name: sp.name,
            nationalOrgCount: spOrgs.nat,
            internationalOrgCount: spOrgs.intl,
            activeSourcesCount: activeSrcCount,
            chaptersCount: spChapters.length,
            chapterNames: spChapters.map((d) => d.name),
            claimsCount: spClaimsCount,
            clustersCount: spClusters.length,
            clusterLabels: spClusters.map((c) => c.label),
            searchQueryConfigured: spProfile?.primarySearchQuery ?? null,
            brazilianJournals: spProfile?.brazilianJournals ?? [],
            eventsCount: spEvents.length,
            openAlertsCount: spOpenAlerts,
            lastSuccessfulRunAt: lastRunAt,
            coverageStatus,
            gaps,
          };
        },
      );

      // Indicadores reais globais
      const openEvents = enrichedAll.filter((e) => !CLOSED_STATUSES.has(e.status));
      const uniqueImpactedChapters = new Set<string>();
      const uniqueImpactedClaims = new Set<string>();
      for (const e of openEvents) {
        for (const dId of e.impactedDiseaseIds) uniqueImpactedChapters.add(dId);
        for (const cId of e.impactedClaimIds) uniqueImpactedClaims.add(cId);
      }

      const operationalProvidersSet = new Set<string>();
      let totalDiscoveredDocuments = 0;
      for (const r of runRows) {
        totalDiscoveredDocuments += r.discoveredCount;
        const diags = Array.isArray(r.providerDiagnostics)
          ? r.providerDiagnostics
          : [];
        for (const d of diags) {
          if (d.status === "ok") operationalProvidersSet.add(d.provider);
        }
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
        totalSpecialties: specialtyCoverageMatrix.length,
        configuredSpecialties: specialtyCoverageMatrix.filter(
          (s) => s.clustersCount > 0 && Boolean(s.searchQueryConfigured),
        ).length,
        testedSpecialties: specialtyCoverageMatrix.filter(
          (s) => Boolean(s.lastSuccessfulRunAt),
        ).length,
        monitoredOrganizations: orgRows.length,
        activeSourcesCount: Number(srcStats?.activeSources ?? 0),
        operationalProvidersCount: operationalProvidersSet.size,
        lastSuccessfulRunAt: lastGlobalSuccessRunAt,
        totalDiscoveredDocuments,
        nationalAlertsCount: enrichedAll.filter(
          (e) =>
            Boolean(e.nationalStage) ||
            e.documentType === "brazilian_protocol_update" ||
            e.discoveryProvider === "conitec_portal" ||
            e.discoveryProvider === "ms_rss" ||
            e.discoveryProvider === "anvisa_dados_abertos" ||
            e.discoveryProvider === "br_societies_openalex",
        ).length,
        pharmacologyAlertsCount: enrichedAll.filter((e) => e.pharmacologyImpact)
          .length,
        failedRunsCount: runRows.filter(
          (r) => r.status === "failed" || r.status === "partial_failure",
        ).length,
      };

      // Aplicar filtros selecionados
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
          filters.matchConfidence &&
          ev.matchConfidence !== filters.matchConfidence
        ) {
          return false;
        }
        if (filters.nationalOnly) {
          const isNat =
            Boolean(ev.nationalStage) ||
            ev.documentType === "brazilian_protocol_update" ||
            ev.discoveryProvider === "conitec_portal" ||
            ev.discoveryProvider === "ms_rss" ||
            ev.discoveryProvider === "anvisa_dados_abertos" ||
            ev.discoveryProvider === "br_societies_openalex";
          if (!isNat) return false;
        }
        if (filters.pharmacologyOnly && !ev.pharmacologyImpact) {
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
            : r.triggerMode === "scheduled"
              ? "Monitoramento agendado (system_monitor)"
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
        specialtyCoverageMatrix,
        filterOptions: {
          specialties: spRows,
          organizations: orgRows.map((o) => ({
            id: o.id,
            name: o.name,
            acronym: o.acronym,
          })),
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

  if (params.selectedSpecialty) {
    const profile = getSpecialtyMonitoringProfile(params.selectedSpecialty.slug);
    const clusters = getClustersForSpecialty(params.selectedSpecialty.slug);
    const queries: string[] = [];
    if (profile) queries.push(profile.primarySearchQuery);
    if (clusters[0]) queries.push(clusters[0].searchQuery);
    if (queries.length > 0) return queries.slice(0, 2);

    const firstDisease = params.specialtyDiseases[0]?.name;
    return [
      firstDisease
        ? `"${firstDisease}" AND (guideline OR consensus)`
        : `"${params.selectedSpecialty.name}" clinical guideline`,
    ];
  }

  if (params.selectedOrganization) {
    const label =
      params.selectedOrganization.acronym ?? params.selectedOrganization.name;
    return [`"${label}" AND ("clinical practice guideline" OR "consensus" OR "update")`];
  }

  // Varredura padrao balanceada cobrindo diretrizes de alto impacto
  return [
    '("heart failure" OR "acute coronary syndrome") AND ("practice guideline" OR "focused update")',
    '("chronic obstructive pulmonary disease" OR "community-acquired pneumonia") AND (GOLD OR ATS OR IDSA OR guideline)',
    '("type 2 diabetes" OR "chronic kidney disease" OR "acute ischemic stroke") AND (ADA OR KDIGO OR AHA OR guideline)',
  ];
}

async function runSingleProviderQuery(
  provider: DiscoveryProvider,
  query: string,
  limit: number,
  specialtySlug: string | null,
  customQuery: string | null,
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
    case "conitec_portal":
      return fetchConitecUpdates(limit, fetchOptions);
    case "ms_rss":
      return fetchMinisterioSaudeRss(limit, fetchOptions);
    case "anvisa_dados_abertos":
      return fetchAnvisaOpenDataChanges(fetchOptions);
    case "br_societies_openalex":
      return searchBrazilianMedicalSocieties(
        specialtySlug,
        customQuery,
        limit,
        fetchOptions,
      );
  }
}

const SINGLE_SHOT_PROVIDERS = new Set<DiscoveryProvider>([
  "conitec_portal",
  "ms_rss",
  "anvisa_dados_abertos",
  "br_societies_openalex",
]);

/**
 * Executa uma varredura real, controlada e idempotente de monitoramento cientifico
 * (internacional + fontes oficiais brasileiras + auditoria de retratacoes Crossref).
 * Aceita editor/reviewer/admin (manual) ou system_monitor (scheduled).
 */
export async function executeScientificMonitoringRun(
  actor: MonitoringExecutionActor,
  rawInput: unknown,
  options: RuntimeConnectionOptions & {
    readonly fetchImpl?: typeof fetch;
    readonly timeoutMs?: number;
  } = {},
): Promise<ExecuteMonitoringRunResult> {
  const parsed = runMonitoringScanSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Parâmetros de varredura inválidos.",
    );
  }
  const input = parsed.data;
  assertCanExecuteMonitoring(actor, input.triggerMode);

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  // Fase 1: abrir run e carregar snapshot do catalogo em transacao RLS segura
  const phase1 = await withActorTransaction(
    actor,
    async (tx) => {
      const [runRow] = await tx
        .insert(scientificMonitoringRuns)
        .values({
          triggerMode: input.triggerMode,
          triggeredBy: actor.kind === "authenticated" ? actor.actorId : null,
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
      const medRows = await tx
        .select({ dcbName: medications.dcbName })
        .from(medications)
        .limit(500);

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
          specialtySlug: spById.get(d.specialtyId)?.slug ?? "",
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
        activeMedicationNames: medRows
          .map((m) => m.dcbName)
          .filter((name): name is string => Boolean(name)),
      };

      return { runId: runRow.id, catalog };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  // Fase 2 e Fase 3 protegidas por try/catch: uma falha inesperada JAMAIS deixa
  // scientific_monitoring_runs presa em status = 'running'
  const diagnostics: MonitoringProviderDiagnostic[] = [];

  try {
    // Fase 2: consultas externas controladas (fora da transacao SQL)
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
      timeoutMs: options.timeoutMs ?? 9000,
      maxRetries: 1,
      minPublicationYear: input.customQuery ? undefined : 2025,
    };

    const allDiscovered: DiscoveredPublication[] = [];

    if (input.triggerMode !== "retraction_audit") {
      for (const provider of input.providers) {
        const started = Date.now();
        let fetchedForProvider = 0;
        let providerStatus: MonitoringProviderDiagnostic["status"] = "ok";
        let errorMsg: string | null = null;

        const queriesForProvider = SINGLE_SHOT_PROVIDERS.has(provider)
          ? [queries[0] ?? ""]
          : queries;

        for (const query of queriesForProvider) {
          try {
            const items = await runSingleProviderQuery(
              provider,
              query,
              input.maxPerProvider,
              selectedSp?.slug ?? null,
              input.customQuery ?? null,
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

    // Deduplicacao em memoria + analise de impacto de alta precisao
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
                evidenceTier: candidate.evidenceTier,
                matchConfidence: candidate.matchConfidence,
                nationalStage: candidate.nationalStage,
                pharmacologyImpact: candidate.pharmacologyImpact,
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
              evidenceTier: candidate.evidenceTier,
              matchConfidence: candidate.matchConfidence,
              nationalStage: candidate.nationalStage,
              pharmacologyImpact: candidate.pharmacologyImpact,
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
                candidate.publication.officialDocumentId ??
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
              evidenceTier: "official_protocol_regulatory",
              matchConfidence: "direct_match",
              pharmacologyImpact: false,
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
          actorId: actor.kind === "authenticated" ? actor.actorId : null,
          action: "monitoring.run_executed",
          entityType: "scientific_monitoring_run",
          entityId: phase1.runId,
          metadata: {
            triggerMode: input.triggerMode,
            actorRole: actor.role,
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
  } catch (err) {
    // Garantia de estado consistente: marca a run como 'failed' com finished_at
    const failMessage =
      err instanceof Error ? err.message : "Erro inesperado na execução do monitoramento.";
    try {
      await withActorTransaction(
        actor,
        async (tx) => {
          const failDiag: MonitoringProviderDiagnostic = {
            provider: "monitoring_orchestrator",
            status: "error",
            fetched: 0,
            durationMs: 0,
            error: failMessage.slice(0, 300),
          };
          await tx
            .update(scientificMonitoringRuns)
            .set({
              status: "failed",
              providerDiagnostics: [...diagnostics, failDiag],
              finishedAt: new Date(),
            })
            .where(eq(scientificMonitoringRuns.id, phase1.runId));
        },
        {
          env: runtimeEnv,
          localFallbackUrl: options.localFallbackUrl,
          clientFactory: options.clientFactory,
        },
      );
    } catch {
      // Nao mascara o erro original caso a recuperacao tambem falhe por queda de banco
    }
    throw err;
  }
}

/**
 * Triagem editorial auditavel de alertas de monitoramento.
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
