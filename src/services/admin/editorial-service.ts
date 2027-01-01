import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { AuthenticatedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import {
  diseases,
  diseaseSections,
  medications,
  specialties,
  therapeuticLineMedications,
  therapeuticLines,
} from "@/db/schema/clinical";
import {
  auditLogs,
  contentSources,
  contentVersions,
  sources,
} from "@/db/schema/governance";
import {
  brazilianApplicabilityAssessments,
  claimSourceLinks,
  clinicalClaims,
  scientificMonitoringEvents,
  sourceOrganizations,
  sourceOrganizationSpecialties,
} from "@/db/schema/scientific";
import { profiles } from "@/db/schema/profiles";
import {
  getDiseaseEvidenceBundle,
} from "@/services/evidence/evidence-service";
import {
  parseDiseasePublishedSnapshot,
  type ChapterReferenceItem,
  type ChapterSectionItem,
  type ChapterTherapeuticLineItem,
  type ClinicalSourceType,
  type DiseaseSectionType,
  type PublishedDiseaseChapterData,
  type TherapeuticLineCareSetting,
  type TherapeuticLineCategory,
} from "@/services/library";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  resolveAdminRuntimeEnv,
} from "./guard";
import {
  createDiseaseSchema,
  reorderSectionsSchema,
  updateDiseaseSchema,
  upsertDiseaseSectionSchema,
  upsertTherapeuticLineSchema,
  type CreateDiseaseInput,
  type UpdateDiseaseInput,
  type UpsertDiseaseSectionInput,
  type UpsertTherapeuticLineInput,
} from "./schemas";

export interface AdminDashboardMetrics {
  readonly totalDiseases: number;
  readonly drafts: number;
  readonly inReview: number;
  readonly changesRequested: number;
  readonly approvedAwaitingPublish: number;
  readonly published: number;
  readonly archived: number;
  readonly totalSources: number;
  readonly totalUsers: number | null;
}

export type HumanReviewStage =
  | "draft_unreviewed"
  | "in_human_review"
  | "human_approved_pending_publish"
  | "published_human_reviewed"
  | "archived";

export interface AdminLibrarySpecialtyOverview {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly isActive: boolean;
  readonly drafts: number;
  readonly inReview: number;
  readonly published: number;
  readonly archived: number;
  readonly total: number;
  readonly catalogNationalOrgs: number;
  readonly catalogInternationalOrgs: number;
  readonly trackedClaims: number;
  readonly claimsWithoutSource: number;
  readonly exactLocations: number;
  readonly partialLocations: number;
  readonly unverifiedLocations: number;
  readonly incompleteLocations: number;
  readonly groundedBrazilianApplicability: number;
  readonly pendingBrazilianApplicability: number;
  readonly identifiedUpdates: number;
}

export interface AdminDiseaseListItem {
  readonly id: string;
  readonly specialtyId: string;
  readonly specialtyName: string;
  readonly specialtySlug: string;
  readonly parentId: string | null;
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  readonly icd10Codes: readonly string[];
  readonly visibility: "public_selected" | "authenticated_only";
  readonly editorialStatus: "draft" | "in_review" | "published" | "archived";
  readonly reviewDecision: string | null;
  readonly currentVersion: number;
  readonly hasUnpublishedChanges: boolean;
  readonly publishedVersionId: string | null;
  readonly updatedAt: string;
  readonly lastReviewedAt: string | null;
  readonly lastReviewedBy: string | null;
  readonly linkedSourcesCount: number;
  readonly verifiedSourcesCount: number;
  readonly confirmedActiveSourcesCount: number;
  readonly trackedClaimsCount: number;
  readonly claimsWithoutSourceCount: number;
  readonly exactLocationsCount: number;
  readonly partialLocationsCount: number;
  readonly unverifiedLocationsCount: number;
  readonly incompleteLocationsCount: number;
  readonly groundedBrazilianApplicabilityCount: number;
  readonly pendingBrazilianApplicabilityCount: number;
  readonly identifiedUpdatesCount: number;
  readonly outdatedSourcesCount: number;
  readonly humanReviewStage: HumanReviewStage;
  readonly needsReview: boolean;
}

export interface AdminDiseaseDetailData {
  readonly disease: {
    readonly id: string;
    readonly specialtyId: string;
    readonly specialtyName: string;
    readonly specialtySlug: string;
    readonly parentId: string | null;
    readonly slug: string;
    readonly name: string;
    readonly summary: string;
    readonly icd10Codes: readonly string[];
    readonly synonyms: readonly string[];
    readonly popularTerms: readonly string[];
    readonly sortOrder: number;
    readonly visibility: "public_selected" | "authenticated_only";
    readonly editorialStatus: "draft" | "in_review" | "published" | "archived";
    readonly currentVersion: number;
    readonly publishedVersionId: string | null;
    readonly hasUnpublishedChanges: boolean;
    readonly lastReviewedAt: string | null;
    readonly lastEditedBy: string | null;
    readonly submittedForReviewBy: string | null;
    readonly submittedForReviewAt: string | null;
    readonly reviewDecision: string | null;
    readonly reviewNotes: string | null;
    readonly approvedBy: string | null;
    readonly approvedAt: string | null;
    readonly pendingRestoredFromVersionId: string | null;
    readonly updatedAt: string;
  };
  readonly sections: readonly {
    readonly id: string;
    readonly sectionType: DiseaseSectionType;
    readonly title: string;
    readonly contentMd: string;
    readonly copyableText: string | null;
    readonly sortOrder: number;
  }[];
  readonly therapeuticLines: readonly {
    readonly id: string;
    readonly lineCategory: TherapeuticLineCategory;
    readonly careSetting: TherapeuticLineCareSetting;
    readonly title: string;
    readonly clinicalRationale: string;
    readonly contraindicationsNotes: string | null;
    readonly sortOrder: number;
    readonly medications: readonly {
      readonly medicationId: string;
      readonly genericName: string;
      readonly roleNote: string | null;
    }[];
  }[];
  readonly linkedSources: readonly {
    readonly linkId: string;
    readonly sourceId: string;
    readonly title: string;
    readonly institution: string;
    readonly authors: string | null;
    readonly doi: string | null;
    readonly sourceType: ClinicalSourceType;
    readonly publicationYear: number;
    readonly versionLabel: string | null;
    readonly url: string | null;
    readonly accessedAt: string;
    readonly citationDetail: string | null;
  }[];
  readonly versions: readonly {
    readonly id: string;
    readonly versionNumber: number;
    readonly changeSummary: string;
    readonly publishedAt: string;
    readonly restoredFromVersionId: string | null;
  }[];
  readonly availableSpecialties: readonly {
    readonly id: string;
    readonly slug: string;
    readonly name: string;
  }[];
  readonly availableParents: readonly {
    readonly id: string;
    readonly specialtyId: string;
    readonly name: string;
    readonly slug: string;
    readonly parentId: string | null;
  }[];
  readonly availableMedications: readonly {
    readonly id: string;
    readonly genericName: string;
    readonly pharmacologicalClass: string;
  }[];
  readonly recentAudit: readonly {
    readonly id: string;
    readonly action: string;
    readonly actorId: string | null;
    readonly createdAt: string;
    readonly metadata: Record<string, unknown>;
  }[];
}

function isApplicabilityGrounded(row: {
  alignmentStatus: string;
  nationalSourceId: string | null;
  divergenceSummary?: string | null;
}): boolean {
  if (row.alignmentStatus === "aligned") {
    return Boolean(row.nationalSourceId);
  }
  if (row.alignmentStatus === "divergent") {
    return Boolean(
      row.divergenceSummary && row.divergenceSummary.trim().length >= 10,
    );
  }
  if (row.alignmentStatus === "not_incorporated_sus") {
    return true;
  }
  return false;
}

function resolveHumanReviewStage(
  editorialStatus: "draft" | "in_review" | "published" | "archived",
  reviewDecision: string | null,
): HumanReviewStage {
  if (editorialStatus === "archived") return "archived";
  if (editorialStatus === "published") return "published_human_reviewed";
  if (editorialStatus === "in_review") {
    return reviewDecision === "approved"
      ? "human_approved_pending_publish"
      : "in_human_review";
  }
  return "draft_unreviewed";
}

function assertEditorialActor(actor: AuthenticatedActorContext): void {
  if (!EDITORIAL_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN",
      "Permissão editorial insuficiente para esta operação.",
    );
  }
}

export async function getAdminDashboardMetrics(
  actor: AuthenticatedActorContext,
  options: RuntimeConnectionOptions = {},
): Promise<AdminDashboardMetrics> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [diseaseStatsRow] = await tx
        .select({
          total: sql<number>`count(*)::int`,
          drafts: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'draft')::int`,
          inReview: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'in_review')::int`,
          changesRequested: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'draft' AND ${diseases.reviewDecision} = 'changes_requested')::int`,
          approvedAwaitingPublish: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'in_review' AND ${diseases.reviewDecision} = 'approved')::int`,
          published: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'published')::int`,
          archived: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'archived')::int`,
        })
        .from(diseases);

      const [sourcesCountRow] = await tx
        .select({
          total: sql<number>`count(*)::int`,
        })
        .from(sources);

      let totalUsers: number | null = null;
      if (actor.role === "admin") {
        const [usersRow] = await tx
          .select({
            total: sql<number>`count(*)::int`,
          })
          .from(profiles);
        totalUsers = Number(usersRow?.total ?? 0);
      }

      return {
        totalDiseases: Number(diseaseStatsRow?.total ?? 0),
        drafts: Number(diseaseStatsRow?.drafts ?? 0),
        inReview: Number(diseaseStatsRow?.inReview ?? 0),
        changesRequested: Number(diseaseStatsRow?.changesRequested ?? 0),
        approvedAwaitingPublish: Number(
          diseaseStatsRow?.approvedAwaitingPublish ?? 0,
        ),
        published: Number(diseaseStatsRow?.published ?? 0),
        archived: Number(diseaseStatsRow?.archived ?? 0),
        totalSources: Number(sourcesCountRow?.total ?? 0),
        totalUsers,
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function listAdminLibraryOverview(
  actor: AuthenticatedActorContext,
  options: RuntimeConnectionOptions = {},
): Promise<readonly AdminLibrarySpecialtyOverview[]> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const specialtyRows = await tx
        .select({
          id: specialties.id,
          slug: specialties.slug,
          name: specialties.name,
          isActive: specialties.isActive,
        })
        .from(specialties)
        .orderBy(asc(specialties.sortOrder), asc(specialties.name));

      const countRows = await tx
        .select({
          specialtyId: diseases.specialtyId,
          drafts: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'draft')::int`,
          inReview: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'in_review')::int`,
          published: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'published')::int`,
          archived: sql<number>`count(*) FILTER (WHERE ${diseases.editorialStatus} = 'archived')::int`,
          total: sql<number>`count(*)::int`,
        })
        .from(diseases)
        .groupBy(diseases.specialtyId);

      const bySpecialty = new Map(countRows.map((r) => [r.specialtyId, r]));

      // Cobertura de fontes no catalogo por especialidade (BR vs Internacional)
      const orgCatalogRows = await tx
        .select({
          specialtyId: sourceOrganizationSpecialties.specialtyId,
          national: sql<number>`count(*) FILTER (WHERE ${sourceOrganizations.isActive} = true AND ${sourceOrganizations.scope} = 'national_br')::int`,
          international: sql<number>`count(*) FILTER (WHERE ${sourceOrganizations.isActive} = true AND ${sourceOrganizations.scope} != 'national_br')::int`,
        })
        .from(sourceOrganizationSpecialties)
        .innerJoin(
          sourceOrganizations,
          eq(
            sourceOrganizationSpecialties.organizationId,
            sourceOrganizations.id,
          ),
        )
        .groupBy(sourceOrganizationSpecialties.specialtyId);
      const catalogBySpecialty = new Map(
        orgCatalogRows.map((r) => [r.specialtyId, r]),
      );

      // Rastreabilidade de afirmacoes clinicas agregada por especialidade
      const claimMetaRows = await tx
        .select({
          claimId: clinicalClaims.id,
          specialtyId: diseases.specialtyId,
        })
        .from(clinicalClaims)
        .innerJoin(diseases, eq(clinicalClaims.diseaseId, diseases.id));

      const claimIds = claimMetaRows.map((c) => c.claimId);
      const claimLinksRows =
        claimIds.length > 0
          ? await tx
              .select({
                claimId: claimSourceLinks.claimId,
                precision: claimSourceLinks.precision,
              })
              .from(claimSourceLinks)
              .where(inArray(claimSourceLinks.claimId, claimIds))
          : [];
      const claimAppRows =
        claimIds.length > 0
          ? await tx
              .select({
                claimId: brazilianApplicabilityAssessments.claimId,
                alignmentStatus:
                  brazilianApplicabilityAssessments.alignmentStatus,
                nationalSourceId:
                  brazilianApplicabilityAssessments.nationalSourceId,
                divergenceSummary:
                  brazilianApplicabilityAssessments.divergenceSummary,
              })
              .from(brazilianApplicabilityAssessments)
              .where(
                inArray(brazilianApplicabilityAssessments.claimId, claimIds),
              )
          : [];

      // Fontes substituidas/retratadas vinculadas a capitulos por especialidade
      const flaggedSourceRows = await tx
        .select({
          specialtyId: diseases.specialtyId,
          flaggedCount: sql<number>`count(DISTINCT ${sources.id})::int`,
        })
        .from(contentSources)
        .innerJoin(diseases, eq(contentSources.entityId, diseases.id))
        .innerJoin(sources, eq(contentSources.sourceId, sources.id))
        .where(
          and(
            eq(contentSources.entityType, "disease"),
            or(
              eq(sources.verificationStatus, "superseded"),
              eq(sources.verificationStatus, "retracted"),
              sql`${sources.supersededBySourceId} IS NOT NULL`,
            ),
          ),
        )
        .groupBy(diseases.specialtyId);
      const updatesBySpecialty = new Map(
        flaggedSourceRows.map((r) => [r.specialtyId, Number(r.flaggedCount ?? 0)]),
      );

      const linksByClaim = new Map<
        string,
        { count: number; hasExact: boolean; hasUnverified: boolean }
      >();
      for (const lk of claimLinksRows) {
        const cur = linksByClaim.get(lk.claimId) ?? {
          count: 0,
          hasExact: false,
          hasUnverified: false,
        };
        cur.count += 1;
        if (lk.precision === "exact") cur.hasExact = true;
        if (lk.precision === "unverified") cur.hasUnverified = true;
        linksByClaim.set(lk.claimId, cur);
      }

      const appByClaim = new Map<
        string,
        {
          alignmentStatus: string;
          nationalSourceId: string | null;
          divergenceSummary: string | null;
        }
      >();
      for (const app of claimAppRows) {
        if (app.claimId && !appByClaim.has(app.claimId)) {
          appByClaim.set(app.claimId, {
            alignmentStatus: app.alignmentStatus,
            nationalSourceId: app.nationalSourceId ?? null,
            divergenceSummary: app.divergenceSummary ?? null,
          });
        }
      }

      const traceBySpecialty = new Map<
        string,
        {
          tracked: number;
          withoutSource: number;
          exactLoc: number;
          partialLoc: number;
          unverifiedLoc: number;
          groundedBr: number;
          pendingBr: number;
        }
      >();
      for (const c of claimMetaRows) {
        const bucket = traceBySpecialty.get(c.specialtyId) ?? {
          tracked: 0,
          withoutSource: 0,
          exactLoc: 0,
          partialLoc: 0,
          unverifiedLoc: 0,
          groundedBr: 0,
          pendingBr: 0,
        };
        bucket.tracked += 1;
        const lk = linksByClaim.get(c.claimId);
        if (!lk || lk.count === 0) {
          bucket.withoutSource += 1;
        } else if (lk.hasExact) {
          bucket.exactLoc += 1;
        } else if (lk.hasUnverified) {
          bucket.unverifiedLoc += 1;
        } else {
          bucket.partialLoc += 1;
        }

        const brRow = appByClaim.get(c.claimId);
        if (brRow && isApplicabilityGrounded(brRow)) {
          bucket.groundedBr += 1;
        } else {
          bucket.pendingBr += 1;
        }
        traceBySpecialty.set(c.specialtyId, bucket);
      }

      return specialtyRows.map((sp) => {
        const stats = bySpecialty.get(sp.id);
        const cat = catalogBySpecialty.get(sp.id);
        const trace = traceBySpecialty.get(sp.id);
        const partial = trace?.partialLoc ?? 0;
        const unverified = trace?.unverifiedLoc ?? 0;
        return {
          id: sp.id,
          slug: sp.slug,
          name: sp.name,
          isActive: sp.isActive,
          drafts: Number(stats?.drafts ?? 0),
          inReview: Number(stats?.inReview ?? 0),
          published: Number(stats?.published ?? 0),
          archived: Number(stats?.archived ?? 0),
          total: Number(stats?.total ?? 0),
          catalogNationalOrgs: Number(cat?.national ?? 0),
          catalogInternationalOrgs: Number(cat?.international ?? 0),
          trackedClaims: trace?.tracked ?? 0,
          claimsWithoutSource: trace?.withoutSource ?? 0,
          exactLocations: trace?.exactLoc ?? 0,
          partialLocations: partial,
          unverifiedLocations: unverified,
          incompleteLocations: partial + unverified,
          groundedBrazilianApplicability: trace?.groundedBr ?? 0,
          pendingBrazilianApplicability: trace?.pendingBr ?? 0,
          identifiedUpdates: updatesBySpecialty.get(sp.id) ?? 0,
        };
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export interface ListAdminDiseasesFilters {
  readonly specialtyId?: string;
  readonly status?: "draft" | "in_review" | "published" | "archived";
  readonly query?: string;
}

export async function listAdminDiseases(
  actor: AuthenticatedActorContext,
  filters: ListAdminDiseasesFilters = {},
  options: RuntimeConnectionOptions = {},
): Promise<readonly AdminDiseaseListItem[]> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const conditions = [];
      if (filters.specialtyId) {
        conditions.push(eq(diseases.specialtyId, filters.specialtyId));
      }
      if (filters.status) {
        conditions.push(eq(diseases.editorialStatus, filters.status));
      }
      if (filters.query && filters.query.trim().length > 0) {
        const pattern = `%${filters.query.trim()}%`;
        conditions.push(
          or(
            ilike(diseases.name, pattern),
            ilike(diseases.slug, pattern),
            ilike(diseases.summary, pattern),
          ),
        );
      }

      const rows = await tx
        .select({
          id: diseases.id,
          specialtyId: diseases.specialtyId,
          specialtyName: specialties.name,
          specialtySlug: specialties.slug,
          parentId: diseases.parentId,
          slug: diseases.slug,
          name: diseases.name,
          summary: diseases.summary,
          icd10Codes: diseases.icd10Codes,
          visibility: diseases.visibility,
          editorialStatus: diseases.editorialStatus,
          reviewDecision: diseases.reviewDecision,
          currentVersion: diseases.currentVersion,
          hasUnpublishedChanges: diseases.hasUnpublishedChanges,
          publishedVersionId: diseases.publishedVersionId,
          updatedAt: diseases.updatedAt,
          lastReviewedAt: diseases.lastReviewedAt,
          lastReviewedBy: diseases.lastReviewedBy,
        })
        .from(diseases)
        .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(diseases.updatedAt), asc(diseases.name))
        .limit(200);

      const diseaseIds = rows.map((r) => r.id);
      const oneYearAgoMs = Date.now() - 365 * 24 * 60 * 60 * 1000;

      const linkedSourceRows =
        diseaseIds.length > 0
          ? await tx
              .select({
                diseaseId: contentSources.entityId,
                sourceId: sources.id,
                publicationYear: sources.publicationYear,
                verificationStatus: sources.verificationStatus,
                supersededBySourceId: sources.supersededBySourceId,
              })
              .from(contentSources)
              .innerJoin(sources, eq(contentSources.sourceId, sources.id))
              .where(
                and(
                  eq(contentSources.entityType, "disease"),
                  inArray(contentSources.entityId, diseaseIds),
                ),
              )
          : [];

      const openMonitoringRows =
        diseaseIds.length > 0
          ? await tx
              .select({
                sourceId: scientificMonitoringEvents.sourceId,
                impactedDiseaseIds:
                  scientificMonitoringEvents.impactedDiseaseIds,
              })
              .from(scientificMonitoringEvents)
              .where(
                sql`${scientificMonitoringEvents.status} NOT IN ('resolved', 'dismissed')`,
              )
          : [];

      const openAlertSourceIds = new Set(
        openMonitoringRows
          .map((m) => m.sourceId)
          .filter((id): id is string => Boolean(id)),
      );
      const openAlertCountByDisease = new Map<string, number>();
      for (const evt of openMonitoringRows) {
        const list = Array.isArray(evt.impactedDiseaseIds)
          ? evt.impactedDiseaseIds
          : [];
        for (const did of list) {
          openAlertCountByDisease.set(
            did,
            (openAlertCountByDisease.get(did) ?? 0) + 1,
          );
        }
      }

      const claimRows =
        diseaseIds.length > 0
          ? await tx
              .select({
                id: clinicalClaims.id,
                diseaseId: clinicalClaims.diseaseId,
              })
              .from(clinicalClaims)
              .where(inArray(clinicalClaims.diseaseId, diseaseIds))
          : [];

      const claimIds = claimRows.map((c) => c.id);
      const claimLinkRows =
        claimIds.length > 0
          ? await tx
              .select({
                claimId: claimSourceLinks.claimId,
                precision: claimSourceLinks.precision,
              })
              .from(claimSourceLinks)
              .where(inArray(claimSourceLinks.claimId, claimIds))
          : [];
      const claimAppRows =
        claimIds.length > 0
          ? await tx
              .select({
                claimId: brazilianApplicabilityAssessments.claimId,
                alignmentStatus:
                  brazilianApplicabilityAssessments.alignmentStatus,
                nationalSourceId:
                  brazilianApplicabilityAssessments.nationalSourceId,
                divergenceSummary:
                  brazilianApplicabilityAssessments.divergenceSummary,
              })
              .from(brazilianApplicabilityAssessments)
              .where(
                inArray(brazilianApplicabilityAssessments.claimId, claimIds),
              )
          : [];

      // Vigencia real sem regra automatica de 5 anos (Secao 4 e Secao 9)
      const sourcesStatsByDisease = new Map<
        string,
        { count: number; verified: number; confirmedActive: number; updates: number }
      >();
      for (const s of linkedSourceRows) {
        const cur = sourcesStatsByDisease.get(s.diseaseId) ?? {
          count: 0,
          verified: 0,
          confirmedActive: 0,
          updates: 0,
        };
        cur.count += 1;
        const isSupersededOrRetracted =
          s.verificationStatus === "superseded" ||
          s.verificationStatus === "retracted" ||
          Boolean(s.supersededBySourceId);
        const hasOpenAlert = openAlertSourceIds.has(s.sourceId);

        if (s.verificationStatus === "verified") {
          cur.verified += 1;
          if (!isSupersededOrRetracted && !hasOpenAlert) {
            cur.confirmedActive += 1;
          }
        }
        if (isSupersededOrRetracted || hasOpenAlert) {
          cur.updates += 1;
        }
        sourcesStatsByDisease.set(s.diseaseId, cur);
      }

      const linksByClaim = new Map<
        string,
        { count: number; hasExact: boolean; hasUnverified: boolean }
      >();
      for (const lk of claimLinkRows) {
        const cur = linksByClaim.get(lk.claimId) ?? {
          count: 0,
          hasExact: false,
          hasUnverified: false,
        };
        cur.count += 1;
        if (lk.precision === "exact") cur.hasExact = true;
        if (lk.precision === "unverified") cur.hasUnverified = true;
        linksByClaim.set(lk.claimId, cur);
      }

      const appByClaim = new Map<
        string,
        {
          alignmentStatus: string;
          nationalSourceId: string | null;
          divergenceSummary: string | null;
        }
      >();
      for (const app of claimAppRows) {
        if (app.claimId && !appByClaim.has(app.claimId)) {
          appByClaim.set(app.claimId, {
            alignmentStatus: app.alignmentStatus,
            nationalSourceId: app.nationalSourceId ?? null,
            divergenceSummary: app.divergenceSummary ?? null,
          });
        }
      }

      const claimsStatsByDisease = new Map<
        string,
        {
          total: number;
          withoutSource: number;
          exactLoc: number;
          partialLoc: number;
          unverifiedLoc: number;
          groundedBr: number;
          pendingBr: number;
        }
      >();
      for (const c of claimRows) {
        const cur = claimsStatsByDisease.get(c.diseaseId) ?? {
          total: 0,
          withoutSource: 0,
          exactLoc: 0,
          partialLoc: 0,
          unverifiedLoc: 0,
          groundedBr: 0,
          pendingBr: 0,
        };
        cur.total += 1;
        const lk = linksByClaim.get(c.id);
        if (!lk || lk.count === 0) {
          cur.withoutSource += 1;
        } else if (lk.hasExact) {
          cur.exactLoc += 1;
        } else if (lk.hasUnverified) {
          cur.unverifiedLoc += 1;
        } else {
          cur.partialLoc += 1;
        }

        const br = appByClaim.get(c.id);
        if (br && isApplicabilityGrounded(br)) {
          cur.groundedBr += 1;
        } else {
          cur.pendingBr += 1;
        }
        claimsStatsByDisease.set(c.diseaseId, cur);
      }

      return rows.map((row) => {
        const srcStats = sourcesStatsByDisease.get(row.id) ?? {
          count: 0,
          verified: 0,
          confirmedActive: 0,
          updates: 0,
        };
        const clStats = claimsStatsByDisease.get(row.id) ?? {
          total: 0,
          withoutSource: 0,
          exactLoc: 0,
          partialLoc: 0,
          unverifiedLoc: 0,
          groundedBr: 0,
          pendingBr: 0,
        };
        const identifiedUpdates = Math.max(
          srcStats.updates,
          openAlertCountByDisease.get(row.id) ?? 0,
        );
        const reviewOverdue =
          row.editorialStatus === "published" &&
          (!row.lastReviewedAt || row.lastReviewedAt.getTime() < oneYearAgoMs);
        const needsReview =
          row.editorialStatus !== "published" ||
          row.hasUnpublishedChanges ||
          reviewOverdue ||
          identifiedUpdates > 0 ||
          clStats.withoutSource > 0;

        return {
          id: row.id,
          specialtyId: row.specialtyId,
          specialtyName: row.specialtyName,
          specialtySlug: row.specialtySlug,
          parentId: row.parentId,
          slug: row.slug,
          name: row.name,
          summary: row.summary,
          icd10Codes: Array.isArray(row.icd10Codes) ? row.icd10Codes : [],
          visibility: row.visibility,
          editorialStatus: row.editorialStatus,
          reviewDecision: row.reviewDecision,
          currentVersion: row.currentVersion,
          hasUnpublishedChanges: row.hasUnpublishedChanges,
          publishedVersionId: row.publishedVersionId,
          updatedAt: row.updatedAt.toISOString(),
          lastReviewedAt: row.lastReviewedAt
            ? row.lastReviewedAt.toISOString()
            : null,
          lastReviewedBy: row.lastReviewedBy ?? null,
          linkedSourcesCount: srcStats.count,
          verifiedSourcesCount: srcStats.verified,
          confirmedActiveSourcesCount: srcStats.confirmedActive,
          trackedClaimsCount: clStats.total,
          claimsWithoutSourceCount: clStats.withoutSource,
          exactLocationsCount: clStats.exactLoc,
          partialLocationsCount: clStats.partialLoc,
          unverifiedLocationsCount: clStats.unverifiedLoc,
          incompleteLocationsCount: clStats.partialLoc + clStats.unverifiedLoc,
          groundedBrazilianApplicabilityCount: clStats.groundedBr,
          pendingBrazilianApplicabilityCount: clStats.pendingBr,
          identifiedUpdatesCount: identifiedUpdates,
          outdatedSourcesCount: identifiedUpdates,
          humanReviewStage: resolveHumanReviewStage(
            row.editorialStatus,
            row.reviewDecision,
          ),
          needsReview,
        };
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function listFormLookups(
  actor: AuthenticatedActorContext,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly specialties: readonly { id: string; slug: string; name: string }[];
  readonly parentCandidates: readonly {
    id: string;
    specialtyId: string;
    name: string;
    slug: string;
    parentId: string | null;
  }[];
}> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const spRows = await tx
        .select({
          id: specialties.id,
          slug: specialties.slug,
          name: specialties.name,
        })
        .from(specialties)
        .where(eq(specialties.isActive, true))
        .orderBy(asc(specialties.sortOrder), asc(specialties.name));

      const disRows = await tx
        .select({
          id: diseases.id,
          specialtyId: diseases.specialtyId,
          name: diseases.name,
          slug: diseases.slug,
          parentId: diseases.parentId,
        })
        .from(diseases)
        .orderBy(asc(diseases.name));

      return { specialties: spRows, parentCandidates: disRows };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function getAdminDiseaseDetail(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  options: RuntimeConnectionOptions = {},
): Promise<AdminDiseaseDetailData | null> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [diseaseRow] = await tx
        .select({
          id: diseases.id,
          specialtyId: diseases.specialtyId,
          specialtyName: specialties.name,
          specialtySlug: specialties.slug,
          parentId: diseases.parentId,
          slug: diseases.slug,
          name: diseases.name,
          summary: diseases.summary,
          icd10Codes: diseases.icd10Codes,
          synonyms: diseases.synonyms,
          popularTerms: diseases.popularTerms,
          sortOrder: diseases.sortOrder,
          visibility: diseases.visibility,
          editorialStatus: diseases.editorialStatus,
          currentVersion: diseases.currentVersion,
          publishedVersionId: diseases.publishedVersionId,
          hasUnpublishedChanges: diseases.hasUnpublishedChanges,
          lastReviewedAt: diseases.lastReviewedAt,
          lastEditedBy: diseases.lastEditedBy,
          submittedForReviewBy: diseases.submittedForReviewBy,
          submittedForReviewAt: diseases.submittedForReviewAt,
          reviewDecision: diseases.reviewDecision,
          reviewNotes: diseases.reviewNotes,
          approvedBy: diseases.approvedBy,
          approvedAt: diseases.approvedAt,
          pendingRestoredFromVersionId: diseases.pendingRestoredFromVersionId,
          updatedAt: diseases.updatedAt,
        })
        .from(diseases)
        .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
        .where(eq(diseases.id, diseaseId))
        .limit(1);

      if (!diseaseRow) {
        return null;
      }

      const sectionRows = await tx
        .select({
          id: diseaseSections.id,
          sectionType: diseaseSections.sectionType,
          title: diseaseSections.title,
          contentMd: diseaseSections.contentMd,
          copyableText: diseaseSections.copyableText,
          sortOrder: diseaseSections.sortOrder,
        })
        .from(diseaseSections)
        .where(eq(diseaseSections.diseaseId, diseaseId))
        .orderBy(asc(diseaseSections.sortOrder), asc(diseaseSections.title));

      const lineRows = await tx
        .select({
          id: therapeuticLines.id,
          lineCategory: therapeuticLines.lineCategory,
          careSetting: therapeuticLines.careSetting,
          title: therapeuticLines.title,
          clinicalRationale: therapeuticLines.clinicalRationale,
          contraindicationsNotes: therapeuticLines.contraindicationsNotes,
          sortOrder: therapeuticLines.sortOrder,
        })
        .from(therapeuticLines)
        .where(eq(therapeuticLines.diseaseId, diseaseId))
        .orderBy(asc(therapeuticLines.sortOrder), asc(therapeuticLines.title));

      const lineIds = lineRows.map((l) => l.id);
      const lineMedRows =
        lineIds.length > 0
          ? await tx
              .select({
                therapeuticLineId: therapeuticLineMedications.therapeuticLineId,
                medicationId: therapeuticLineMedications.medicationId,
                genericName: medications.genericName,
                roleNote: therapeuticLineMedications.roleNote,
              })
              .from(therapeuticLineMedications)
              .innerJoin(
                medications,
                eq(therapeuticLineMedications.medicationId, medications.id),
              )
              .where(
                inArray(therapeuticLineMedications.therapeuticLineId, lineIds),
              )
          : [];

      const medsByLine = new Map<
        string,
        { medicationId: string; genericName: string; roleNote: string | null }[]
      >();
      for (const m of lineMedRows) {
        const list = medsByLine.get(m.therapeuticLineId) ?? [];
        list.push({
          medicationId: m.medicationId,
          genericName: m.genericName,
          roleNote: m.roleNote ?? null,
        });
        medsByLine.set(m.therapeuticLineId, list);
      }

      const linkedSourceRows = await tx
        .select({
          linkId: contentSources.id,
          sourceId: sources.id,
          title: sources.title,
          institution: sources.institution,
          authors: sources.authors,
          doi: sources.doi,
          sourceType: sources.sourceType,
          publicationYear: sources.publicationYear,
          versionLabel: sources.versionLabel,
          url: sources.url,
          accessedAt: sources.accessedAt,
          citationDetail: contentSources.citationDetail,
        })
        .from(contentSources)
        .innerJoin(sources, eq(contentSources.sourceId, sources.id))
        .where(
          and(
            eq(contentSources.entityType, "disease"),
            eq(contentSources.entityId, diseaseId),
          ),
        )
        .orderBy(desc(sources.publicationYear), asc(sources.title));

      const versionRows = await tx
        .select({
          id: contentVersions.id,
          versionNumber: contentVersions.versionNumber,
          changeSummary: contentVersions.changeSummary,
          publishedAt: contentVersions.publishedAt,
          restoredFromVersionId: contentVersions.restoredFromVersionId,
        })
        .from(contentVersions)
        .where(
          and(
            eq(contentVersions.entityType, "disease"),
            eq(contentVersions.entityId, diseaseId),
          ),
        )
        .orderBy(desc(contentVersions.versionNumber))
        .limit(20);

      const availableSpecialties = await tx
        .select({
          id: specialties.id,
          slug: specialties.slug,
          name: specialties.name,
        })
        .from(specialties)
        .where(eq(specialties.isActive, true))
        .orderBy(asc(specialties.sortOrder), asc(specialties.name));

      const allParents = await tx
        .select({
          id: diseases.id,
          specialtyId: diseases.specialtyId,
          name: diseases.name,
          slug: diseases.slug,
          parentId: diseases.parentId,
        })
        .from(diseases)
        .orderBy(asc(diseases.name));

      const availableMedications = await tx
        .select({
          id: medications.id,
          genericName: medications.genericName,
          pharmacologicalClass: medications.pharmacologicalClass,
        })
        .from(medications)
        .orderBy(asc(medications.genericName))
        .limit(300);

      const recentAuditRows =
        actor.role === "clinical_reviewer" || actor.role === "admin"
          ? await tx
              .select({
                id: auditLogs.id,
                action: auditLogs.action,
                actorId: auditLogs.actorId,
                createdAt: auditLogs.createdAt,
                metadata: auditLogs.metadata,
              })
              .from(auditLogs)
              .where(
                and(
                  eq(auditLogs.entityType, "disease"),
                  eq(auditLogs.entityId, diseaseId),
                ),
              )
              .orderBy(desc(auditLogs.createdAt))
              .limit(15)
          : [];

      return {
        disease: {
          id: diseaseRow.id,
          specialtyId: diseaseRow.specialtyId,
          specialtyName: diseaseRow.specialtyName,
          specialtySlug: diseaseRow.specialtySlug,
          parentId: diseaseRow.parentId,
          slug: diseaseRow.slug,
          name: diseaseRow.name,
          summary: diseaseRow.summary,
          icd10Codes: Array.isArray(diseaseRow.icd10Codes)
            ? diseaseRow.icd10Codes
            : [],
          synonyms: Array.isArray(diseaseRow.synonyms)
            ? diseaseRow.synonyms
            : [],
          popularTerms: Array.isArray(diseaseRow.popularTerms)
            ? diseaseRow.popularTerms
            : [],
          sortOrder: diseaseRow.sortOrder,
          visibility: diseaseRow.visibility,
          editorialStatus: diseaseRow.editorialStatus,
          currentVersion: diseaseRow.currentVersion,
          publishedVersionId: diseaseRow.publishedVersionId,
          hasUnpublishedChanges: diseaseRow.hasUnpublishedChanges,
          lastReviewedAt: diseaseRow.lastReviewedAt
            ? diseaseRow.lastReviewedAt.toISOString()
            : null,
          lastEditedBy: diseaseRow.lastEditedBy ?? null,
          submittedForReviewBy: diseaseRow.submittedForReviewBy ?? null,
          submittedForReviewAt: diseaseRow.submittedForReviewAt
            ? diseaseRow.submittedForReviewAt.toISOString()
            : null,
          reviewDecision: diseaseRow.reviewDecision ?? null,
          reviewNotes: diseaseRow.reviewNotes ?? null,
          approvedBy: diseaseRow.approvedBy ?? null,
          approvedAt: diseaseRow.approvedAt
            ? diseaseRow.approvedAt.toISOString()
            : null,
          pendingRestoredFromVersionId:
            diseaseRow.pendingRestoredFromVersionId ?? null,
          updatedAt: diseaseRow.updatedAt.toISOString(),
        },
        sections: sectionRows.map((s) => ({
          id: s.id,
          sectionType: s.sectionType as DiseaseSectionType,
          title: s.title,
          contentMd: s.contentMd,
          copyableText: s.copyableText ?? null,
          sortOrder: s.sortOrder,
        })),
        therapeuticLines: lineRows.map((l) => ({
          id: l.id,
          lineCategory: l.lineCategory as TherapeuticLineCategory,
          careSetting: l.careSetting as TherapeuticLineCareSetting,
          title: l.title,
          clinicalRationale: l.clinicalRationale,
          contraindicationsNotes: l.contraindicationsNotes ?? null,
          sortOrder: l.sortOrder,
          medications: medsByLine.get(l.id) ?? [],
        })),
        linkedSources: linkedSourceRows.map((s) => ({
          linkId: s.linkId,
          sourceId: s.sourceId,
          title: s.title,
          institution: s.institution,
          authors: s.authors ?? null,
          doi: s.doi ?? null,
          sourceType: s.sourceType as ClinicalSourceType,
          publicationYear: s.publicationYear,
          versionLabel: s.versionLabel ?? null,
          url: s.url ?? null,
          accessedAt: s.accessedAt.toISOString(),
          citationDetail: s.citationDetail ?? null,
        })),
        versions: versionRows.map((v) => ({
          id: v.id,
          versionNumber: v.versionNumber,
          changeSummary: v.changeSummary,
          publishedAt: v.publishedAt.toISOString(),
          restoredFromVersionId: v.restoredFromVersionId ?? null,
        })),
        availableSpecialties,
        availableParents: allParents.filter((p) => p.id !== diseaseId),
        availableMedications,
        recentAudit: recentAuditRows.map((a) => ({
          id: a.id,
          action: a.action,
          actorId: a.actorId ?? null,
          createdAt: a.createdAt.toISOString(),
          metadata: a.metadata ?? {},
        })),
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function createAdminDisease(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string; readonly slug: string }> {
  assertEditorialActor(actor);
  const parsed = createDiseaseSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para criação.",
    );
  }

  const input: CreateDiseaseInput = parsed.data;
  // Editores nao podem definir public_selected na criacao (governanca + RLS)
  const effectiveVisibility =
    actor.role === "editor" ? "authenticated_only" : input.visibility;

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      if (input.parentId) {
        const [parentRow] = await tx
          .select({ id: diseases.id, specialtyId: diseases.specialtyId })
          .from(diseases)
          .where(eq(diseases.id, input.parentId))
          .limit(1);
        if (!parentRow) {
          throw new AdminServiceError(
            400,
            "INVALID_PARENT",
            "Capítulo pai selecionado não encontrado.",
          );
        }
        if (parentRow.specialtyId !== input.specialtyId) {
          throw new AdminServiceError(
            400,
            "PARENT_SPECIALTY_MISMATCH",
            "O capítulo pai deve pertencer à mesma especialidade.",
          );
        }
      }

      const [created] = await tx
        .insert(diseases)
        .values({
          specialtyId: input.specialtyId,
          parentId: input.parentId ?? null,
          slug: input.slug,
          name: input.name,
          summary: input.summary,
          icd10Codes: input.icd10Codes,
          synonyms: input.synonyms,
          popularTerms: input.popularTerms,
          sortOrder: input.sortOrder,
          visibility: effectiveVisibility,
          editorialStatus: "draft",
          currentVersion: 0,
          isDemoPlaceholder: false,
          lastEditedBy: actor.actorId,
        })
        .returning({ id: diseases.id, slug: diseases.slug });

      if (!created) {
        throw new AdminServiceError(
          500,
          "CREATE_FAILED",
          "Falha ao criar o capítulo clínico.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.created",
        entityType: "disease",
        entityId: created.id,
        metadata: {
          slug: created.slug,
          specialtyId: input.specialtyId,
          visibility: effectiveVisibility,
        },
      });

      return created;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function updateAdminDisease(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorialActor(actor);
  const parsed = updateDiseaseSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para atualização.",
    );
  }

  const input: UpdateDiseaseInput = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [existing] = await tx
        .select({
          id: diseases.id,
          specialtyId: diseases.specialtyId,
          editorialStatus: diseases.editorialStatus,
          publishedVersionId: diseases.publishedVersionId,
        })
        .from(diseases)
        .where(eq(diseases.id, diseaseId))
        .limit(1);

      if (!existing) {
        throw new AdminServiceError(
          404,
          "DISEASE_NOT_FOUND",
          "Capítulo clínico não encontrado.",
        );
      }

      if (
        actor.role === "editor" &&
        (existing.publishedVersionId !== null ||
          existing.editorialStatus === "published" ||
          existing.editorialStatus === "archived")
      ) {
        throw new AdminServiceError(
          403,
          "EDITOR_CANNOT_EDIT_PUBLISHED",
          "Editores não podem alterar diretamente capítulos já publicados ou arquivados.",
        );
      }

      if (actor.role === "editor" && input.visibility === "public_selected") {
        throw new AdminServiceError(
          403,
          "FORBIDDEN_VISIBILITY",
          "Somente revisores clínicos ou administradores podem definir visibilidade pública aberta.",
        );
      }

      const targetSpecialtyId = input.specialtyId ?? existing.specialtyId;
      if (input.parentId !== undefined && input.parentId !== null) {
        if (input.parentId === diseaseId) {
          throw new AdminServiceError(
            422,
            "HIERARCHY_CYCLE",
            "Um capítulo não pode ser pai de si mesmo.",
          );
        }
        const [parentRow] = await tx
          .select({ id: diseases.id, specialtyId: diseases.specialtyId })
          .from(diseases)
          .where(eq(diseases.id, input.parentId))
          .limit(1);
        if (!parentRow || parentRow.specialtyId !== targetSpecialtyId) {
          throw new AdminServiceError(
            400,
            "PARENT_SPECIALTY_MISMATCH",
            "O capítulo pai deve existir e pertencer à mesma especialidade.",
          );
        }
      }

      const updateValues: Partial<typeof diseases.$inferInsert> = {
        lastEditedBy: actor.actorId,
        hasUnpublishedChanges:
          existing.publishedVersionId !== null ? true : undefined,
      };
      if (input.specialtyId !== undefined)
        updateValues.specialtyId = input.specialtyId;
      if (input.parentId !== undefined) updateValues.parentId = input.parentId;
      if (input.name !== undefined) updateValues.name = input.name;
      if (input.slug !== undefined) updateValues.slug = input.slug;
      if (input.summary !== undefined) updateValues.summary = input.summary;
      if (input.icd10Codes !== undefined)
        updateValues.icd10Codes = input.icd10Codes;
      if (input.synonyms !== undefined) updateValues.synonyms = input.synonyms;
      if (input.popularTerms !== undefined)
        updateValues.popularTerms = input.popularTerms;
      if (input.sortOrder !== undefined)
        updateValues.sortOrder = input.sortOrder;
      if (input.visibility !== undefined && actor.role !== "editor") {
        updateValues.visibility = input.visibility;
      }

      await tx
        .update(diseases)
        .set(updateValues)
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.updated",
        entityType: "disease",
        entityId: diseaseId,
        metadata: {
          updatedFields: Object.keys(input),
        },
      });

      return { id: diseaseId };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function createDiseaseSection(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorialActor(actor);
  const parsed = upsertDiseaseSectionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para a seção.",
    );
  }
  const input: UpsertDiseaseSectionInput = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [maxOrderRow] = await tx
        .select({
          maxOrder: sql<number>`COALESCE(max(${diseaseSections.sortOrder}), 0)::int`,
        })
        .from(diseaseSections)
        .where(eq(diseaseSections.diseaseId, diseaseId));

      const sortOrder =
        input.sortOrder ?? Number(maxOrderRow?.maxOrder ?? 0) + 10;

      const [created] = await tx
        .insert(diseaseSections)
        .values({
          diseaseId,
          sectionType: input.sectionType,
          title: input.title,
          contentMd: input.contentMd,
          copyableText: input.copyableText ?? null,
          sortOrder,
        })
        .returning({ id: diseaseSections.id });

      if (!created) {
        throw new AdminServiceError(500, "SECTION_CREATE_FAILED", "Erro ao criar seção.");
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.section_created",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { sectionId: created.id, sectionType: input.sectionType },
      });

      return created;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function updateDiseaseSection(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  sectionId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorialActor(actor);
  const parsed = upsertDiseaseSectionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para a seção.",
    );
  }
  const input: UpsertDiseaseSectionInput = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const updated = await tx
        .update(diseaseSections)
        .set({
          sectionType: input.sectionType,
          title: input.title,
          contentMd: input.contentMd,
          copyableText: input.copyableText ?? null,
          ...(input.sortOrder !== undefined
            ? { sortOrder: input.sortOrder }
            : {}),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(diseaseSections.id, sectionId),
            eq(diseaseSections.diseaseId, diseaseId),
          ),
        )
        .returning({ id: diseaseSections.id });

      if (updated.length === 0) {
        throw new AdminServiceError(
          404,
          "SECTION_NOT_FOUND",
          "Seção não encontrada neste capítulo.",
        );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.section_updated",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { sectionId },
      });

      return { id: sectionId };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function deleteDiseaseSection(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  sectionId: string,
  options: RuntimeConnectionOptions = {},
): Promise<void> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  await withActorTransaction(
    actor,
    async (tx) => {
      const deleted = await tx
        .delete(diseaseSections)
        .where(
          and(
            eq(diseaseSections.id, sectionId),
            eq(diseaseSections.diseaseId, diseaseId),
          ),
        )
        .returning({ id: diseaseSections.id });

      if (deleted.length === 0) {
        throw new AdminServiceError(
          404,
          "SECTION_NOT_FOUND",
          "Seção não encontrada neste capítulo.",
        );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.section_deleted",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { sectionId },
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function reorderDiseaseSections(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<void> {
  assertEditorialActor(actor);
  const parsed = reorderSectionsSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Lista de seções inválida.",
    );
  }
  const { orderedSectionIds } = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  await withActorTransaction(
    actor,
    async (tx) => {
      for (let i = 0; i < orderedSectionIds.length; i += 1) {
        const secId = orderedSectionIds[i]!;
        await tx
          .update(diseaseSections)
          .set({ sortOrder: (i + 1) * 10, updatedAt: new Date() })
          .where(
            and(
              eq(diseaseSections.id, secId),
              eq(diseaseSections.diseaseId, diseaseId),
            ),
          );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.sections_reordered",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { count: orderedSectionIds.length },
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function createTherapeuticLine(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorialActor(actor);
  const parsed = upsertTherapeuticLineSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Linha terapêutica inválida.",
    );
  }
  const input: UpsertTherapeuticLineInput = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(therapeuticLines)
        .values({
          diseaseId,
          lineCategory: input.lineCategory,
          careSetting: input.careSetting,
          title: input.title,
          clinicalRationale: input.clinicalRationale,
          contraindicationsNotes: input.contraindicationsNotes ?? null,
          sortOrder: input.sortOrder,
        })
        .returning({ id: therapeuticLines.id });

      if (!created) {
        throw new AdminServiceError(
          500,
          "THERAPEUTIC_LINE_CREATE_FAILED",
          "Não foi possível cadastrar a linha terapêutica.",
        );
      }

      if (input.medications.length > 0) {
        await tx.insert(therapeuticLineMedications).values(
          input.medications.map((m) => ({
            therapeuticLineId: created.id,
            medicationId: m.medicationId,
            roleNote: m.roleNote ?? null,
          })),
        );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.therapeutic_line_created",
        entityType: "disease",
        entityId: diseaseId,
        metadata: {
          therapeuticLineId: created.id,
          category: input.lineCategory,
        },
      });

      return created;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function updateTherapeuticLine(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  lineId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorialActor(actor);
  const parsed = upsertTherapeuticLineSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Linha terapêutica inválida.",
    );
  }
  const input: UpsertTherapeuticLineInput = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const updated = await tx
        .update(therapeuticLines)
        .set({
          lineCategory: input.lineCategory,
          careSetting: input.careSetting,
          title: input.title,
          clinicalRationale: input.clinicalRationale,
          contraindicationsNotes: input.contraindicationsNotes ?? null,
          sortOrder: input.sortOrder,
        })
        .where(
          and(
            eq(therapeuticLines.id, lineId),
            eq(therapeuticLines.diseaseId, diseaseId),
          ),
        )
        .returning({ id: therapeuticLines.id });

      if (updated.length === 0) {
        throw new AdminServiceError(
          404,
          "THERAPEUTIC_LINE_NOT_FOUND",
          "Linha terapêutica não encontrada neste capítulo.",
        );
      }

      await tx
        .delete(therapeuticLineMedications)
        .where(eq(therapeuticLineMedications.therapeuticLineId, lineId));

      if (input.medications.length > 0) {
        await tx.insert(therapeuticLineMedications).values(
          input.medications.map((m) => ({
            therapeuticLineId: lineId,
            medicationId: m.medicationId,
            roleNote: m.roleNote ?? null,
          })),
        );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.therapeutic_line_updated",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { therapeuticLineId: lineId },
      });

      return { id: lineId };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function deleteTherapeuticLine(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  lineId: string,
  options: RuntimeConnectionOptions = {},
): Promise<void> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  await withActorTransaction(
    actor,
    async (tx) => {
      const deleted = await tx
        .delete(therapeuticLines)
        .where(
          and(
            eq(therapeuticLines.id, lineId),
            eq(therapeuticLines.diseaseId, diseaseId),
          ),
        )
        .returning({ id: therapeuticLines.id });

      if (deleted.length === 0) {
        throw new AdminServiceError(
          404,
          "THERAPEUTIC_LINE_NOT_FOUND",
          "Linha terapêutica não encontrada neste capítulo.",
        );
      }

      await tx
        .update(diseases)
        .set({ lastEditedBy: actor.actorId, hasUnpublishedChanges: true })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.therapeutic_line_deleted",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { therapeuticLineId: lineId },
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

/**
 * Gera visualizacao fiel ao leitor do Bloco B diretamente do rascunho operacional,
 * EXCLUSIVAMENTE para atores editoriais autenticados, sem criar falsos snapshots.
 */
export async function buildDiseaseDraftPreview(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly chapter: PublishedDiseaseChapterData;
  readonly editorialStatus: string;
  readonly reviewDecision: string | null;
} | null> {
  const detail = await getAdminDiseaseDetail(actor, diseaseId, options);
  if (!detail) return null;

  const evidenceBundle = await getDiseaseEvidenceBundle(
    actor,
    diseaseId,
    options,
  ).catch(() => ({ claims: [], applicability: [], algorithms: [] }));

  const appByClaimId = new Map(
    evidenceBundle.applicability
      .filter((a) => Boolean(a.claimId))
      .map((a) => [a.claimId!, a]),
  );

  const parentCandidate = detail.disease.parentId
    ? detail.availableParents.find((p) => p.id === detail.disease.parentId) ??
      null
    : null;

  const nowIso = new Date().toISOString();
  const rawSnapshotCandidate = {
    schemaVersion: 1,
    entityType: "disease" as const,
    entityId: detail.disease.id,
    capturedAt: nowIso,
    data: {
      slug: detail.disease.slug,
      name: detail.disease.name,
      summary: detail.disease.summary,
      synonyms: [...detail.disease.synonyms],
      icd10Codes: [...detail.disease.icd10Codes],
      sections: detail.sections.map((s) => ({
        id: s.id,
        sectionType: s.sectionType,
        title: s.title,
        contentMd: s.contentMd,
        copyableText: s.copyableText,
        sortOrder: s.sortOrder,
      })),
      therapeuticLines: detail.therapeuticLines.map((l) => ({
        id: l.id,
        category: l.lineCategory,
        careSetting: l.careSetting,
        title: l.title,
        recommendationMd: l.clinicalRationale,
        contraindicationsNote: l.contraindicationsNotes,
        medications: l.medications.map((m) => ({
          medicationId: m.medicationId,
          medicationName: m.genericName,
          notes: m.roleNote,
        })),
        sortOrder: l.sortOrder,
      })),
      references: detail.linkedSources.map((s) => ({
        id: s.sourceId,
        title: s.title,
        institution: s.institution,
        author: s.authors,
        publicationYear: s.publicationYear,
        sourceType: s.sourceType,
        versionLabel: s.versionLabel,
        citationDetail: s.citationDetail,
        doi: s.doi,
        url: s.url,
        accessedAt: s.accessedAt,
      })),
      claims: evidenceBundle.claims.map((c) => {
        const claimApp = appByClaimId.get(c.id);
        return {
          id: c.id,
          sectionId: c.sectionId,
          statementText: c.statementText,
          recommendationSummary: c.recommendationSummary,
          originalScaleLabel: c.originalScaleLabel,
          evidenceQualityLabel: c.evidenceQualityLabel,
          strengthLabel: c.strengthLabel,
          sortOrder: c.sortOrder,
          links: c.links.map((lk) => ({
            linkId: lk.linkId,
            sourceId: lk.sourceId,
            sourceTitle: lk.sourceTitle,
            sourceInstitution: lk.sourceInstitution,
            sourceVersionLabel: lk.sourceVersionLabel ?? null,
            sourcePublicationYear: lk.sourcePublicationYear ?? null,
            sourceUrl: lk.sourceUrl,
            doi: lk.doi,
            pmid: lk.pmid,
            verificationStatus: lk.verificationStatus,
            lastVerifiedAt: lk.lastVerifiedAt,
            retractionNote: lk.retractionNote ?? null,
            hasPosteriorUpdateAlert: Boolean(lk.hasPosteriorUpdateAlert),
            abntCitation: lk.abntCitation,
            vancouverCitation: lk.vancouverCitation,
            precision: lk.precision,
            locationSummary: lk.locationSummary,
            deepLinkUrl: lk.deepLinkUrl,
            locatorInstructions: lk.locatorInstructions,
            excerptNote: lk.excerptNote,
          })),
          brazilianApplicability: claimApp
            ? {
                id: claimApp.id,
                claimId: claimApp.claimId,
                alignmentStatus: claimApp.alignmentStatus,
                internationalEvidenceNote: claimApp.internationalEvidenceNote,
                internationalRecommendationNote:
                  claimApp.internationalRecommendationNote,
                brazilianSocietyNote: claimApp.brazilianSocietyNote,
                msProtocolNote: claimApp.msProtocolNote,
                anvisaRegulatoryStatus: claimApp.anvisaRegulatoryStatus,
                susIncorporationStatus: claimApp.susIncorporationStatus,
                susAvailabilityNote: claimApp.susAvailabilityNote,
                divergenceSummary: claimApp.divergenceSummary,
                nationalSourceTitle: claimApp.nationalSourceTitle ?? null,
                nationalSourceInstitution:
                  claimApp.nationalSourceInstitution ?? null,
                nationalSourceVersion: claimApp.nationalSourceVersion ?? null,
                nationalSourceUrl: claimApp.nationalSourceUrl ?? null,
                lastVerifiedAt: claimApp.lastVerifiedAt,
              }
            : null,
        };
      }),
      brazilianApplicability: evidenceBundle.applicability
        .filter((a) => !a.claimId)
        .map((a) => ({
          id: a.id,
          claimId: null,
          alignmentStatus: a.alignmentStatus,
          internationalEvidenceNote: a.internationalEvidenceNote,
          internationalRecommendationNote: a.internationalRecommendationNote,
          brazilianSocietyNote: a.brazilianSocietyNote,
          msProtocolNote: a.msProtocolNote,
          anvisaRegulatoryStatus: a.anvisaRegulatoryStatus,
          susIncorporationStatus: a.susIncorporationStatus,
          susAvailabilityNote: a.susAvailabilityNote,
          divergenceSummary: a.divergenceSummary,
          nationalSourceTitle: a.nationalSourceTitle ?? null,
          nationalSourceInstitution: a.nationalSourceInstitution ?? null,
          nationalSourceVersion: a.nationalSourceVersion ?? null,
          nationalSourceUrl: a.nationalSourceUrl ?? null,
          lastVerifiedAt: a.lastVerifiedAt,
        })),
      algorithms: evidenceBundle.algorithms.map((alg) => ({
        id: alg.id,
        title: alg.title,
        description: alg.description,
        originType: alg.originType,
        sourceTitle: alg.sourceTitle,
        sourceInstitution: alg.sourceInstitution,
        sourceUrl: alg.sourceUrl,
        sourceLocationNote: alg.sourceLocationNote,
        versionLabel: alg.versionLabel,
        publishedDate: alg.publishedDate,
        lastVerifiedAt: alg.lastVerifiedAt,
        licenseNote: alg.licenseNote,
        allowDownloadPrint: alg.allowDownloadPrint,
        externalUrl: alg.externalUrl,
        diagramDefinition: alg.diagramDefinition,
      })),
    },
    resolvedReferences: {
      sourceIds: detail.linkedSources.map((s) => s.sourceId),
    },
  };

  const parsed = parseDiseasePublishedSnapshot(
    rawSnapshotCandidate,
    detail.disease.id,
  );

  const sections: readonly ChapterSectionItem[] = parsed?.sections ?? [];
  const therapeuticLinesParsed: readonly ChapterTherapeuticLineItem[] =
    parsed?.therapeuticLines ?? [];
  const references: readonly ChapterReferenceItem[] =
    parsed?.embeddedReferences ?? [];

  return {
    editorialStatus: detail.disease.editorialStatus,
    reviewDecision: detail.disease.reviewDecision,
    chapter: {
      diseaseId: detail.disease.id,
      slug: detail.disease.slug,
      specialty: {
        id: detail.disease.specialtyId,
        slug: detail.disease.specialtySlug,
        name: detail.disease.specialtyName,
      },
      parentChapter: parentCandidate
        ? { slug: parentCandidate.slug, name: parentCandidate.name }
        : null,
      visibility: detail.disease.visibility,
      isDemoPlaceholder: false,
      versionNumber: detail.disease.currentVersion,
      versionChangeSummary: "Pré-visualização editorial (rascunho não publicado)",
      publishedAt: detail.disease.updatedAt,
      lastReviewedAt: detail.disease.lastReviewedAt,
      snapshotCapturedAt: nowIso,
      name: detail.disease.name,
      summary: detail.disease.summary,
      synonyms: detail.disease.synonyms,
      icd10Codes: detail.disease.icd10Codes,
      sections,
      therapeuticLines: therapeuticLinesParsed,
      references,
      claims: parsed?.claims ?? [],
      brazilianApplicability: parsed?.brazilianApplicability ?? [],
      algorithms: parsed?.algorithms ?? [],
      referencesLoadFailed: false,
      versionHistory: detail.versions.map((v) => ({
        versionNumber: v.versionNumber,
        changeSummary: v.changeSummary,
        publishedAt: v.publishedAt,
        isRestoration: v.restoredFromVersionId !== null,
      })),
    },
  };
}
