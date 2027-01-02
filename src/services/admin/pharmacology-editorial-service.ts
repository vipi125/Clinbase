import crypto from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { AuthenticatedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import {
  diseases,
  medicationDosages,
  medicationInteractions,
  medications,
  medicationSusStatus,
  specialties,
} from "@/db/schema/clinical";
import {
  auditLogs,
  contentSources,
  contentVersions,
  sources,
  type PublishedSnapshotPayload,
} from "@/db/schema/governance";
import {
  activeIngredients,
  anvisaRegulatoryProducts,
  diseaseActiveIngredientLinks,
  pharmacologyIngestionRuns,
  type PharmacologyRegulatoryHistoryEntry,
} from "@/db/schema/pharmacology";
import { buildPharmacologicalComposition } from "@/services/pharmacology/interaction-matcher";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  REVIEWER_ROLES,
  resolveAdminRuntimeEnv,
} from "./guard";
import {
  classifyInteractionForEditorialReview,
  dosageReviewRequestSchema,
  evaluateMonographEditorialReadiness,
  interactionReviewRequestSchema,
  monographWorkflowRequestSchema,
  quarantineResolveRequestSchema,
  validatePrimarySourceForDosageOrInteraction,
  validateQuarantineResolutionInput,
  type InteractionEditorialCategory,
  type MonographIntegrityEvaluation,
} from "./pharmacology-editorial-rules";

// ============================================================================
// Tipos públicos do painel editorial de Farmacologia e Quarentena (Etapa 13)
// ============================================================================

export interface PharmacologyEditorialOverviewMetrics {
  readonly totalMonographs: number;
  readonly draftMonographs: number;
  readonly inReviewMonographs: number;
  readonly changesRequestedMonographs: number;
  readonly approvedMonographs: number;
  readonly publishedMonographs: number;
  readonly rejectedMonographs: number;
  readonly pendingDosages: number;
  readonly f07UnlinkedDosages: number;
  readonly pendingInteractions: number;
  readonly incompleteSourcesCount: number;
  readonly quarantinedCount: number;
  readonly criticalSafetyPendingsCount: number;
}

export interface PharmacologyMonographListItem {
  readonly id: string;
  readonly slug: string;
  readonly genericName: string;
  readonly dcbName: string | null;
  readonly dcbCode: string | null;
  readonly pharmacologicalClass: string;
  readonly primarySpecialtySlugs: readonly string[];
  readonly editorialStatus: "draft" | "in_review" | "published" | "archived";
  readonly monographWorkflowStage: string;
  readonly visibility: "public_selected" | "authenticated_only";
  readonly currentVersion: number;
  readonly publishedVersionId: string | null;
  readonly lastReviewedAt: string | null;
  readonly lastReviewedBy: string | null;
  readonly updatedAt: string;
  readonly activeIngredientId: string | null;
  readonly activeIngredientName: string | null;
  readonly identityClassification: string | null;
  readonly dosagesTotal: number;
  readonly dosagesPendingCount: number;
  readonly dosagesMissingSourceCount: number;
  readonly interactionsTotal: number;
  readonly interactionsPendingCount: number;
  readonly linkedChaptersCount: number;
  readonly validSourcesCount: number;
  readonly criticalBlockersCount: number;
  readonly hasPending: boolean;
}

export interface PharmacologyDosageEditorialItem {
  readonly id: string;
  readonly medicationId: string;
  readonly medicationSlug: string;
  readonly medicationName: string;
  readonly dedupKey: string | null;
  readonly schemeTitle: string | null;
  readonly indicationContext: string;
  readonly population: string;
  readonly route: string;
  readonly dosePerAdministration: string | null;
  readonly dailyDose: string | null;
  readonly weightBasedDose: string | null;
  readonly maxDose: string | null;
  readonly startingDose: string | null;
  readonly maintenanceDose: string | null;
  readonly targetDose: string | null;
  readonly frequency: string;
  readonly duration: string | null;
  readonly careSetting: string | null;
  readonly notes: string | null;
  readonly clinicalReviewStatus: string;
  readonly sourceId: string | null;
  readonly sourceTitle: string | null;
  readonly sourceInstitution: string | null;
  readonly sourceType: string | null;
  readonly sourceUrl: string | null;
  readonly sourceDoi: string | null;
  readonly sourceLocation: string | null;
  readonly previousSourceId: string | null;
  readonly previousSourceTitle: string | null;
  readonly previousSourceLocation: string | null;
  readonly pendingJustification: string | null;
  readonly isF07Pending: boolean;
}

export interface PharmacologyInteractionEditorialItem {
  readonly id: string;
  readonly dedupKey: string | null;
  readonly medicationAId: string;
  readonly medicationASlug: string;
  readonly medicationAName: string;
  readonly medicationBId: string | null;
  readonly activeIngredientAId: string | null;
  readonly activeIngredientBId: string | null;
  readonly activeIngredientBName: string | null;
  readonly interactingSubstanceName: string;
  readonly severity: string;
  readonly evidenceLevel: string;
  readonly mechanism: string | null;
  readonly clinicalEffect: string;
  readonly management: string;
  readonly populationContext: string | null;
  readonly sourceId: string | null;
  readonly sourceTitle: string | null;
  readonly sourceCitation: string | null;
  readonly sourceLocation: string | null;
  readonly editorialStatus: string;
  readonly updatedAt: string;
  readonly category: InteractionEditorialCategory;
  readonly categoryLabel: string;
  readonly isAceInhibitorArniWashoutRule: boolean;
  readonly hasPending: boolean;
}

export interface PharmacologySourceOption {
  readonly id: string;
  readonly title: string;
  readonly institution: string;
  readonly sourceType: string;
  readonly publicationYear: number;
  readonly verificationStatus: string;
  readonly url: string | null;
  readonly doi: string | null;
  readonly pmid: string | null;
  readonly isActive: boolean;
  readonly isRename: boolean;
}

export interface PharmacologyAuditLogEntry {
  readonly id: string;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string | null;
  readonly actorId: string | null;
  readonly createdAt: string;
  readonly metadata: Record<string, unknown>;
}

export interface PharmacologyEditorialDashboardFilters {
  readonly status?: string;
  readonly search?: string;
  readonly therapeuticClass?: string;
  readonly specialty?: string;
  readonly sourceId?: string;
  readonly hasPending?: "all" | "yes" | "no";
  readonly reviewedAfter?: string;
}

export interface PharmacologyEditorialDashboardData {
  readonly metrics: PharmacologyEditorialOverviewMetrics;
  readonly monographs: readonly PharmacologyMonographListItem[];
  readonly dosages: readonly PharmacologyDosageEditorialItem[];
  readonly interactions: readonly PharmacologyInteractionEditorialItem[];
  readonly sourcesCatalog: readonly PharmacologySourceOption[];
  readonly therapeuticClasses: readonly string[];
  readonly specialtySlugs: readonly string[];
  readonly recentAudit: readonly PharmacologyAuditLogEntry[];
}

export interface MonographPublishImpactPreview {
  readonly readiness: MonographIntegrityEvaluation;
  readonly previousVersion: number;
  readonly previousPublishedVersionId: string | null;
  readonly targetVisibility: "public_selected" | "authenticated_only";
  readonly willExposeMonographFields: readonly string[];
  readonly reviewedDosagesIncludedCount: number;
  readonly unreviewedDosagesExcludedCount: number;
  readonly publishedInteractionsIncludedCount: number;
  readonly unpublishedInteractionsExcludedCount: number;
  readonly verifiedSusIncludedCount: number;
  readonly pendingSusExcludedCount: number;
  readonly affectedChapters: readonly {
    readonly diseaseId: string;
    readonly diseaseName: string;
    readonly diseaseSlug: string;
    readonly specialtySlug: string;
    readonly specialtyName: string;
    readonly editorialStatus: string;
    readonly roleSummary: string;
  }[];
  readonly linkedSourceIds: readonly string[];
}

export interface PharmacologyMonographDetailData {
  readonly monograph: {
    readonly id: string;
    readonly slug: string;
    readonly genericName: string;
    readonly dcbName: string | null;
    readonly dcbCode: string | null;
    readonly pharmacologicalClass: string;
    readonly mechanismOfAction: string | null;
    readonly pharmacokinetics: string | null;
    readonly indications: string | null;
    readonly contraindications: string | null;
    readonly specialPrecautions: string | null;
    readonly adverseReactions: string | null;
    readonly renalAdjustment: string | null;
    readonly hepaticAdjustment: string | null;
    readonly pregnancyLactation: string | null;
    readonly pediatricUse: string | null;
    readonly geriatricUse: string | null;
    readonly specialSituations: string | null;
    readonly monitoring: string | null;
    readonly brazilianDivergenceSummary: string | null;
    readonly clinicalReferences: readonly {
      readonly sourceId?: string | null;
      readonly citation: string;
      readonly location?: string | null;
      readonly url?: string | null;
      readonly scope?: "brazilian" | "international" | "regulatory";
    }[];
    readonly primarySpecialtySlugs: readonly string[];
    readonly visibility: "public_selected" | "authenticated_only";
    readonly editorialStatus: "draft" | "in_review" | "published" | "archived";
    readonly monographWorkflowStage: string;
    readonly currentVersion: number;
    readonly publishedVersionId: string | null;
    readonly hasUnpublishedChanges: boolean;
    readonly lastReviewedAt: string | null;
    readonly lastReviewedBy: string | null;
    readonly updatedAt: string;
  };
  readonly activeIngredient: {
    readonly id: string;
    readonly slug: string;
    readonly displayName: string;
    readonly dcbName: string | null;
    readonly dcbCode: string | null;
    readonly identityClassification: string;
    readonly identityVerificationMethod: string | null;
    readonly identitySourceVersion: string | null;
    readonly matchConfidence: string;
    readonly clinicalReviewStatus: string;
    readonly isHighRiskMedication: boolean;
    readonly highRiskCategory: string | null;
  } | null;
  readonly linkedSources: readonly PharmacologySourceOption[];
  readonly dosages: readonly PharmacologyDosageEditorialItem[];
  readonly interactions: readonly PharmacologyInteractionEditorialItem[];
  readonly susStatus: readonly {
    readonly id: string;
    readonly susComponent: string;
    readonly coveredIndication: string | null;
    readonly verificationStatus: string;
    readonly pcdtReference: string | null;
    readonly sourceCitation: string | null;
  }[];
  readonly impactPreview: MonographPublishImpactPreview;
  readonly versions: readonly {
    readonly id: string;
    readonly versionNumber: number;
    readonly changeSummary: string;
    readonly authoredBy: string;
    readonly reviewedBy: string;
    readonly publishedAt: string;
  }[];
  readonly auditHistory: readonly PharmacologyAuditLogEntry[];
  readonly sourcesCatalog: readonly PharmacologySourceOption[];
}

export interface QuarantineCandidateIngredient {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly identityClassification: string;
  readonly matchConfidence: string;
  readonly basisHint: string;
}

export interface QuarantineAuditItem {
  readonly id: string;
  readonly dedupKey: string;
  readonly commercialName: string;
  readonly holderName: string;
  readonly productType: string | null;
  readonly presentationRaw: string;
  readonly concentrationText: string | null;
  readonly pharmaceuticalForm: string | null;
  readonly anvisaRegistration9: string | null;
  readonly anvisaRegistration13: string | null;
  readonly ggremCode: string | null;
  readonly registrationStatus: string | null;
  readonly cmedCompetence: string | null;
  readonly activeIngredientId: string;
  readonly ingredientSlug: string;
  readonly ingredientDisplayName: string;
  readonly ingredientIdentityClassification: string;
  readonly matchConfidence: string;
  readonly quarantineStatus: "none" | "quarantined" | "resolved_confirmed" | "resolved_rejected";
  readonly quarantineReason: string | null;
  readonly quarantineAuditNote: string | null;
  readonly quarantinedAt: string | null;
  readonly quarantineResolvedAt: string | null;
  readonly quarantineResolvedBy: string | null;
  readonly updatedAt: string;
  readonly isActive: boolean;
  readonly regulatoryHistory: readonly PharmacologyRegulatoryHistoryEntry[];
  readonly sourceProvenance: Record<string, unknown> | null;
  readonly candidateIngredients: readonly QuarantineCandidateIngredient[];
}

export interface QuarantineAuditListResult {
  readonly counts: {
    readonly quarantined: number;
    readonly resolvedConfirmed: number;
    readonly resolvedRejected: number;
    readonly totalMatching: number;
  };
  readonly items: readonly QuarantineAuditItem[];
  readonly recentRuns: readonly {
    readonly id: string;
    readonly sourceKey: string;
    readonly sourceName: string;
    readonly competenceLabel: string | null;
    readonly status: string;
    readonly rowsRead: number;
    readonly confirmedCount: number;
    readonly conflictingCount: number;
    readonly rejectedCount: number;
    readonly startedAt: string;
    readonly finishedAt: string | null;
  }[];
  readonly recentAudit: readonly PharmacologyAuditLogEntry[];
}

// ============================================================================
// Helpers internos
// ============================================================================

function assertEditorialActor(actor: AuthenticatedActorContext): void {
  if (!EDITORIAL_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN",
      "Permissão editorial insuficiente para acessar o painel farmacológico.",
    );
  }
}

function assertReviewerActor(actor: AuthenticatedActorContext): void {
  if (!REVIEWER_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN_REVIEWER_ONLY",
      "Apenas revisores clínicos ou administradores podem aprovar, rejeitar, publicar ou resolver quarentena.",
    );
  }
}

function normalizeToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function assertOptimisticTimestamp(
  expectedUpdatedAt: string | undefined,
  actualUpdatedAt: Date,
): void {
  if (!expectedUpdatedAt) return;
  const expectedMs = Date.parse(expectedUpdatedAt);
  if (Number.isNaN(expectedMs)) return;
  const actualMs = actualUpdatedAt.getTime();
  // Permite tolerância de 1000ms por precisão de serialização ISO vs PostgreSQL
  if (Math.abs(actualMs - expectedMs) > 1000) {
    throw new AdminServiceError(
      409,
      "CONCURRENCY_CONFLICT",
      "Este registro foi alterado por outra sessão editorial após o carregamento. Atualize a página e revise as mudanças antes de salvar novamente.",
    );
  }
}

function isRenameSourceRow(row: {
  readonly sourceType: string;
  readonly title: string;
  readonly institution: string;
}): boolean {
  return (
    row.sourceType === "rename" ||
    /\brename\b|relação nacional de medicamentos essenciais/i.test(row.title) ||
    /\brename\b/i.test(row.institution)
  );
}

// ============================================================================
// 1. Dashboard & Filtros — /admin/medicamentos
// ============================================================================

export async function getPharmacologyEditorialDashboard(
  actor: AuthenticatedActorContext,
  filters: PharmacologyEditorialDashboardFilters = {},
  options: RuntimeConnectionOptions = {},
): Promise<PharmacologyEditorialDashboardData> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const medRows = await tx
        .select({
          id: medications.id,
          slug: medications.slug,
          genericName: medications.genericName,
          dcbName: medications.dcbName,
          dcbCode: medications.dcbCode,
          pharmacologicalClass: medications.pharmacologicalClass,
          indications: medications.indications,
          contraindications: medications.contraindications,
          clinicalReferences: medications.clinicalReferences,
          primarySpecialtySlugs: medications.primarySpecialtySlugs,
          editorialStatus: medications.editorialStatus,
          monographWorkflowStage: medications.monographWorkflowStage,
          visibility: medications.visibility,
          currentVersion: medications.currentVersion,
          publishedVersionId: medications.publishedVersionId,
          lastReviewedAt: medications.lastReviewedAt,
          lastReviewedBy: medications.lastReviewedBy,
          updatedAt: medications.updatedAt,
          activeIngredientId: medications.activeIngredientId,
          aiDisplayName: activeIngredients.displayName,
          aiIdentityClassification: activeIngredients.identityClassification,
          aiMatchConfidence: activeIngredients.matchConfidence,
        })
        .from(medications)
        .leftJoin(
          activeIngredients,
          eq(medications.activeIngredientId, activeIngredients.id),
        )
        .orderBy(asc(medications.genericName));

      const dosageRows = await tx
        .select({
          id: medicationDosages.id,
          medicationId: medicationDosages.medicationId,
          medicationSlug: medications.slug,
          medicationName: medications.genericName,
          dedupKey: medicationDosages.dedupKey,
          schemeTitle: medicationDosages.schemeTitle,
          indicationContext: medicationDosages.indicationContext,
          population: medicationDosages.population,
          route: medicationDosages.route,
          dosePerAdministration: medicationDosages.dosePerAdministration,
          dailyDose: medicationDosages.dailyDose,
          weightBasedDose: medicationDosages.weightBasedDose,
          maxDose: medicationDosages.maxDose,
          startingDose: medicationDosages.startingDose,
          maintenanceDose: medicationDosages.maintenanceDose,
          targetDose: medicationDosages.targetDose,
          frequency: medicationDosages.frequency,
          duration: medicationDosages.duration,
          careSetting: medicationDosages.careSetting,
          notes: medicationDosages.notes,
          clinicalReviewStatus: medicationDosages.clinicalReviewStatus,
          sourceId: medicationDosages.sourceId,
          sourceLocation: medicationDosages.sourceLocation,
        })
        .from(medicationDosages)
        .innerJoin(
          medications,
          eq(medicationDosages.medicationId, medications.id),
        )
        .orderBy(asc(medications.genericName), asc(medicationDosages.sortOrder));

      const interactionRows = await tx
        .select({
          id: medicationInteractions.id,
          dedupKey: medicationInteractions.dedupKey,
          medicationAId: medicationInteractions.medicationAId,
          medicationASlug: medications.slug,
          medicationAName: medications.genericName,
          medicationBId: medicationInteractions.medicationBId,
          activeIngredientAId: medicationInteractions.activeIngredientAId,
          activeIngredientBId: medicationInteractions.activeIngredientBId,
          interactingSubstanceName:
            medicationInteractions.interactingSubstanceName,
          severity: medicationInteractions.severity,
          evidenceLevel: medicationInteractions.evidenceLevel,
          mechanism: medicationInteractions.mechanism,
          clinicalEffect: medicationInteractions.clinicalEffect,
          management: medicationInteractions.management,
          populationContext: medicationInteractions.populationContext,
          sourceId: medicationInteractions.sourceId,
          sourceCitation: medicationInteractions.sourceCitation,
          sourceLocation: medicationInteractions.sourceLocation,
          editorialStatus: medicationInteractions.editorialStatus,
          updatedAt: medicationInteractions.updatedAt,
        })
        .from(medicationInteractions)
        .innerJoin(
          medications,
          eq(medicationInteractions.medicationAId, medications.id),
        )
        .orderBy(asc(medications.genericName), asc(medicationInteractions.severity));

      const sourceRows = await tx
        .select({
          id: sources.id,
          title: sources.title,
          institution: sources.institution,
          sourceType: sources.sourceType,
          publicationYear: sources.publicationYear,
          verificationStatus: sources.verificationStatus,
          retractionNote: sources.retractionNote,
          url: sources.url,
          doi: sources.doi,
          pmid: sources.pmid,
          isActive: sources.isActive,
        })
        .from(sources)
        .orderBy(desc(sources.publicationYear), asc(sources.title))
        .limit(300);

      const chapterLinkRows = await tx
        .select({
          activeIngredientId: diseaseActiveIngredientLinks.activeIngredientId,
          count: sql<number>`count(*)::int`,
        })
        .from(diseaseActiveIngredientLinks)
        .groupBy(diseaseActiveIngredientLinks.activeIngredientId);

      const quarantineCountRows = await tx
        .select({
          count: sql<number>`count(*)::int`,
        })
        .from(anvisaRegulatoryProducts)
        .where(eq(anvisaRegulatoryProducts.quarantineStatus, "quarantined"));

      const auditRows = REVIEWER_ROLES.includes(actor.role)
        ? await tx
            .select({
              id: auditLogs.id,
              action: auditLogs.action,
              entityType: auditLogs.entityType,
              entityId: auditLogs.entityId,
              actorId: auditLogs.actorId,
              createdAt: auditLogs.createdAt,
              metadata: auditLogs.metadata,
            })
            .from(auditLogs)
            .where(
              inArray(auditLogs.entityType, [
                "medication",
                "medication_dosage",
                "medication_interaction",
                "anvisa_regulatory_product",
              ]),
            )
            .orderBy(desc(auditLogs.createdAt))
            .limit(40)
        : [];

      const f07AuditRows = REVIEWER_ROLES.includes(actor.role)
        ? await tx
            .select({
              entityId: auditLogs.entityId,
              metadata: auditLogs.metadata,
              createdAt: auditLogs.createdAt,
            })
            .from(auditLogs)
            .where(
              and(
                eq(auditLogs.entityType, "medication_dosage"),
                eq(
                  auditLogs.action,
                  "stage12ca_f07_invalid_dosage_source_unlinked",
                ),
              ),
            )
            .orderBy(desc(auditLogs.createdAt))
        : [];

      // Resolve partner active ingredient names for interactions
      const partnerIngIds = Array.from(
        new Set(
          interactionRows
            .map((r) => r.activeIngredientBId)
            .filter((v): v is string => Boolean(v)),
        ),
      );
      const partnerRows =
        partnerIngIds.length > 0
          ? await tx
              .select({
                id: activeIngredients.id,
                slug: activeIngredients.slug,
                displayName: activeIngredients.displayName,
              })
              .from(activeIngredients)
              .where(inArray(activeIngredients.id, partnerIngIds))
          : [];
      const partnerById = new Map(partnerRows.map((p) => [p.id, p]));

      const sourceById = new Map(sourceRows.map((s) => [s.id, s]));
      const chapterCountByAiId = new Map(
        chapterLinkRows.map((r) => [r.activeIngredientId, Number(r.count) || 0]),
      );

      const f07MetaByDosageId = new Map<
        string,
        {
          previousSourceId: string | null;
          previousSourceTitle: string | null;
          previousSourceLocation: string | null;
          reason: string | null;
        }
      >();
      for (const row of f07AuditRows) {
        if (!row.entityId || f07MetaByDosageId.has(row.entityId)) continue;
        const m = (row.metadata ?? {}) as Record<string, unknown>;
        f07MetaByDosageId.set(row.entityId, {
          previousSourceId:
            typeof m.previousSourceId === "string" ? m.previousSourceId : null,
          previousSourceTitle:
            typeof m.previousSourceTitle === "string"
              ? m.previousSourceTitle
              : null,
          previousSourceLocation:
            typeof m.previousSourceLocation === "string"
              ? m.previousSourceLocation
              : null,
          reason: typeof m.reason === "string" ? m.reason : null,
        });
      }

      // Map dosages
      const allDosages: PharmacologyDosageEditorialItem[] = dosageRows.map((d) => {
        const src = d.sourceId ? sourceById.get(d.sourceId) ?? null : null;
        const f07 = f07MetaByDosageId.get(d.id);
        const isF07Pending =
          d.sourceId === null ||
          Boolean(d.sourceLocation && /\[pendente/i.test(d.sourceLocation));

        return {
          id: d.id,
          medicationId: d.medicationId,
          medicationSlug: d.medicationSlug,
          medicationName: d.medicationName,
          dedupKey: d.dedupKey ?? null,
          schemeTitle: d.schemeTitle ?? null,
          indicationContext: d.indicationContext,
          population: d.population,
          route: d.route,
          dosePerAdministration: d.dosePerAdministration ?? null,
          dailyDose: d.dailyDose ?? null,
          weightBasedDose: d.weightBasedDose ?? null,
          maxDose: d.maxDose ?? null,
          startingDose: d.startingDose ?? null,
          maintenanceDose: d.maintenanceDose ?? null,
          targetDose: d.targetDose ?? null,
          frequency: d.frequency,
          duration: d.duration ?? null,
          careSetting: d.careSetting ?? null,
          notes: d.notes ?? null,
          clinicalReviewStatus: d.clinicalReviewStatus,
          sourceId: d.sourceId ?? null,
          sourceTitle: src?.title ?? null,
          sourceInstitution: src?.institution ?? null,
          sourceType: src?.sourceType ?? null,
          sourceUrl: src?.url ?? null,
          sourceDoi: src?.doi ?? null,
          sourceLocation: d.sourceLocation ?? null,
          previousSourceId: f07?.previousSourceId ?? null,
          previousSourceTitle: f07?.previousSourceTitle ?? null,
          previousSourceLocation: f07?.previousSourceLocation ?? null,
          pendingJustification:
            f07?.reason ??
            (isF07Pending
              ? "Vínculo de fonte primária pendente de conferência e validação humana."
              : null),
          isF07Pending,
        };
      });

      // Map interactions
      const allInteractions: PharmacologyInteractionEditorialItem[] =
        interactionRows.map((row) => {
          const src = row.sourceId ? sourceById.get(row.sourceId) ?? null : null;
          const partner = row.activeIngredientBId
            ? partnerById.get(row.activeIngredientBId) ?? null
            : null;
          const cls = classifyInteractionForEditorialReview({
            editorialStatus: row.editorialStatus,
            evidenceLevel: row.evidenceLevel,
            dedupKey: row.dedupKey ?? null,
            ingredientAName: row.medicationAName,
            ingredientASlug: row.medicationASlug,
            ingredientBName: partner?.displayName ?? null,
            ingredientBSlug: partner?.slug ?? null,
            activeIngredientBId: row.activeIngredientBId ?? null,
            interactingSubstanceName: row.interactingSubstanceName,
          });
          const hasPending =
            row.editorialStatus !== "published" ||
            row.sourceId === null ||
            !row.sourceLocation?.trim();

          return {
            id: row.id,
            dedupKey: row.dedupKey ?? null,
            medicationAId: row.medicationAId,
            medicationASlug: row.medicationASlug,
            medicationAName: row.medicationAName,
            medicationBId: row.medicationBId ?? null,
            activeIngredientAId: row.activeIngredientAId ?? null,
            activeIngredientBId: row.activeIngredientBId ?? null,
            activeIngredientBName: partner?.displayName ?? null,
            interactingSubstanceName: row.interactingSubstanceName,
            severity: row.severity,
            evidenceLevel: row.evidenceLevel,
            mechanism: row.mechanism ?? null,
            clinicalEffect: row.clinicalEffect,
            management: row.management,
            populationContext: row.populationContext ?? null,
            sourceId: row.sourceId ?? null,
            sourceTitle: src?.title ?? null,
            sourceCitation: row.sourceCitation ?? null,
            sourceLocation: row.sourceLocation ?? null,
            editorialStatus: row.editorialStatus,
            updatedAt: row.updatedAt.toISOString(),
            category: cls.category,
            categoryLabel: cls.categoryLabel,
            isAceInhibitorArniWashoutRule: cls.isAceInhibitorArniWashoutRule,
            hasPending,
          };
        });

      // Group child stats per medication
      const dosagesByMed = new Map<string, PharmacologyDosageEditorialItem[]>();
      for (const d of allDosages) {
        const list = dosagesByMed.get(d.medicationId) ?? [];
        list.push(d);
        dosagesByMed.set(d.medicationId, list);
      }

      const interactionsByMed = new Map<
        string,
        PharmacologyInteractionEditorialItem[]
      >();
      for (const inter of allInteractions) {
        const list = interactionsByMed.get(inter.medicationAId) ?? [];
        list.push(inter);
        interactionsByMed.set(inter.medicationAId, list);
      }

      // Map monographs with readiness
      const allMonographs: PharmacologyMonographListItem[] = medRows.map((m) => {
        const medDosages = dosagesByMed.get(m.id) ?? [];
        const medInteractions = interactionsByMed.get(m.id) ?? [];
        const refs = Array.isArray(m.clinicalReferences)
          ? m.clinicalReferences
          : [];
        const linkedSourceIds = Array.from(
          new Set(
            refs
              .map((r) => r.sourceId)
              .filter((id): id is string => typeof id === "string" && id.length > 0),
          ),
        );
        let validSourcesCount = 0;
        let retractedOrSuperseded = 0;
        for (const sid of linkedSourceIds) {
          const s = sourceById.get(sid);
          if (!s) continue;
          if (
            !s.isActive ||
            s.verificationStatus === "retracted" ||
            s.verificationStatus === "superseded" ||
            Boolean(s.retractionNote?.trim())
          ) {
            retractedOrSuperseded += 1;
          } else {
            validSourcesCount += 1;
          }
        }

        const dosagesReviewedCount = medDosages.filter(
          (d) => d.clinicalReviewStatus === "clinically_reviewed",
        ).length;
        const dosagesMissingSourceCount = medDosages.filter(
          (d) => d.isF07Pending,
        ).length;
        const interactionsPublishedCount = medInteractions.filter(
          (i) => i.editorialStatus === "published",
        ).length;

        const readiness = evaluateMonographEditorialReadiness({
          genericName: m.genericName,
          pharmacologicalClass: m.pharmacologicalClass,
          indications: m.indications,
          contraindications: m.contraindications,
          monographWorkflowStage: m.monographWorkflowStage,
          activeIngredientIdentityClassification:
            m.aiIdentityClassification ?? null,
          activeIngredientMatchConfidence: m.aiMatchConfidence ?? null,
          validLinkedSourcesCount: validSourcesCount,
          retractedOrSupersededSourcesCount: retractedOrSuperseded,
          dosagesTotal: medDosages.length,
          dosagesReviewedCount,
          dosagesMissingSourceCount,
          interactionsTotal: medInteractions.length,
          interactionsPublishedCount,
        });

        const dosagesPendingCount = medDosages.length - dosagesReviewedCount;
        const interactionsPendingCount =
          medInteractions.length - interactionsPublishedCount;
        const hasPending =
          m.editorialStatus !== "published" ||
          readiness.blockers.length > 0 ||
          dosagesPendingCount > 0 ||
          interactionsPendingCount > 0;

        return {
          id: m.id,
          slug: m.slug,
          genericName: m.genericName,
          dcbName: m.dcbName ?? null,
          dcbCode: m.dcbCode ?? null,
          pharmacologicalClass: m.pharmacologicalClass,
          primarySpecialtySlugs: Array.isArray(m.primarySpecialtySlugs)
            ? m.primarySpecialtySlugs
            : [],
          editorialStatus: m.editorialStatus,
          monographWorkflowStage: m.monographWorkflowStage,
          visibility: m.visibility,
          currentVersion: m.currentVersion,
          publishedVersionId: m.publishedVersionId ?? null,
          lastReviewedAt: m.lastReviewedAt
            ? m.lastReviewedAt.toISOString()
            : null,
          lastReviewedBy: m.lastReviewedBy ?? null,
          updatedAt: m.updatedAt.toISOString(),
          activeIngredientId: m.activeIngredientId ?? null,
          activeIngredientName: m.aiDisplayName ?? null,
          identityClassification: m.aiIdentityClassification ?? null,
          dosagesTotal: medDosages.length,
          dosagesPendingCount,
          dosagesMissingSourceCount,
          interactionsTotal: medInteractions.length,
          interactionsPendingCount,
          linkedChaptersCount: m.activeIngredientId
            ? chapterCountByAiId.get(m.activeIngredientId) ?? 0
            : 0,
          validSourcesCount,
          criticalBlockersCount: readiness.blockers.length,
          hasPending,
        };
      });

      // Global metrics (computed before user filters so KPI strip is always accurate)
      const quarantinedCount = Number(quarantineCountRows[0]?.count ?? 0);
      const f07UnlinkedDosages = allDosages.filter((d) => d.isF07Pending).length;
      const pendingDosages = allDosages.filter(
        (d) => d.clinicalReviewStatus !== "clinically_reviewed",
      ).length;
      const pendingInteractions = allInteractions.filter(
        (i) => i.editorialStatus !== "published",
      ).length;
      const monographsWithoutSources = allMonographs.filter(
        (m) => m.validSourcesCount === 0,
      ).length;
      const interactionsWithoutSource = allInteractions.filter(
        (i) => !i.sourceId,
      ).length;
      const incompleteSourcesCount =
        monographsWithoutSources + f07UnlinkedDosages + interactionsWithoutSource;
      const criticalSafetyPendingsCount =
        f07UnlinkedDosages +
        allInteractions.filter(
          (i) =>
            i.isAceInhibitorArniWashoutRule && i.editorialStatus !== "published",
        ).length +
        allMonographs.filter((m) => m.criticalBlockersCount > 0).length +
        (quarantinedCount > 0 ? 1 : 0);

      const metrics: PharmacologyEditorialOverviewMetrics = {
        totalMonographs: allMonographs.length,
        draftMonographs: allMonographs.filter(
          (m) =>
            m.editorialStatus === "draft" &&
            m.monographWorkflowStage === "draft",
        ).length,
        inReviewMonographs: allMonographs.filter(
          (m) =>
            m.editorialStatus === "in_review" &&
            m.monographWorkflowStage !== "approved",
        ).length,
        changesRequestedMonographs: allMonographs.filter(
          (m) => m.monographWorkflowStage === "changes_requested",
        ).length,
        approvedMonographs: allMonographs.filter(
          (m) => m.monographWorkflowStage === "approved",
        ).length,
        publishedMonographs: allMonographs.filter(
          (m) =>
            m.editorialStatus === "published" && m.publishedVersionId !== null,
        ).length,
        rejectedMonographs: allMonographs.filter(
          (m) =>
            m.editorialStatus === "archived" ||
            m.monographWorkflowStage === "superseded",
        ).length,
        pendingDosages,
        f07UnlinkedDosages,
        pendingInteractions,
        incompleteSourcesCount,
        quarantinedCount,
        criticalSafetyPendingsCount,
      };

      // Apply filters cleanly
      const searchNorm = filters.search ? normalizeToken(filters.search) : "";
      const reviewedAfterMs = filters.reviewedAfter
        ? Date.parse(filters.reviewedAfter)
        : NaN;

      const filteredMonographs = allMonographs.filter((m) => {
        if (filters.status && filters.status !== "all") {
          if (filters.status === "approved") {
            if (m.monographWorkflowStage !== "approved") return false;
          } else if (filters.status === "changes_requested") {
            if (m.monographWorkflowStage !== "changes_requested") return false;
          } else if (filters.status === "rejected") {
            if (
              m.editorialStatus !== "archived" &&
              m.monographWorkflowStage !== "superseded"
            ) {
              return false;
            }
          } else if (m.editorialStatus !== filters.status) {
            return false;
          }
        }
        if (searchNorm) {
          const hay = normalizeToken(
            `${m.genericName} ${m.slug} ${m.activeIngredientName ?? ""} ${m.pharmacologicalClass}`,
          );
          if (!hay.includes(searchNorm)) return false;
        }
        if (
          filters.therapeuticClass &&
          filters.therapeuticClass !== "all" &&
          m.pharmacologicalClass !== filters.therapeuticClass
        ) {
          return false;
        }
        if (
          filters.specialty &&
          filters.specialty !== "all" &&
          !m.primarySpecialtySlugs.includes(filters.specialty)
        ) {
          return false;
        }
        if (filters.hasPending === "yes" && !m.hasPending) return false;
        if (filters.hasPending === "no" && m.hasPending) return false;
        if (!Number.isNaN(reviewedAfterMs)) {
          if (!m.lastReviewedAt || Date.parse(m.lastReviewedAt) < reviewedAfterMs) {
            return false;
          }
        }
        return true;
      });

      const filteredDosages = allDosages.filter((d) => {
        if (searchNorm) {
          const hay = normalizeToken(
            `${d.medicationName} ${d.indicationContext} ${d.schemeTitle ?? ""} ${d.sourceTitle ?? ""}`,
          );
          if (!hay.includes(searchNorm)) return false;
        }
        if (filters.sourceId && filters.sourceId !== "all") {
          if (filters.sourceId === "missing" && d.sourceId !== null) return false;
          if (filters.sourceId !== "missing" && d.sourceId !== filters.sourceId) {
            return false;
          }
        }
        if (
          filters.hasPending === "yes" &&
          d.clinicalReviewStatus === "clinically_reviewed" &&
          !d.isF07Pending
        ) {
          return false;
        }
        if (
          filters.hasPending === "no" &&
          (d.clinicalReviewStatus !== "clinically_reviewed" || d.isF07Pending)
        ) {
          return false;
        }
        return true;
      });

      const filteredInteractions = allInteractions.filter((i) => {
        if (searchNorm) {
          const hay = normalizeToken(
            `${i.medicationAName} ${i.interactingSubstanceName} ${i.activeIngredientBName ?? ""} ${i.clinicalEffect}`,
          );
          if (!hay.includes(searchNorm)) return false;
        }
        if (filters.sourceId && filters.sourceId !== "all") {
          if (filters.sourceId === "missing" && i.sourceId !== null) return false;
          if (filters.sourceId !== "missing" && i.sourceId !== filters.sourceId) {
            return false;
          }
        }
        if (filters.hasPending === "yes" && !i.hasPending) return false;
        if (filters.hasPending === "no" && i.hasPending) return false;
        return true;
      });

      const sourcesCatalog: PharmacologySourceOption[] = sourceRows.map((s) => ({
        id: s.id,
        title: s.title,
        institution: s.institution,
        sourceType: s.sourceType,
        publicationYear: s.publicationYear,
        verificationStatus: s.verificationStatus,
        url: s.url ?? null,
        doi: s.doi ?? null,
        pmid: s.pmid ?? null,
        isActive: s.isActive,
        isRename: isRenameSourceRow(s),
      }));

      const therapeuticClasses = Array.from(
        new Set(allMonographs.map((m) => m.pharmacologicalClass).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b, "pt-BR"));

      const specialtySlugs = Array.from(
        new Set(allMonographs.flatMap((m) => m.primarySpecialtySlugs)),
      ).sort((a, b) => a.localeCompare(b, "pt-BR"));

      return {
        metrics,
        monographs: filteredMonographs,
        dosages: filteredDosages,
        interactions: filteredInteractions,
        sourcesCatalog,
        therapeuticClasses,
        specialtySlugs,
        recentAudit: auditRows.map((a) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          entityId: a.entityId ?? null,
          actorId: a.actorId ?? null,
          createdAt: a.createdAt.toISOString(),
          metadata: (a.metadata ?? {}) as Record<string, unknown>,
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

// ============================================================================
// 2. Detalhe de Monografia + Prévia de Impacto — /admin/medicamentos/[id]
// ============================================================================

export async function getPharmacologyMonographDetail(
  actor: AuthenticatedActorContext,
  medicationId: string,
  options: RuntimeConnectionOptions = {},
): Promise<PharmacologyMonographDetailData> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [med] = await tx
        .select()
        .from(medications)
        .where(eq(medications.id, medicationId))
        .limit(1);

      if (!med) {
        throw new AdminServiceError(
          404,
          "MEDICATION_NOT_FOUND",
          "Monografia farmacológica não encontrada.",
        );
      }

      const aiRows = med.activeIngredientId
        ? await tx
            .select()
            .from(activeIngredients)
            .where(eq(activeIngredients.id, med.activeIngredientId))
            .limit(1)
        : [];
      const dosageRows = await tx
        .select()
        .from(medicationDosages)
        .where(eq(medicationDosages.medicationId, med.id))
        .orderBy(asc(medicationDosages.sortOrder));
      const interactionRows = await tx
        .select()
        .from(medicationInteractions)
        .where(eq(medicationInteractions.medicationAId, med.id))
        .orderBy(asc(medicationInteractions.severity));
      const susRows = await tx
        .select()
        .from(medicationSusStatus)
        .where(eq(medicationSusStatus.medicationId, med.id));
      const versionRows = await tx
        .select({
          id: contentVersions.id,
          versionNumber: contentVersions.versionNumber,
          changeSummary: contentVersions.changeSummary,
          authoredBy: contentVersions.authoredBy,
          reviewedBy: contentVersions.reviewedBy,
          publishedAt: contentVersions.publishedAt,
        })
        .from(contentVersions)
        .where(
          and(
            eq(contentVersions.entityType, "medication"),
            eq(contentVersions.entityId, med.id),
          ),
        )
        .orderBy(desc(contentVersions.versionNumber));
      const contentSourceRows = await tx
        .select({ sourceId: contentSources.sourceId })
        .from(contentSources)
        .where(
          and(
            eq(contentSources.entityType, "medication"),
            eq(contentSources.entityId, med.id),
          ),
        );
      const allSourcesRows = await tx
        .select({
          id: sources.id,
          title: sources.title,
          institution: sources.institution,
          sourceType: sources.sourceType,
          publicationYear: sources.publicationYear,
          verificationStatus: sources.verificationStatus,
          retractionNote: sources.retractionNote,
          url: sources.url,
          doi: sources.doi,
          pmid: sources.pmid,
          isActive: sources.isActive,
        })
        .from(sources)
        .orderBy(desc(sources.publicationYear), asc(sources.title))
        .limit(300);
      const chapterRows = med.activeIngredientId
        ? await tx
            .select({
              diseaseId: diseases.id,
              diseaseName: diseases.name,
              diseaseSlug: diseases.slug,
              specialtySlug: specialties.slug,
              specialtyName: specialties.name,
              editorialStatus: diseases.editorialStatus,
              roleSummary: diseaseActiveIngredientLinks.roleSummary,
            })
            .from(diseaseActiveIngredientLinks)
            .innerJoin(
              diseases,
              eq(diseaseActiveIngredientLinks.diseaseId, diseases.id),
            )
            .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
            .where(
              eq(
                diseaseActiveIngredientLinks.activeIngredientId,
                med.activeIngredientId,
              ),
            )
        : [];
      const auditRows = REVIEWER_ROLES.includes(actor.role)
        ? await tx
            .select({
              id: auditLogs.id,
              action: auditLogs.action,
              entityType: auditLogs.entityType,
              entityId: auditLogs.entityId,
              actorId: auditLogs.actorId,
              createdAt: auditLogs.createdAt,
              metadata: auditLogs.metadata,
            })
            .from(auditLogs)
            .where(
              or(
                and(
                  eq(auditLogs.entityType, "medication"),
                  eq(auditLogs.entityId, med.id),
                ),
                inArray(auditLogs.entityType, [
                  "medication_dosage",
                  "medication_interaction",
                ]),
              ),
            )
            .orderBy(desc(auditLogs.createdAt))
            .limit(60)
        : [];

      const sourceById = new Map(allSourcesRows.map((s) => [s.id, s]));
      const refs = Array.isArray(med.clinicalReferences)
        ? med.clinicalReferences
        : [];
      const linkedSourceIds = Array.from(
        new Set([
          ...refs
            .map((r) => r.sourceId)
            .filter((v): v is string => typeof v === "string" && v.length > 0),
          ...contentSourceRows.map((c) => c.sourceId),
        ]),
      );

      let validLinkedSourcesCount = 0;
      let retractedOrSupersededSourcesCount = 0;
      const linkedSources: PharmacologySourceOption[] = [];
      for (const sid of linkedSourceIds) {
        const s = sourceById.get(sid);
        if (!s) continue;
        linkedSources.push({
          id: s.id,
          title: s.title,
          institution: s.institution,
          sourceType: s.sourceType,
          publicationYear: s.publicationYear,
          verificationStatus: s.verificationStatus,
          url: s.url ?? null,
          doi: s.doi ?? null,
          pmid: s.pmid ?? null,
          isActive: s.isActive,
          isRename: isRenameSourceRow(s),
        });
        if (
          !s.isActive ||
          s.verificationStatus === "retracted" ||
          s.verificationStatus === "superseded" ||
          Boolean(s.retractionNote?.trim())
        ) {
          retractedOrSupersededSourcesCount += 1;
        } else {
          validLinkedSourcesCount += 1;
        }
      }

      const dosageIdSet = new Set(dosageRows.map((d) => d.id));
      const interactionIdSet = new Set(interactionRows.map((i) => i.id));
      const relevantAudit = auditRows.filter(
        (a) =>
          a.entityId === med.id ||
          (a.entityType === "medication_dosage" &&
            a.entityId &&
            dosageIdSet.has(a.entityId)) ||
          (a.entityType === "medication_interaction" &&
            a.entityId &&
            interactionIdSet.has(a.entityId)),
      );

      const f07MetaByDosageId = new Map<
        string,
        {
          previousSourceId: string | null;
          previousSourceTitle: string | null;
          previousSourceLocation: string | null;
          reason: string | null;
        }
      >();
      for (const row of relevantAudit) {
        if (
          row.action !== "stage12ca_f07_invalid_dosage_source_unlinked" ||
          !row.entityId ||
          f07MetaByDosageId.has(row.entityId)
        ) {
          continue;
        }
        const m = (row.metadata ?? {}) as Record<string, unknown>;
        f07MetaByDosageId.set(row.entityId, {
          previousSourceId:
            typeof m.previousSourceId === "string" ? m.previousSourceId : null,
          previousSourceTitle:
            typeof m.previousSourceTitle === "string"
              ? m.previousSourceTitle
              : null,
          previousSourceLocation:
            typeof m.previousSourceLocation === "string"
              ? m.previousSourceLocation
              : null,
          reason: typeof m.reason === "string" ? m.reason : null,
        });
      }

      const mappedDosages: PharmacologyDosageEditorialItem[] = dosageRows.map(
        (d) => {
          const src = d.sourceId ? sourceById.get(d.sourceId) ?? null : null;
          const f07 = f07MetaByDosageId.get(d.id);
          const isF07Pending =
            d.sourceId === null ||
            Boolean(d.sourceLocation && /\[pendente/i.test(d.sourceLocation));
          return {
            id: d.id,
            medicationId: med.id,
            medicationSlug: med.slug,
            medicationName: med.genericName,
            dedupKey: d.dedupKey ?? null,
            schemeTitle: d.schemeTitle ?? null,
            indicationContext: d.indicationContext,
            population: d.population,
            route: d.route,
            dosePerAdministration: d.dosePerAdministration ?? null,
            dailyDose: d.dailyDose ?? null,
            weightBasedDose: d.weightBasedDose ?? null,
            maxDose: d.maxDose ?? null,
            startingDose: d.startingDose ?? null,
            maintenanceDose: d.maintenanceDose ?? null,
            targetDose: d.targetDose ?? null,
            frequency: d.frequency,
            duration: d.duration ?? null,
            careSetting: d.careSetting ?? null,
            notes: d.notes ?? null,
            clinicalReviewStatus: d.clinicalReviewStatus,
            sourceId: d.sourceId ?? null,
            sourceTitle: src?.title ?? null,
            sourceInstitution: src?.institution ?? null,
            sourceType: src?.sourceType ?? null,
            sourceUrl: src?.url ?? null,
            sourceDoi: src?.doi ?? null,
            sourceLocation: d.sourceLocation ?? null,
            previousSourceId: f07?.previousSourceId ?? null,
            previousSourceTitle: f07?.previousSourceTitle ?? null,
            previousSourceLocation: f07?.previousSourceLocation ?? null,
            pendingJustification: f07?.reason ?? null,
            isF07Pending,
          };
        },
      );

      const partnerIds = Array.from(
        new Set(
          interactionRows
            .map((r) => r.activeIngredientBId)
            .filter((v): v is string => Boolean(v)),
        ),
      );
      const partnerRows =
        partnerIds.length > 0
          ? await tx
              .select({
                id: activeIngredients.id,
                slug: activeIngredients.slug,
                displayName: activeIngredients.displayName,
              })
              .from(activeIngredients)
              .where(inArray(activeIngredients.id, partnerIds))
          : [];
      const partnerById = new Map(partnerRows.map((p) => [p.id, p]));

      const mappedInteractions: PharmacologyInteractionEditorialItem[] =
        interactionRows.map((row) => {
          const src = row.sourceId ? sourceById.get(row.sourceId) ?? null : null;
          const partner = row.activeIngredientBId
            ? partnerById.get(row.activeIngredientBId) ?? null
            : null;
          const cls = classifyInteractionForEditorialReview({
            editorialStatus: row.editorialStatus,
            evidenceLevel: row.evidenceLevel,
            dedupKey: row.dedupKey ?? null,
            ingredientAName: med.genericName,
            ingredientASlug: med.slug,
            ingredientBName: partner?.displayName ?? null,
            ingredientBSlug: partner?.slug ?? null,
            activeIngredientBId: row.activeIngredientBId ?? null,
            interactingSubstanceName: row.interactingSubstanceName,
          });
          return {
            id: row.id,
            dedupKey: row.dedupKey ?? null,
            medicationAId: med.id,
            medicationASlug: med.slug,
            medicationAName: med.genericName,
            medicationBId: row.medicationBId ?? null,
            activeIngredientAId: row.activeIngredientAId ?? null,
            activeIngredientBId: row.activeIngredientBId ?? null,
            activeIngredientBName: partner?.displayName ?? null,
            interactingSubstanceName: row.interactingSubstanceName,
            severity: row.severity,
            evidenceLevel: row.evidenceLevel,
            mechanism: row.mechanism ?? null,
            clinicalEffect: row.clinicalEffect,
            management: row.management,
            populationContext: row.populationContext ?? null,
            sourceId: row.sourceId ?? null,
            sourceTitle: src?.title ?? null,
            sourceCitation: row.sourceCitation ?? null,
            sourceLocation: row.sourceLocation ?? null,
            editorialStatus: row.editorialStatus,
            updatedAt: row.updatedAt.toISOString(),
            category: cls.category,
            categoryLabel: cls.categoryLabel,
            isAceInhibitorArniWashoutRule: cls.isAceInhibitorArniWashoutRule,
            hasPending:
              row.editorialStatus !== "published" ||
              row.sourceId === null ||
              !row.sourceLocation?.trim(),
          };
        });

      const ai = aiRows[0] ?? null;
      const reviewedDosagesCount = mappedDosages.filter(
        (d) => d.clinicalReviewStatus === "clinically_reviewed",
      ).length;
      const dosagesMissingSourceCount = mappedDosages.filter(
        (d) => d.isF07Pending,
      ).length;
      const publishedInteractionsCount = mappedInteractions.filter(
        (i) => i.editorialStatus === "published",
      ).length;
      const verifiedSusCount = susRows.filter(
        (s) => s.verificationStatus === "verified",
      ).length;

      const readiness = evaluateMonographEditorialReadiness({
        genericName: med.genericName,
        pharmacologicalClass: med.pharmacologicalClass,
        indications: med.indications,
        contraindications: med.contraindications,
        monographWorkflowStage: med.monographWorkflowStage,
        activeIngredientIdentityClassification:
          ai?.identityClassification ?? null,
        activeIngredientMatchConfidence: ai?.matchConfidence ?? null,
        validLinkedSourcesCount,
        retractedOrSupersededSourcesCount,
        dosagesTotal: mappedDosages.length,
        dosagesReviewedCount: reviewedDosagesCount,
        dosagesMissingSourceCount,
        interactionsTotal: mappedInteractions.length,
        interactionsPublishedCount: publishedInteractionsCount,
      });

      const populatedFields: string[] = [];
      if (med.mechanismOfAction?.trim()) populatedFields.push("Mecanismo de ação");
      if (med.pharmacokinetics?.trim()) populatedFields.push("Farmacocinética");
      if (med.indications?.trim()) populatedFields.push("Indicações");
      if (med.contraindications?.trim()) populatedFields.push("Contraindicações");
      if (med.specialPrecautions?.trim()) populatedFields.push("Advertências e precauções");
      if (med.adverseReactions?.trim()) populatedFields.push("Reações adversas");
      if (med.renalAdjustment?.trim()) populatedFields.push("Ajuste renal");
      if (med.hepaticAdjustment?.trim()) populatedFields.push("Ajuste hepático");
      if (med.pregnancyLactation?.trim()) populatedFields.push("Gestação e lactação");
      if (med.monitoring?.trim()) populatedFields.push("Monitoramento");

      return {
        monograph: {
          id: med.id,
          slug: med.slug,
          genericName: med.genericName,
          dcbName: med.dcbName ?? null,
          dcbCode: med.dcbCode ?? null,
          pharmacologicalClass: med.pharmacologicalClass,
          mechanismOfAction: med.mechanismOfAction ?? null,
          pharmacokinetics: med.pharmacokinetics ?? null,
          indications: med.indications ?? null,
          contraindications: med.contraindications ?? null,
          specialPrecautions: med.specialPrecautions ?? null,
          adverseReactions: med.adverseReactions ?? null,
          renalAdjustment: med.renalAdjustment ?? null,
          hepaticAdjustment: med.hepaticAdjustment ?? null,
          pregnancyLactation: med.pregnancyLactation ?? null,
          pediatricUse: med.pediatricUse ?? null,
          geriatricUse: med.geriatricUse ?? null,
          specialSituations: med.specialSituations ?? null,
          monitoring: med.monitoring ?? null,
          brazilianDivergenceSummary: med.brazilianDivergenceSummary ?? null,
          clinicalReferences: refs,
          primarySpecialtySlugs: Array.isArray(med.primarySpecialtySlugs)
            ? med.primarySpecialtySlugs
            : [],
          visibility: med.visibility,
          editorialStatus: med.editorialStatus,
          monographWorkflowStage: med.monographWorkflowStage,
          currentVersion: med.currentVersion,
          publishedVersionId: med.publishedVersionId ?? null,
          hasUnpublishedChanges: med.hasUnpublishedChanges,
          lastReviewedAt: med.lastReviewedAt
            ? med.lastReviewedAt.toISOString()
            : null,
          lastReviewedBy: med.lastReviewedBy ?? null,
          updatedAt: med.updatedAt.toISOString(),
        },
        activeIngredient: ai
          ? {
              id: ai.id,
              slug: ai.slug,
              displayName: ai.displayName,
              dcbName: ai.dcbName ?? null,
              dcbCode: ai.dcbCode ?? null,
              identityClassification: ai.identityClassification,
              identityVerificationMethod:
                ai.identityVerificationMethod ?? null,
              identitySourceVersion: ai.identitySourceVersion ?? null,
              matchConfidence: ai.matchConfidence,
              clinicalReviewStatus: ai.clinicalReviewStatus,
              isHighRiskMedication: ai.isHighRiskMedication,
              highRiskCategory: ai.highRiskCategory ?? null,
            }
          : null,
        linkedSources,
        dosages: mappedDosages,
        interactions: mappedInteractions,
        susStatus: susRows.map((s) => ({
          id: s.id,
          susComponent: s.accessComponent,
          coveredIndication: s.coveredIndication ?? null,
          verificationStatus: s.verificationStatus,
          pcdtReference: s.pcdtReferenceName ?? null,
          sourceCitation: s.sourceCitation ?? null,
        })),
        impactPreview: {
          readiness,
          previousVersion: med.currentVersion,
          previousPublishedVersionId: med.publishedVersionId ?? null,
          targetVisibility: med.visibility,
          willExposeMonographFields: populatedFields,
          reviewedDosagesIncludedCount: reviewedDosagesCount,
          unreviewedDosagesExcludedCount:
            mappedDosages.length - reviewedDosagesCount,
          publishedInteractionsIncludedCount: publishedInteractionsCount,
          unpublishedInteractionsExcludedCount:
            mappedInteractions.length - publishedInteractionsCount,
          verifiedSusIncludedCount: verifiedSusCount,
          pendingSusExcludedCount: susRows.length - verifiedSusCount,
          affectedChapters: chapterRows,
          linkedSourceIds,
        },
        versions: versionRows.map((v) => ({
          id: v.id,
          versionNumber: v.versionNumber,
          changeSummary: v.changeSummary,
          authoredBy: v.authoredBy,
          reviewedBy: v.reviewedBy,
          publishedAt: v.publishedAt.toISOString(),
        })),
        auditHistory: relevantAudit.map((a) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          entityId: a.entityId ?? null,
          actorId: a.actorId ?? null,
          createdAt: a.createdAt.toISOString(),
          metadata: (a.metadata ?? {}) as Record<string, unknown>,
        })),
        sourcesCatalog: allSourcesRows.map((s) => ({
          id: s.id,
          title: s.title,
          institution: s.institution,
          sourceType: s.sourceType,
          publicationYear: s.publicationYear,
          verificationStatus: s.verificationStatus,
          url: s.url ?? null,
          doi: s.doi ?? null,
          pmid: s.pmid ?? null,
          isActive: s.isActive,
          isRename: isRenameSourceRow(s),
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

// ============================================================================
// 3. Fluxo Editorial de Monografia (Aprovação distinta de Publicação + Snapshot)
// ============================================================================

export async function reviewPharmacologyMonograph(
  actor: AuthenticatedActorContext,
  medicationId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly medicationId: string;
  readonly editorialStatus: "draft" | "in_review" | "published" | "archived";
  readonly monographWorkflowStage: string;
  readonly currentVersion: number;
  readonly publishedVersionId: string | null;
  readonly reviewId: string;
  readonly updatedAt: string;
}> {
  assertEditorialActor(actor);
  const parsed = monographWorkflowRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Payload inválido para revisão de monografia.",
    );
  }
  const input = parsed.data;
  const reviewId = crypto.randomUUID();

  if (
    input.action === "approve" ||
    input.action === "request_changes" ||
    input.action === "reject" ||
    input.action === "publish"
  ) {
    assertReviewerActor(actor);
  }

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      // Lock exclusivo na linha da monografia para serializar alterações concorrentes
      const lockRes = await tx.execute(
        sql`SELECT id, updated_at FROM public.medications WHERE id = ${medicationId}::uuid FOR UPDATE`,
      );
      if (lockRes.rows.length === 0) {
        throw new AdminServiceError(
          404,
          "MEDICATION_NOT_FOUND",
          "Monografia farmacológica não encontrada.",
        );
      }

      const [med] = await tx
        .select()
        .from(medications)
        .where(eq(medications.id, medicationId))
        .limit(1);
      if (!med) {
        throw new AdminServiceError(
          404,
          "MEDICATION_NOT_FOUND",
          "Monografia farmacológica não encontrada.",
        );
      }

      assertOptimisticTimestamp(input.expectedUpdatedAt, med.updatedAt);

      const previousState = {
        editorialStatus: med.editorialStatus,
        monographWorkflowStage: med.monographWorkflowStage,
        visibility: med.visibility,
        currentVersion: med.currentVersion,
        publishedVersionId: med.publishedVersionId,
      };

      const refs = Array.isArray(med.clinicalReferences)
        ? med.clinicalReferences
        : [];
      const contentSourceRows = await tx
        .select({ sourceId: contentSources.sourceId })
        .from(contentSources)
        .where(
          and(
            eq(contentSources.entityType, "medication"),
            eq(contentSources.entityId, med.id),
          ),
        );
      const linkedSourceIds = Array.from(
        new Set([
          ...refs
            .map((r) => r.sourceId)
            .filter((v): v is string => typeof v === "string" && v.length > 0),
          ...contentSourceRows.map((c) => c.sourceId),
        ]),
      );

      const now = new Date();
      let nextEditorialStatus = med.editorialStatus;
      let nextWorkflowStage = med.monographWorkflowStage;
      let nextCurrentVersion = med.currentVersion;
      let nextPublishedVersionId = med.publishedVersionId;

      if (input.action === "save_draft") {
        if (
          actor.role === "editor" &&
          (med.publishedVersionId !== null || med.editorialStatus !== "draft")
        ) {
          throw new AdminServiceError(
            403,
            "EDITOR_DRAFT_ONLY",
            "Editores só podem salvar alterações em monografias em rascunho ainda não publicadas.",
          );
        }
        const f = input.draftFields ?? {};
        await tx
          .update(medications)
          .set({
            ...(f.pharmacologicalClass !== undefined
              ? { pharmacologicalClass: f.pharmacologicalClass }
              : {}),
            ...(f.mechanismOfAction !== undefined
              ? { mechanismOfAction: f.mechanismOfAction }
              : {}),
            ...(f.pharmacokinetics !== undefined
              ? { pharmacokinetics: f.pharmacokinetics }
              : {}),
            ...(f.indications !== undefined ? { indications: f.indications } : {}),
            ...(f.contraindications !== undefined
              ? { contraindications: f.contraindications }
              : {}),
            ...(f.specialPrecautions !== undefined
              ? { specialPrecautions: f.specialPrecautions }
              : {}),
            ...(f.adverseReactions !== undefined
              ? { adverseReactions: f.adverseReactions }
              : {}),
            ...(f.renalAdjustment !== undefined
              ? { renalAdjustment: f.renalAdjustment }
              : {}),
            ...(f.hepaticAdjustment !== undefined
              ? { hepaticAdjustment: f.hepaticAdjustment }
              : {}),
            ...(f.pregnancyLactation !== undefined
              ? { pregnancyLactation: f.pregnancyLactation }
              : {}),
            ...(f.pediatricUse !== undefined ? { pediatricUse: f.pediatricUse } : {}),
            ...(f.geriatricUse !== undefined ? { geriatricUse: f.geriatricUse } : {}),
            ...(f.specialSituations !== undefined
              ? { specialSituations: f.specialSituations }
              : {}),
            ...(f.monitoring !== undefined ? { monitoring: f.monitoring } : {}),
            ...(f.brazilianDivergenceSummary !== undefined
              ? { brazilianDivergenceSummary: f.brazilianDivergenceSummary }
              : {}),
            hasUnpublishedChanges: med.publishedVersionId !== null,
            updatedAt: now,
          })
          .where(eq(medications.id, med.id));
      } else if (input.action === "submit_review") {
        if (
          med.editorialStatus !== "draft" &&
          med.monographWorkflowStage !== "changes_requested"
        ) {
          throw new AdminServiceError(
            409,
            "INVALID_STATUS_TRANSITION",
            "Apenas monografias em rascunho ou devolvidas para correção podem ser enviadas para revisão.",
          );
        }
        nextEditorialStatus = "in_review";
        nextWorkflowStage = "in_review";
        await tx
          .update(medications)
          .set({
            editorialStatus: nextEditorialStatus,
            monographWorkflowStage: nextWorkflowStage,
            updatedAt: now,
          })
          .where(eq(medications.id, med.id));
      } else if (input.action === "request_changes") {
        if (!input.justification || input.justification.trim().length < 10) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Informe justificativa objetiva (mínimo 10 caracteres) ao devolver a monografia para correção.",
          );
        }
        nextEditorialStatus = "draft";
        nextWorkflowStage = "changes_requested";
        await tx
          .update(medications)
          .set({
            editorialStatus: nextEditorialStatus,
            monographWorkflowStage: nextWorkflowStage,
            lastReviewedAt: now,
            lastReviewedBy: actor.actorId,
            updatedAt: now,
          })
          .where(eq(medications.id, med.id));
      } else if (input.action === "reject") {
        if (!input.justification || input.justification.trim().length < 10) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Informe justificativa objetiva (mínimo 10 caracteres) ao rejeitar a monografia.",
          );
        }
        nextEditorialStatus = "archived";
        nextWorkflowStage = "superseded";
        await tx
          .update(medications)
          .set({
            editorialStatus: nextEditorialStatus,
            monographWorkflowStage: nextWorkflowStage,
            lastReviewedAt: now,
            lastReviewedBy: actor.actorId,
            updatedAt: now,
          })
          .where(eq(medications.id, med.id));
      } else if (input.action === "approve" || input.action === "publish") {
        const aiRows = med.activeIngredientId
          ? await tx
              .select({
                identityClassification:
                  activeIngredients.identityClassification,
                matchConfidence: activeIngredients.matchConfidence,
              })
              .from(activeIngredients)
              .where(eq(activeIngredients.id, med.activeIngredientId))
              .limit(1)
          : [];
        const sourceRows =
          linkedSourceIds.length > 0
            ? await tx
                .select({
                  id: sources.id,
                  isActive: sources.isActive,
                  verificationStatus: sources.verificationStatus,
                  retractionNote: sources.retractionNote,
                })
                .from(sources)
                .where(inArray(sources.id, linkedSourceIds))
            : [];
        const dosageRows = await tx
          .select()
          .from(medicationDosages)
          .where(eq(medicationDosages.medicationId, med.id));
        const interactionRows = await tx
          .select()
          .from(medicationInteractions)
          .where(eq(medicationInteractions.medicationAId, med.id));
        const susRows = await tx
          .select()
          .from(medicationSusStatus)
          .where(eq(medicationSusStatus.medicationId, med.id));

        let validLinkedSourcesCount = 0;
        let retractedOrSupersededSourcesCount = 0;
        for (const s of sourceRows) {
          if (
            !s.isActive ||
            s.verificationStatus === "retracted" ||
            s.verificationStatus === "superseded" ||
            Boolean(s.retractionNote?.trim())
          ) {
            retractedOrSupersededSourcesCount += 1;
          } else {
            validLinkedSourcesCount += 1;
          }
        }

        const ai = aiRows[0] ?? null;
        const readiness = evaluateMonographEditorialReadiness({
          genericName: med.genericName,
          pharmacologicalClass: med.pharmacologicalClass,
          indications: med.indications,
          contraindications: med.contraindications,
          monographWorkflowStage: med.monographWorkflowStage,
          activeIngredientIdentityClassification:
            ai?.identityClassification ?? null,
          activeIngredientMatchConfidence: ai?.matchConfidence ?? null,
          validLinkedSourcesCount,
          retractedOrSupersededSourcesCount,
          dosagesTotal: dosageRows.length,
          dosagesReviewedCount: dosageRows.filter(
            (d) => d.clinicalReviewStatus === "clinically_reviewed",
          ).length,
          dosagesMissingSourceCount: dosageRows.filter((d) => d.sourceId === null)
            .length,
          interactionsTotal: interactionRows.length,
          interactionsPublishedCount: interactionRows.filter(
            (i) => i.editorialStatus === "published",
          ).length,
        });

        if (readiness.blockers.length > 0) {
          throw new AdminServiceError(
            422,
            "CRITICAL_PENDINGS_BLOCK_ACTION",
            `Pendências críticas impedem esta ação: ${readiness.blockers.map((b) => b.message).join(" ")}`,
          );
        }

        if (input.action === "approve") {
          if (!input.justification || input.justification.trim().length < 10) {
            throw new AdminServiceError(
              400,
              "JUSTIFICATION_REQUIRED",
              "Informe parecer/justificativa de aprovação clínica (mínimo 10 caracteres).",
            );
          }
          nextEditorialStatus = "in_review";
          nextWorkflowStage = "approved";
          await tx
            .update(medications)
            .set({
              editorialStatus: nextEditorialStatus,
              monographWorkflowStage: nextWorkflowStage,
              lastReviewedAt: now,
              lastReviewedBy: actor.actorId,
              updatedAt: now,
            })
            .where(eq(medications.id, med.id));
        } else {
          // action === "publish": requer aprovação prévia distinta + snapshot imutável em content_versions
          if (med.monographWorkflowStage !== "approved") {
            throw new AdminServiceError(
              409,
              "APPROVAL_REQUIRED_BEFORE_PUBLISH",
              "Aprovação clínica e publicação são ações distintas: aprove a monografia antes de publicar a versão imutável.",
            );
          }
          const changeSummary =
            input.changeSummary?.trim() || input.justification?.trim() || "";
          if (changeSummary.length < 10) {
            throw new AdminServiceError(
              400,
              "CHANGE_SUMMARY_REQUIRED",
              "Informe o resumo de versão / justificativa de publicação (mínimo 10 caracteres).",
            );
          }

          const reviewedDosages = dosageRows.filter(
            (d) => d.clinicalReviewStatus === "clinically_reviewed",
          );
          const publishedInteractions = interactionRows.filter(
            (i) => i.editorialStatus === "published",
          );
          const verifiedSus = susRows.filter(
            (s) => s.verificationStatus === "verified",
          );

          const nextVersionNumber = med.currentVersion + 1;
          const snapshotPayload: PublishedSnapshotPayload = {
            schemaVersion: 1,
            entityType: "medication",
            entityId: med.id,
            capturedAt: now.toISOString(),
            data: {
              slug: med.slug,
              genericName: med.genericName,
              dcbName: med.dcbName,
              dcbCode: med.dcbCode,
              pharmacologicalClass: med.pharmacologicalClass,
              mechanismOfAction: med.mechanismOfAction,
              pharmacokinetics: med.pharmacokinetics,
              indications: med.indications,
              contraindications: med.contraindications,
              specialPrecautions: med.specialPrecautions,
              adverseReactions: med.adverseReactions,
              renalAdjustment: med.renalAdjustment,
              hepaticAdjustment: med.hepaticAdjustment,
              pregnancyLactation: med.pregnancyLactation,
              pediatricUse: med.pediatricUse,
              geriatricUse: med.geriatricUse,
              specialSituations: med.specialSituations,
              monitoring: med.monitoring,
              brazilianDivergenceSummary: med.brazilianDivergenceSummary,
              clinicalReferences: refs,
              reviewedDosages: reviewedDosages.map((d) => ({
                id: d.id,
                indicationContext: d.indicationContext,
                population: d.population,
                route: d.route,
                frequency: d.frequency,
                sourceId: d.sourceId,
                sourceLocation: d.sourceLocation,
              })),
              publishedInteractions: publishedInteractions.map((i) => ({
                id: i.id,
                interactingSubstanceName: i.interactingSubstanceName,
                severity: i.severity,
                management: i.management,
                sourceId: i.sourceId,
              })),
              verifiedSusStatus: verifiedSus.map((s) => ({
                id: s.id,
                susComponent: s.accessComponent,
                coveredIndication: s.coveredIndication,
              })),
            },
            resolvedReferences: {
              dosageIds: reviewedDosages.map((d) => d.id),
              sourceIds: linkedSourceIds,
            },
          };

          const [createdVersion] = await tx
            .insert(contentVersions)
            .values({
              entityType: "medication",
              entityId: med.id,
              versionNumber: nextVersionNumber,
              snapshotSchemaVersion: 1,
              publishedSnapshot: snapshotPayload,
              changeSummary,
              authoredBy: med.lastReviewedBy ?? actor.actorId,
              reviewedBy: actor.actorId,
              publishedAt: now,
            })
            .returning({ id: contentVersions.id });

          if (!createdVersion) {
            throw new AdminServiceError(
              500,
              "VERSION_CREATE_FAILED",
              "Falha ao gravar snapshot imutável em content_versions.",
            );
          }

          nextEditorialStatus = "published";
          nextWorkflowStage = "published";
          nextCurrentVersion = nextVersionNumber;
          nextPublishedVersionId = createdVersion.id;

          await tx
            .update(medications)
            .set({
              editorialStatus: nextEditorialStatus,
              monographWorkflowStage: nextWorkflowStage,
              visibility: input.visibility ?? med.visibility,
              currentVersion: nextCurrentVersion,
              publishedVersionId: nextPublishedVersionId,
              hasUnpublishedChanges: false,
              lastReviewedAt: now,
              lastReviewedBy: actor.actorId,
              updatedAt: now,
            })
            .where(eq(medications.id, med.id));
        }
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: `pharmacology_monograph_${input.action}`,
        entityType: "medication",
        entityId: med.id,
        metadata: {
          reviewId,
          actorRole: actor.role,
          medicationSlug: med.slug,
          previousState,
          newState: {
            editorialStatus: nextEditorialStatus,
            monographWorkflowStage: nextWorkflowStage,
            currentVersion: nextCurrentVersion,
            publishedVersionId: nextPublishedVersionId,
          },
          justification: input.justification ?? input.changeSummary ?? null,
          sourceIds: linkedSourceIds,
          recordedAtIso: now.toISOString(),
        },
      });

      return {
        medicationId: med.id,
        editorialStatus: nextEditorialStatus,
        monographWorkflowStage: nextWorkflowStage,
        currentVersion: nextCurrentVersion,
        publishedVersionId: nextPublishedVersionId,
        reviewId,
        updatedAt: now.toISOString(),
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

// ============================================================================
// 4. Revisão de Posologias e Vínculos de Fontes Primárias (F-07)
// ============================================================================

export async function reviewPharmacologyDosage(
  actor: AuthenticatedActorContext,
  dosageId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly dosageId: string;
  readonly clinicalReviewStatus: string;
  readonly sourceId: string | null;
  readonly sourceLocation: string | null;
  readonly reviewId: string;
}> {
  assertEditorialActor(actor);
  const parsed = dosageReviewRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Payload inválido para revisão de posologia.",
    );
  }
  const input = parsed.data;
  const reviewId = crypto.randomUUID();

  if (
    input.action === "confirm_source" ||
    input.action === "replace_source" ||
    input.action === "reject"
  ) {
    assertReviewerActor(actor);
  }

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const lockRes = await tx.execute(
        sql`SELECT id FROM public.medication_dosages WHERE id = ${dosageId}::uuid FOR UPDATE`,
      );
      if (lockRes.rows.length === 0) {
        throw new AdminServiceError(
          404,
          "DOSAGE_NOT_FOUND",
          "Esquema posológico não encontrado.",
        );
      }

      const [dosage] = await tx
        .select()
        .from(medicationDosages)
        .where(eq(medicationDosages.id, dosageId))
        .limit(1);
      if (!dosage) {
        throw new AdminServiceError(
          404,
          "DOSAGE_NOT_FOUND",
          "Esquema posológico não encontrado.",
        );
      }

      // Controle de concorrência otimista em tabela sem updated_at
      if (
        (input.expectedClinicalReviewStatus !== undefined &&
          input.expectedClinicalReviewStatus !== dosage.clinicalReviewStatus) ||
        (input.expectedSourceId !== undefined &&
          input.expectedSourceId !== dosage.sourceId)
      ) {
        throw new AdminServiceError(
          409,
          "CONCURRENCY_CONFLICT",
          "Este esquema posológico foi alterado por outra sessão editorial. Atualize os dados antes de salvar novamente.",
        );
      }

      const previousState = {
        clinicalReviewStatus: dosage.clinicalReviewStatus,
        sourceId: dosage.sourceId,
        sourceLocation: dosage.sourceLocation,
      };

      let nextStatus = dosage.clinicalReviewStatus;
      let nextSourceId = dosage.sourceId;
      let nextSourceLocation = dosage.sourceLocation;

      if (
        input.action === "confirm_source" ||
        input.action === "replace_source"
      ) {
        const targetSourceId = input.sourceId ?? dosage.sourceId;
        const [sourceRow] = targetSourceId
          ? await tx
              .select({
                id: sources.id,
                title: sources.title,
                institution: sources.institution,
                sourceType: sources.sourceType,
                verificationStatus: sources.verificationStatus,
                retractionNote: sources.retractionNote,
                isActive: sources.isActive,
                url: sources.url,
                doi: sources.doi,
                pmid: sources.pmid,
              })
              .from(sources)
              .where(eq(sources.id, targetSourceId))
              .limit(1)
          : [];

        const targetLocation =
          input.sourceLocation !== undefined
            ? input.sourceLocation
            : dosage.sourceLocation;

        const validation = validatePrimarySourceForDosageOrInteraction({
          source: sourceRow ?? null,
          sourceLocation: targetLocation,
          correspondenceConfirmed: input.correspondenceConfirmed,
          context: "dosage",
        });

        if (!validation.ok) {
          throw new AdminServiceError(
            422,
            validation.code ?? "INVALID_DOSAGE_SOURCE",
            validation.reason ?? "Fonte incompatível ou incompleta para validar posologia.",
          );
        }

        if (!input.justification || input.justification.trim().length < 10) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Registre a justificativa de conferência clínica da fonte (mínimo 10 caracteres).",
          );
        }

        nextSourceId = sourceRow!.id;
        nextSourceLocation = targetLocation!.trim();
        nextStatus =
          input.action === "confirm_source" || input.markAsReviewed === true
            ? "clinically_reviewed"
            : "draft_extracted";

        await tx
          .update(medicationDosages)
          .set({
            sourceId: nextSourceId,
            sourceLocation: nextSourceLocation,
            clinicalReviewStatus: nextStatus,
          })
          .where(eq(medicationDosages.id, dosage.id));
      } else if (input.action === "reject") {
        if (!input.justification || input.justification.trim().length < 10) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Informe justificativa objetiva (mínimo 10 caracteres) ao rejeitar a posologia.",
          );
        }
        nextStatus = "unreviewed";
        await tx
          .update(medicationDosages)
          .set({
            clinicalReviewStatus: nextStatus,
          })
          .where(eq(medicationDosages.id, dosage.id));
      } else if (input.action === "request_re_review") {
        if (!input.justification || input.justification.trim().length < 10) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Informe motivo para solicitar nova revisão da posologia (mínimo 10 caracteres).",
          );
        }
        nextStatus = "draft_extracted";
        await tx
          .update(medicationDosages)
          .set({
            clinicalReviewStatus: nextStatus,
          })
          .where(eq(medicationDosages.id, dosage.id));
      } else {
        // keep_pending — preserva pendência sem mascarar nem atribuir fonte indevida
        if (!input.justification || input.justification.trim().length < 5) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Registre a justificativa para manter a pendência documental.",
          );
        }
      }

      const nowIso = new Date().toISOString();
      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: `pharmacology_dosage_${input.action}`,
        entityType: "medication_dosage",
        entityId: dosage.id,
        metadata: {
          reviewId,
          actorRole: actor.role,
          medicationId: dosage.medicationId,
          dedupKey: dosage.dedupKey,
          previousState,
          newState: {
            clinicalReviewStatus: nextStatus,
            sourceId: nextSourceId,
            sourceLocation: nextSourceLocation,
          },
          justification: input.justification ?? null,
          sourceId: nextSourceId,
          correspondenceConfirmed: Boolean(input.correspondenceConfirmed),
          recordedAtIso: nowIso,
        },
      });

      return {
        dosageId: dosage.id,
        clinicalReviewStatus: nextStatus,
        sourceId: nextSourceId,
        sourceLocation: nextSourceLocation,
        reviewId,
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

// ============================================================================
// 5. Revisão de Interações Medicamentosas (Integrada à Regra IECA + ARNI)
// ============================================================================

export async function reviewPharmacologyInteraction(
  actor: AuthenticatedActorContext,
  interactionId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly interactionId: string;
  readonly editorialStatus: string;
  readonly sourceId: string | null;
  readonly activeIngredientBId: string | null;
  readonly reviewId: string;
  readonly updatedAt: string;
}> {
  assertEditorialActor(actor);
  const parsed = interactionReviewRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ??
        "Payload inválido para revisão de interação medicamentosa.",
    );
  }
  const input = parsed.data;
  const reviewId = crypto.randomUUID();

  if (
    input.action === "approve" ||
    input.action === "request_changes" ||
    input.action === "reject" ||
    input.action === "publish"
  ) {
    assertReviewerActor(actor);
  }

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const lockRes = await tx.execute(
        sql`SELECT id, updated_at FROM public.medication_interactions WHERE id = ${interactionId}::uuid FOR UPDATE`,
      );
      if (lockRes.rows.length === 0) {
        throw new AdminServiceError(
          404,
          "INTERACTION_NOT_FOUND",
          "Interação medicamentosa não encontrada.",
        );
      }

      const [inter] = await tx
        .select()
        .from(medicationInteractions)
        .where(eq(medicationInteractions.id, interactionId))
        .limit(1);
      if (!inter) {
        throw new AdminServiceError(
          404,
          "INTERACTION_NOT_FOUND",
          "Interação medicamentosa não encontrada.",
        );
      }

      assertOptimisticTimestamp(input.expectedUpdatedAt, inter.updatedAt);

      const [medA] = await tx
        .select({
          id: medications.id,
          slug: medications.slug,
          genericName: medications.genericName,
        })
        .from(medications)
        .where(eq(medications.id, inter.medicationAId))
        .limit(1);

      const cls = classifyInteractionForEditorialReview({
        editorialStatus: inter.editorialStatus,
        evidenceLevel: inter.evidenceLevel,
        dedupKey: inter.dedupKey ?? null,
        ingredientAName: medA?.genericName ?? "",
        ingredientASlug: medA?.slug ?? null,
        ingredientBName: null,
        ingredientBSlug: null,
        activeIngredientBId:
          input.activeIngredientBId !== undefined
            ? input.activeIngredientBId
            : inter.activeIngredientBId,
        interactingSubstanceName: inter.interactingSubstanceName,
      });

      const previousState = {
        editorialStatus: inter.editorialStatus,
        sourceId: inter.sourceId,
        sourceLocation: inter.sourceLocation,
        activeIngredientBId: inter.activeIngredientBId,
      };

      const now = new Date();
      let nextStatus = inter.editorialStatus;
      let nextSourceId =
        input.sourceId !== undefined ? input.sourceId : inter.sourceId;
      let nextSourceLocation =
        input.sourceLocation !== undefined
          ? input.sourceLocation
          : inter.sourceLocation;
      const nextPartnerBId =
        input.activeIngredientBId !== undefined
          ? input.activeIngredientBId
          : inter.activeIngredientBId;

      if (input.action === "save_association") {
        if (inter.editorialStatus === "published" && actor.role === "editor") {
          throw new AdminServiceError(
            403,
            "EDITOR_DRAFT_ONLY",
            "Editores não podem modificar interações já publicadas.",
          );
        }
        await tx
          .update(medicationInteractions)
          .set({
            activeIngredientBId: nextPartnerBId,
            sourceId: nextSourceId,
            sourceCitation:
              input.sourceCitation !== undefined
                ? input.sourceCitation
                : inter.sourceCitation,
            sourceLocation: nextSourceLocation,
            mechanism:
              input.mechanism !== undefined ? input.mechanism : inter.mechanism,
            management:
              input.management !== undefined
                ? input.management
                : inter.management,
            populationContext:
              input.populationContext !== undefined
                ? input.populationContext
                : inter.populationContext,
            updatedAt: now,
          })
          .where(eq(medicationInteractions.id, inter.id));
      } else if (input.action === "submit_review") {
        nextStatus = "in_review";
        await tx
          .update(medicationInteractions)
          .set({
            editorialStatus: nextStatus,
            updatedAt: now,
          })
          .where(eq(medicationInteractions.id, inter.id));
      } else if (
        input.action === "request_changes" ||
        input.action === "reject"
      ) {
        if (!input.justification || input.justification.trim().length < 10) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Informe justificativa objetiva (mínimo 10 caracteres) para esta decisão.",
          );
        }
        nextStatus = "draft";
        await tx
          .update(medicationInteractions)
          .set({
            editorialStatus: nextStatus,
            updatedAt: now,
          })
          .where(eq(medicationInteractions.id, inter.id));
      } else if (input.action === "approve" || input.action === "publish") {
        if (input.action === "publish" && inter.editorialStatus !== "approved") {
          throw new AdminServiceError(
            409,
            "APPROVAL_REQUIRED_BEFORE_PUBLISH",
            cls.isAceInhibitorArniWashoutRule
              ? "Regra crítica IECA + ARNI (washout 36h): exige aprovação clínica explícita em etapa anterior à publicação."
              : "Aprove a interação clinicamente antes de publicá-la.",
          );
        }

        const [sourceRow] = nextSourceId
          ? await tx
              .select({
                id: sources.id,
                title: sources.title,
                institution: sources.institution,
                sourceType: sources.sourceType,
                verificationStatus: sources.verificationStatus,
                retractionNote: sources.retractionNote,
                isActive: sources.isActive,
                url: sources.url,
                doi: sources.doi,
                pmid: sources.pmid,
              })
              .from(sources)
              .where(eq(sources.id, nextSourceId))
              .limit(1)
          : [];

        const validation = validatePrimarySourceForDosageOrInteraction({
          source: sourceRow ?? null,
          sourceLocation: nextSourceLocation,
          correspondenceConfirmed:
            input.action === "publish"
              ? true
              : input.correspondenceConfirmed,
          context: "interaction",
        });

        if (!validation.ok) {
          throw new AdminServiceError(
            422,
            validation.code ?? "INVALID_INTERACTION_SOURCE",
            cls.isAceInhibitorArniWashoutRule
              ? `Regra crítica IECA + ARNI (washout 36h) bloqueada: ${validation.reason}`
              : (validation.reason ?? "Fonte primária inválida para interação."),
          );
        }

        if (!input.justification || input.justification.trim().length < 10) {
          throw new AdminServiceError(
            400,
            "JUSTIFICATION_REQUIRED",
            "Informe justificativa clínica (mínimo 10 caracteres) para aprovar ou publicar a interação.",
          );
        }

        nextSourceId = sourceRow!.id;
        nextSourceLocation = nextSourceLocation!.trim();
        nextStatus = input.action === "approve" ? "approved" : "published";

        await tx
          .update(medicationInteractions)
          .set({
            editorialStatus: nextStatus,
            sourceId: nextSourceId,
            sourceLocation: nextSourceLocation,
            activeIngredientBId: nextPartnerBId,
            updatedAt: now,
          })
          .where(eq(medicationInteractions.id, inter.id));
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: `pharmacology_interaction_${input.action}`,
        entityType: "medication_interaction",
        entityId: inter.id,
        metadata: {
          reviewId,
          actorRole: actor.role,
          dedupKey: inter.dedupKey,
          isAceInhibitorArniWashoutRule: cls.isAceInhibitorArniWashoutRule,
          previousState,
          newState: {
            editorialStatus: nextStatus,
            sourceId: nextSourceId,
            sourceLocation: nextSourceLocation,
            activeIngredientBId: nextPartnerBId,
          },
          justification: input.justification ?? null,
          sourceId: nextSourceId,
          recordedAtIso: now.toISOString(),
        },
      });

      return {
        interactionId: inter.id,
        editorialStatus: nextStatus,
        sourceId: nextSourceId,
        activeIngredientBId: nextPartnerBId,
        reviewId,
        updatedAt: now.toISOString(),
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

// ============================================================================
// 6. Quarentena Farmacológica Auditável — /admin/sus
// ============================================================================

export async function listQuarantineAuditItems(
  actor: AuthenticatedActorContext,
  filters: {
    readonly status?: "quarantined" | "resolved_confirmed" | "resolved_rejected" | "all";
    readonly search?: string;
    readonly limit?: number;
  } = {},
  options: RuntimeConnectionOptions = {},
): Promise<QuarantineAuditListResult> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);
  const statusFilter = filters.status ?? "quarantined";
  const maxItems = Math.min(Math.max(filters.limit ?? 50, 1), 150);

  return withActorTransaction(
    actor,
    async (tx) => {
      const countRows = await tx
        .select({
          quarantineStatus: anvisaRegulatoryProducts.quarantineStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(anvisaRegulatoryProducts)
        .where(
          inArray(anvisaRegulatoryProducts.quarantineStatus, [
            "quarantined",
            "resolved_confirmed",
            "resolved_rejected",
          ]),
        )
        .groupBy(anvisaRegulatoryProducts.quarantineStatus);

      let quarantined = 0;
      let resolvedConfirmed = 0;
      let resolvedRejected = 0;
      for (const r of countRows) {
        if (r.quarantineStatus === "quarantined") quarantined = Number(r.count) || 0;
        if (r.quarantineStatus === "resolved_confirmed") {
          resolvedConfirmed = Number(r.count) || 0;
        }
        if (r.quarantineStatus === "resolved_rejected") {
          resolvedRejected = Number(r.count) || 0;
        }
      }

      const whereConds = [];
      if (statusFilter === "all") {
        whereConds.push(
          inArray(anvisaRegulatoryProducts.quarantineStatus, [
            "quarantined",
            "resolved_confirmed",
            "resolved_rejected",
          ]),
        );
      } else {
        whereConds.push(eq(anvisaRegulatoryProducts.quarantineStatus, statusFilter));
      }

      const trimmedSearch = filters.search?.trim();
      if (trimmedSearch) {
        const pattern = `%${trimmedSearch}%`;
        whereConds.push(
          or(
            ilike(anvisaRegulatoryProducts.commercialName, pattern),
            ilike(anvisaRegulatoryProducts.holderName, pattern),
            ilike(anvisaRegulatoryProducts.anvisaRegistration9, pattern),
            ilike(anvisaRegulatoryProducts.quarantineReason, pattern),
            ilike(activeIngredients.displayName, pattern),
          ),
        );
      }

      const rows = await tx
        .select({
          id: anvisaRegulatoryProducts.id,
          dedupKey: anvisaRegulatoryProducts.dedupKey,
          commercialName: anvisaRegulatoryProducts.commercialName,
          holderName: anvisaRegulatoryProducts.holderName,
          productType: anvisaRegulatoryProducts.productType,
          presentationRaw: anvisaRegulatoryProducts.presentationRaw,
          concentrationText: anvisaRegulatoryProducts.concentrationText,
          pharmaceuticalForm: anvisaRegulatoryProducts.pharmaceuticalForm,
          anvisaRegistration9: anvisaRegulatoryProducts.anvisaRegistration9,
          anvisaRegistration13: anvisaRegulatoryProducts.anvisaRegistration13,
          ggremCode: anvisaRegulatoryProducts.ggremCode,
          registrationStatus: anvisaRegulatoryProducts.registrationStatus,
          cmedCompetence: anvisaRegulatoryProducts.cmedCompetence,
          activeIngredientId: anvisaRegulatoryProducts.activeIngredientId,
          ingredientSlug: activeIngredients.slug,
          ingredientDisplayName: activeIngredients.displayName,
          ingredientIdentityClassification:
            activeIngredients.identityClassification,
          matchConfidence: anvisaRegulatoryProducts.matchConfidence,
          quarantineStatus: anvisaRegulatoryProducts.quarantineStatus,
          quarantineReason: anvisaRegulatoryProducts.quarantineReason,
          quarantineAuditNote: anvisaRegulatoryProducts.quarantineAuditNote,
          quarantinedAt: anvisaRegulatoryProducts.quarantinedAt,
          quarantineResolvedAt: anvisaRegulatoryProducts.quarantineResolvedAt,
          quarantineResolvedBy: anvisaRegulatoryProducts.quarantineResolvedBy,
          updatedAt: anvisaRegulatoryProducts.updatedAt,
          isActive: anvisaRegulatoryProducts.isActive,
          regulatoryHistory: anvisaRegulatoryProducts.regulatoryHistory,
          sourceProvenance: anvisaRegulatoryProducts.sourceProvenance,
        })
        .from(anvisaRegulatoryProducts)
        .innerJoin(
          activeIngredients,
          eq(anvisaRegulatoryProducts.activeIngredientId, activeIngredients.id),
        )
        .where(and(...whereConds))
        .orderBy(
          desc(anvisaRegulatoryProducts.quarantinedAt),
          asc(anvisaRegulatoryProducts.commercialName),
        )
        .limit(maxItems);

      const runsRows = await tx
        .select({
          id: pharmacologyIngestionRuns.id,
          sourceKey: pharmacologyIngestionRuns.sourceKey,
          sourceName: pharmacologyIngestionRuns.sourceName,
          competenceLabel: pharmacologyIngestionRuns.competenceLabel,
          status: pharmacologyIngestionRuns.status,
          rowsRead: pharmacologyIngestionRuns.rowsRead,
          confirmedCount: pharmacologyIngestionRuns.confirmedCount,
          conflictingCount: pharmacologyIngestionRuns.conflictingCount,
          rejectedCount: pharmacologyIngestionRuns.rejectedCount,
          startedAt: pharmacologyIngestionRuns.startedAt,
          finishedAt: pharmacologyIngestionRuns.finishedAt,
        })
        .from(pharmacologyIngestionRuns)
        .orderBy(desc(pharmacologyIngestionRuns.startedAt))
        .limit(8);

      const auditRows = REVIEWER_ROLES.includes(actor.role)
        ? await tx
            .select({
              id: auditLogs.id,
              action: auditLogs.action,
              entityType: auditLogs.entityType,
              entityId: auditLogs.entityId,
              actorId: auditLogs.actorId,
              createdAt: auditLogs.createdAt,
              metadata: auditLogs.metadata,
            })
            .from(auditLogs)
            .where(eq(auditLogs.entityType, "anvisa_regulatory_product"))
            .orderBy(desc(auditLogs.createdAt))
            .limit(25)
        : [];

      // Sugestoes puramente investigativas de possiveis ingredientes (via reg9 compartilhado ou radical molecular)
      // NUNCA funde nem confirma automaticamente.
      const reg9s = Array.from(
        new Set(
          rows
            .map((r) => r.anvisaRegistration9)
            .filter((v): v is string => Boolean(v)),
        ),
      );
      const siblingProducts =
        reg9s.length > 0
          ? await tx
              .select({
                anvisaRegistration9: anvisaRegulatoryProducts.anvisaRegistration9,
                activeIngredientId: anvisaRegulatoryProducts.activeIngredientId,
                slug: activeIngredients.slug,
                displayName: activeIngredients.displayName,
                identityClassification: activeIngredients.identityClassification,
                matchConfidence: activeIngredients.matchConfidence,
              })
              .from(anvisaRegulatoryProducts)
              .innerJoin(
                activeIngredients,
                eq(
                  anvisaRegulatoryProducts.activeIngredientId,
                  activeIngredients.id,
                ),
              )
              .where(
                inArray(anvisaRegulatoryProducts.anvisaRegistration9, reg9s),
              )
              .limit(200)
          : [];

      const candidatesByReg9 = new Map<string, QuarantineCandidateIngredient[]>();
      for (const s of siblingProducts) {
        if (!s.anvisaRegistration9) continue;
        const list = candidatesByReg9.get(s.anvisaRegistration9) ?? [];
        if (!list.some((c) => c.id === s.activeIngredientId)) {
          list.push({
            id: s.activeIngredientId,
            slug: s.slug,
            displayName: s.displayName,
            identityClassification: s.identityClassification,
            matchConfidence: s.matchConfidence,
            basisHint: `Compartilha registro ANVISA 9 dígitos (${s.anvisaRegistration9}) — conferir em bula oficial`,
          });
          candidatesByReg9.set(s.anvisaRegistration9, list);
        }
      }

      // Tambem adiciona candidatos por radical molecular (apenas para consulta humana)
      const activeIngSample = await tx
        .select({
          id: activeIngredients.id,
          slug: activeIngredients.slug,
          displayName: activeIngredients.displayName,
          identityClassification: activeIngredients.identityClassification,
          matchConfidence: activeIngredients.matchConfidence,
        })
        .from(activeIngredients)
        .where(eq(activeIngredients.isActive, true))
        .orderBy(asc(activeIngredients.displayName))
        .limit(300);

      const items: QuarantineAuditItem[] = rows.map((r) => {
        const candMap = new Map<string, QuarantineCandidateIngredient>();
        if (r.anvisaRegistration9) {
          for (const c of candidatesByReg9.get(r.anvisaRegistration9) ?? []) {
            if (c.id !== r.activeIngredientId) {
              candMap.set(c.id, c);
            }
          }
        }
        const comp = buildPharmacologicalComposition({
          displayName: r.ingredientDisplayName,
          ingredientSlug: r.ingredientSlug,
        });
        const firstMoiety = comp.activeMoieties[0];
        if (firstMoiety && firstMoiety.length >= 4 && candMap.size < 5) {
          for (const ing of activeIngSample) {
            if (ing.id === r.activeIngredientId || candMap.has(ing.id)) continue;
            if (normalizeToken(ing.displayName).includes(firstMoiety)) {
              candMap.set(ing.id, {
                id: ing.id,
                slug: ing.slug,
                displayName: ing.displayName,
                identityClassification: ing.identityClassification,
                matchConfidence: ing.matchConfidence,
                basisHint:
                  "Possível variante de sal/molécula (sugestão investigativa — exige verificação documental)",
              });
              if (candMap.size >= 5) break;
            }
          }
        }

        return {
          id: r.id,
          dedupKey: r.dedupKey,
          commercialName: r.commercialName,
          holderName: r.holderName,
          productType: r.productType ?? null,
          presentationRaw: r.presentationRaw,
          concentrationText: r.concentrationText ?? null,
          pharmaceuticalForm: r.pharmaceuticalForm ?? null,
          anvisaRegistration9: r.anvisaRegistration9 ?? null,
          anvisaRegistration13: r.anvisaRegistration13 ?? null,
          ggremCode: r.ggremCode ?? null,
          registrationStatus: r.registrationStatus ?? null,
          cmedCompetence: r.cmedCompetence ?? null,
          activeIngredientId: r.activeIngredientId,
          ingredientSlug: r.ingredientSlug,
          ingredientDisplayName: r.ingredientDisplayName,
          ingredientIdentityClassification: r.ingredientIdentityClassification,
          matchConfidence: r.matchConfidence,
          quarantineStatus: r.quarantineStatus,
          quarantineReason: r.quarantineReason ?? null,
          quarantineAuditNote: r.quarantineAuditNote ?? null,
          quarantinedAt: r.quarantinedAt ? r.quarantinedAt.toISOString() : null,
          quarantineResolvedAt: r.quarantineResolvedAt
            ? r.quarantineResolvedAt.toISOString()
            : null,
          quarantineResolvedBy: r.quarantineResolvedBy ?? null,
          updatedAt: r.updatedAt.toISOString(),
          isActive: r.isActive,
          regulatoryHistory: Array.isArray(r.regulatoryHistory)
            ? r.regulatoryHistory
            : [],
          sourceProvenance:
            (r.sourceProvenance as Record<string, unknown> | null) ?? null,
          candidateIngredients: Array.from(candMap.values()),
        };
      });

      return {
        counts: {
          quarantined,
          resolvedConfirmed,
          resolvedRejected,
          totalMatching: items.length,
        },
        items,
        recentRuns: runsRows.map((run) => ({
          id: run.id,
          sourceKey: run.sourceKey,
          sourceName: run.sourceName,
          competenceLabel: run.competenceLabel ?? null,
          status: run.status,
          rowsRead: run.rowsRead,
          confirmedCount: run.confirmedCount,
          conflictingCount: run.conflictingCount,
          rejectedCount: run.rejectedCount,
          startedAt: run.startedAt.toISOString(),
          finishedAt: run.finishedAt ? run.finishedAt.toISOString() : null,
        })),
        recentAudit: auditRows.map((a) => ({
          id: a.id,
          action: a.action,
          entityType: a.entityType,
          entityId: a.entityId ?? null,
          actorId: a.actorId ?? null,
          createdAt: a.createdAt.toISOString(),
          metadata: (a.metadata ?? {}) as Record<string, unknown>,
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

/**
 * Resolução humana auditável de um registro em quarentena (`anvisa_regulatory_products`).
 * - Estritamente restrita a `clinical_reviewer` e `admin` (enforced em código + FORCE RLS).
 * - NUNCA funde ou exclui registros de `active_ingredients` nem `anvisa_regulatory_products`.
 * - Grava histórico append-only em `regulatory_history` (`origin: "human_review"`) e `audit_logs`.
 */
export async function resolveQuarantineAuditItem(
  actor: AuthenticatedActorContext,
  productId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly productId: string;
  readonly quarantineStatus: "none" | "quarantined" | "resolved_confirmed" | "resolved_rejected";
  readonly matchConfidence: string;
  readonly activeIngredientId: string;
  readonly reviewId: string;
  readonly updatedAt: string;
}> {
  assertReviewerActor(actor);
  const parsed = quarantineResolveRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ??
        "Dados inválidos para resolução de quarentena.",
    );
  }
  const input = parsed.data;
  const check = validateQuarantineResolutionInput({
    action: input.action,
    justification: input.justification,
    documentaryBasis: input.documentaryBasis,
    targetActiveIngredientId: input.targetActiveIngredientId,
  });
  if (!check.ok) {
    throw new AdminServiceError(
      422,
      check.code ?? "QUARANTINE_VALIDATION_FAILED",
      check.reason ?? "Critério documental insuficiente para resolver quarentena.",
    );
  }

  const reviewId = crypto.randomUUID();
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const lockRes = await tx.execute(
        sql`SELECT id, updated_at FROM public.anvisa_regulatory_products WHERE id = ${productId}::uuid FOR UPDATE`,
      );
      if (lockRes.rows.length === 0) {
        throw new AdminServiceError(
          404,
          "QUARANTINE_ITEM_NOT_FOUND",
          "Registro regulatório em quarentena não encontrado.",
        );
      }

      const [prod] = await tx
        .select()
        .from(anvisaRegulatoryProducts)
        .where(eq(anvisaRegulatoryProducts.id, productId))
        .limit(1);
      if (!prod) {
        throw new AdminServiceError(
          404,
          "QUARANTINE_ITEM_NOT_FOUND",
          "Registro regulatório em quarentena não encontrado.",
        );
      }

      assertOptimisticTimestamp(input.expectedUpdatedAt, prod.updatedAt);

      const previousState = {
        quarantineStatus: prod.quarantineStatus,
        matchConfidence: prod.matchConfidence,
        activeIngredientId: prod.activeIngredientId,
        isActive: prod.isActive,
        quarantineAuditNote: prod.quarantineAuditNote,
      };

      const now = new Date();
      let nextStatus = prod.quarantineStatus;
      let nextConfidence = prod.matchConfidence;
      let nextIngredientId = prod.activeIngredientId;
      let nextIsActive = prod.isActive;
      let nextResolvedAt = prod.quarantineResolvedAt;
      let nextResolvedBy = prod.quarantineResolvedBy;
      const basisPrefix = input.documentaryBasis
        ? `[Base documental: ${input.documentaryBasis}] `
        : "";
      let nextAuditNote = `${basisPrefix}${input.justification.trim()}`;

      if (input.action === "confirm_match") {
        nextStatus = "resolved_confirmed";
        nextConfidence =
          input.confirmedMatchConfidence ?? "strong_documentary_match";
        nextIsActive = true;
        nextResolvedAt = now;
        nextResolvedBy = actor.actorId;
      } else if (input.action === "reject_match") {
        nextStatus = "resolved_rejected";
        nextConfidence = "conflicting";
        nextIsActive = false;
        nextResolvedAt = now;
        nextResolvedBy = actor.actorId;
      } else if (input.action === "keep_quarantined") {
        nextStatus = "quarantined";
        nextResolvedAt = null;
        nextResolvedBy = null;
      } else if (input.action === "request_investigation") {
        nextStatus = "quarantined";
        nextAuditNote = `[INVESTIGAÇÃO SOLICITADA] ${nextAuditNote}`;
        nextResolvedAt = null;
        nextResolvedBy = null;
      } else if (input.action === "link_existing_ingredient") {
        const [targetIng] = await tx
          .select({
            id: activeIngredients.id,
            displayName: activeIngredients.displayName,
            isActive: activeIngredients.isActive,
          })
          .from(activeIngredients)
          .where(eq(activeIngredients.id, input.targetActiveIngredientId!))
          .limit(1);

        if (!targetIng || !targetIng.isActive) {
          throw new AdminServiceError(
            404,
            "TARGET_INGREDIENT_NOT_FOUND",
            "Princípio ativo de destino não encontrado ou inativo.",
          );
        }

        // Atualiza APENAS o vínculo do produto regulatório; NUNCA apaga nem funde active_ingredients
        nextIngredientId = targetIng.id;
        if (input.resolveAfterLinking && input.documentaryBasis) {
          nextStatus = "resolved_confirmed";
          nextConfidence =
            input.confirmedMatchConfidence ?? "strong_documentary_match";
          nextResolvedAt = now;
          nextResolvedBy = actor.actorId;
        }
      }

      const existingHistory = Array.isArray(prod.regulatoryHistory)
        ? prod.regulatoryHistory
        : [];
      const historyEntry: PharmacologyRegulatoryHistoryEntry = {
        runId: `human-review:${reviewId}`,
        recordedAt: now.toISOString(),
        sourceName: input.documentaryBasis ?? "human_editorial_review",
        competenceLabel: prod.cmedCompetence ?? null,
        origin: "human_review",
        reason: nextAuditNote,
        changedFields: [
          ...(nextStatus !== prod.quarantineStatus ? ["quarantine_status"] : []),
          ...(nextConfidence !== prod.matchConfidence
            ? ["match_confidence"]
            : []),
          ...(nextIngredientId !== prod.activeIngredientId
            ? ["active_ingredient_id"]
            : []),
          "quarantine_audit_note",
        ],
        previousValues: {
          quarantine_status: prod.quarantineStatus,
          match_confidence: prod.matchConfidence,
          active_ingredient_id: prod.activeIngredientId,
          is_active: prod.isActive,
        },
        newValues: {
          quarantine_status: nextStatus,
          match_confidence: nextConfidence,
          active_ingredient_id: nextIngredientId,
          is_active: nextIsActive,
        },
      };

      await tx
        .update(anvisaRegulatoryProducts)
        .set({
          quarantineStatus: nextStatus,
          matchConfidence: nextConfidence,
          activeIngredientId: nextIngredientId,
          isActive: nextIsActive,
          quarantineAuditNote: nextAuditNote,
          quarantineResolvedAt: nextResolvedAt,
          quarantineResolvedBy: nextResolvedBy,
          regulatoryHistory: [...existingHistory, historyEntry],
          updatedAt: now,
        })
        .where(eq(anvisaRegulatoryProducts.id, prod.id));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: `pharmacology_quarantine_${input.action}`,
        entityType: "anvisa_regulatory_product",
        entityId: prod.id,
        metadata: {
          reviewId,
          actorRole: actor.role,
          dedupKey: prod.dedupKey,
          anvisaRegistration9: prod.anvisaRegistration9,
          commercialName: prod.commercialName,
          documentaryBasis: input.documentaryBasis ?? null,
          previousState,
          newState: {
            quarantineStatus: nextStatus,
            matchConfidence: nextConfidence,
            activeIngredientId: nextIngredientId,
            isActive: nextIsActive,
            quarantineAuditNote: nextAuditNote,
          },
          justification: input.justification.trim(),
          recordedAtIso: now.toISOString(),
        },
      });

      return {
        productId: prod.id,
        quarantineStatus: nextStatus,
        matchConfidence: nextConfidence,
        activeIngredientId: nextIngredientId,
        reviewId,
        updatedAt: now.toISOString(),
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}
