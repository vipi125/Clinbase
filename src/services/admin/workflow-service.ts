import { and, asc, desc, eq, inArray, notInArray, or } from "drizzle-orm";
import type { AuthenticatedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import {
  diseases,
  diseaseSections,
  medications,
  searchDocuments,
  specialties,
  therapeuticLineMedications,
  therapeuticLines,
} from "@/db/schema/clinical";
import {
  auditLogs,
  contentSources,
  contentVersions,
  sources,
  type PublishedSnapshotPayload,
} from "@/db/schema/governance";
import {
  brazilianApplicabilityAssessments,
  claimSourceLinks,
  clinicalClaims,
  guidelineAlgorithms,
  scientificMonitoringEvents,
} from "@/db/schema/scientific";
import {
  formatAbntCitation,
  formatSourceLocationSummary,
  formatVancouverCitation,
} from "@/services/evidence/citation-formatter";
import type { LocationPrecision } from "@/services/evidence/constants";
import { parseDiseasePublishedSnapshot } from "@/services/library";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  REVIEWER_ROLES,
  resolveAdminRuntimeEnv,
} from "./guard";
import {
  workflowApproveSchema,
  workflowArchiveSchema,
  workflowPublishSchema,
  workflowRequestChangesSchema,
  workflowRestoreVersionSchema,
  workflowSubmitReviewSchema,
} from "./schemas";

export interface ReviewQueueItem {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly specialtyName: string;
  readonly specialtySlug: string;
  readonly editorialStatus: "draft" | "in_review" | "published" | "archived";
  readonly reviewDecision: string | null;
  readonly reviewNotes: string | null;
  readonly currentVersion: number;
  readonly submittedForReviewBy: string | null;
  readonly submittedForReviewAt: string | null;
  readonly lastEditedBy: string | null;
  readonly approvedBy: string | null;
  readonly approvedAt: string | null;
  readonly pendingRestoredFromVersionId: string | null;
  readonly updatedAt: string;
}

export interface ReviewQueueResult {
  readonly pendingReview: readonly ReviewQueueItem[];
  readonly approvedReadyToPublish: readonly ReviewQueueItem[];
  readonly changesRequested: readonly ReviewQueueItem[];
  readonly recentAudit: readonly {
    readonly id: string;
    readonly action: string;
    readonly entityId: string | null;
    readonly actorId: string | null;
    readonly createdAt: string;
    readonly metadata: Record<string, unknown>;
  }[];
}

function assertEditorialActor(actor: AuthenticatedActorContext): void {
  if (!EDITORIAL_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN",
      "Permissão editorial insuficiente.",
    );
  }
}

function assertReviewerActor(actor: AuthenticatedActorContext): void {
  if (!REVIEWER_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN_REVIEWER_ONLY",
      "Apenas revisores clínicos ou administradores podem revisar, aprovar, publicar ou restaurar versões.",
    );
  }
}

/**
 * Regra de independencia de revisao:
 * - `clinical_reviewer` NUNCA pode aprovar ou publicar conteudo cuja ultima edicao ou submissao
 *   tenha sido realizada por ele mesmo (garantindo revisao independente).
 * - `admin` em fase inicial de equipe enxuta (EDITORIAL_POLICY.md) pode acumular revisao,
 *   mas essa condicao fica explicitamente registrada em `audit_logs` (`selfReviewOverride: true`).
 */
function evaluateReviewIndependence(
  actor: AuthenticatedActorContext,
  disease: {
    readonly lastEditedBy: string | null;
    readonly submittedForReviewBy: string | null;
  },
): { readonly selfReviewOverride: boolean } {
  const isSelfAuthored =
    disease.lastEditedBy === actor.actorId ||
    disease.submittedForReviewBy === actor.actorId;

  if (!isSelfAuthored) {
    return { selfReviewOverride: false };
  }

  if (actor.role === "clinical_reviewer") {
    throw new AdminServiceError(
      403,
      "INDEPENDENT_REVIEW_REQUIRED",
      "Revisão independente obrigatória: o revisor clínico não pode aprovar ou publicar um capítulo editado ou submetido por si mesmo.",
    );
  }

  return { selfReviewOverride: true };
}

export async function listReviewQueue(
  actor: AuthenticatedActorContext,
  options: RuntimeConnectionOptions = {},
): Promise<ReviewQueueResult> {
  assertEditorialActor(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const rows = await tx
        .select({
          id: diseases.id,
          slug: diseases.slug,
          name: diseases.name,
          specialtyName: specialties.name,
          specialtySlug: specialties.slug,
          editorialStatus: diseases.editorialStatus,
          reviewDecision: diseases.reviewDecision,
          reviewNotes: diseases.reviewNotes,
          currentVersion: diseases.currentVersion,
          submittedForReviewBy: diseases.submittedForReviewBy,
          submittedForReviewAt: diseases.submittedForReviewAt,
          lastEditedBy: diseases.lastEditedBy,
          approvedBy: diseases.approvedBy,
          approvedAt: diseases.approvedAt,
          pendingRestoredFromVersionId: diseases.pendingRestoredFromVersionId,
          updatedAt: diseases.updatedAt,
        })
        .from(diseases)
        .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
        .where(
          inArray(diseases.editorialStatus, ["draft", "in_review"]),
        )
        .orderBy(desc(diseases.submittedForReviewAt), desc(diseases.updatedAt))
        .limit(200);

      const mapped: ReviewQueueItem[] = rows.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        specialtyName: r.specialtyName,
        specialtySlug: r.specialtySlug,
        editorialStatus: r.editorialStatus,
        reviewDecision: r.reviewDecision ?? null,
        reviewNotes: r.reviewNotes ?? null,
        currentVersion: r.currentVersion,
        submittedForReviewBy: r.submittedForReviewBy ?? null,
        submittedForReviewAt: r.submittedForReviewAt
          ? r.submittedForReviewAt.toISOString()
          : null,
        lastEditedBy: r.lastEditedBy ?? null,
        approvedBy: r.approvedBy ?? null,
        approvedAt: r.approvedAt ? r.approvedAt.toISOString() : null,
        pendingRestoredFromVersionId: r.pendingRestoredFromVersionId ?? null,
        updatedAt: r.updatedAt.toISOString(),
      }));

      const pendingReview = mapped.filter(
        (item) =>
          item.editorialStatus === "in_review" &&
          item.reviewDecision !== "approved",
      );
      const approvedReadyToPublish = mapped.filter(
        (item) =>
          item.editorialStatus === "in_review" &&
          item.reviewDecision === "approved",
      );
      const changesRequested = mapped.filter(
        (item) =>
          item.editorialStatus === "draft" &&
          item.reviewDecision === "changes_requested",
      );

      const recentAuditRows = REVIEWER_ROLES.includes(actor.role)
        ? await tx
            .select({
              id: auditLogs.id,
              action: auditLogs.action,
              entityId: auditLogs.entityId,
              actorId: auditLogs.actorId,
              createdAt: auditLogs.createdAt,
              metadata: auditLogs.metadata,
            })
            .from(auditLogs)
            .where(eq(auditLogs.entityType, "disease"))
            .orderBy(desc(auditLogs.createdAt))
            .limit(25)
        : [];

      return {
        pendingReview,
        approvedReadyToPublish,
        changesRequested,
        recentAudit: recentAuditRows.map((a) => ({
          id: a.id,
          action: a.action,
          entityId: a.entityId ?? null,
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

/**
 * Transicao: Rascunho (`draft`) -> Em revisao (`in_review`).
 * Checklist obrigatorio no servidor: >= 1 secao clinica e >= 1 fonte cientifica vinculada.
 */
export async function submitDiseaseForReview(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown = {},
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly editorialStatus: "in_review" }> {
  assertEditorialActor(actor);
  const parsed = workflowSubmitReviewSchema.safeParse(rawInput ?? {});
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para submissão.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [disease] = await tx
        .select({
          id: diseases.id,
          editorialStatus: diseases.editorialStatus,
          publishedVersionId: diseases.publishedVersionId,
        })
        .from(diseases)
        .where(eq(diseases.id, diseaseId))
        .limit(1);

      if (!disease) {
        throw new AdminServiceError(
          404,
          "DISEASE_NOT_FOUND",
          "Capítulo clínico não encontrado.",
        );
      }

      if (
        actor.role === "editor" &&
        (disease.publishedVersionId !== null ||
          disease.editorialStatus !== "draft")
      ) {
        throw new AdminServiceError(
          403,
          "INVALID_STATUS_TRANSITION",
          "Editores só podem enviar para revisão capítulos em rascunho ainda não publicados.",
        );
      }

      if (
        disease.editorialStatus !== "draft" &&
        disease.editorialStatus !== "published"
      ) {
        throw new AdminServiceError(
          409,
          "INVALID_STATUS_TRANSITION",
          "Apenas capítulos em rascunho (ou publicados com revisão aberta) podem ser enviados para revisão.",
        );
      }

      const sectionRows = await tx
        .select({ id: diseaseSections.id })
        .from(diseaseSections)
        .where(eq(diseaseSections.diseaseId, diseaseId))
        .limit(1);
      if (sectionRows.length === 0) {
        throw new AdminServiceError(
          422,
          "MISSING_SECTIONS",
          "Adicione pelo menos uma seção clínica estruturada antes de enviar para revisão.",
        );
      }

      const sourceRows = await tx
        .select({ id: contentSources.id })
        .from(contentSources)
        .where(
          and(
            eq(contentSources.entityType, "disease"),
            eq(contentSources.entityId, diseaseId),
          ),
        )
        .limit(1);
      if (sourceRows.length === 0) {
        throw new AdminServiceError(
          422,
          "MISSING_SOURCES",
          "Vincule pelo menos uma fonte científica verificável (SOURCE_POLICY) antes de enviar para revisão.",
        );
      }

      const baseUpdate: Partial<typeof diseases.$inferInsert> = {
        editorialStatus: "in_review",
        submittedForReviewBy: actor.actorId,
        submittedForReviewAt: new Date(),
        reviewDecision: null,
        ...(REVIEWER_ROLES.includes(actor.role)
          ? { approvedBy: null, approvedAt: null, reviewNotes: null }
          : {}),
      };

      await tx
        .update(diseases)
        .set(baseUpdate)
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.submitted_for_review",
        entityType: "disease",
        entityId: diseaseId,
        metadata: {
          submissionNote: parsed.data.submissionNote ?? null,
        },
      });

      return { editorialStatus: "in_review" as const };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

/**
 * Transicao: Em revisao (`in_review`) -> Correcao solicitada (`draft` + `review_decision = 'changes_requested'`).
 */
export async function requestDiseaseChanges(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly editorialStatus: "draft"; readonly reviewDecision: "changes_requested" }> {
  assertReviewerActor(actor);
  const parsed = workflowRequestChangesSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Justificativa obrigatória.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [disease] = await tx
        .select({
          id: diseases.id,
          editorialStatus: diseases.editorialStatus,
        })
        .from(diseases)
        .where(eq(diseases.id, diseaseId))
        .limit(1);

      if (!disease) {
        throw new AdminServiceError(404, "DISEASE_NOT_FOUND", "Capítulo não encontrado.");
      }

      if (disease.editorialStatus !== "in_review") {
        throw new AdminServiceError(
          409,
          "INVALID_STATUS_TRANSITION",
          "Apenas capítulos atualmente em revisão podem ser devolvidos para correção.",
        );
      }

      await tx
        .update(diseases)
        .set({
          editorialStatus: "draft",
          reviewDecision: "changes_requested",
          reviewNotes: parsed.data.justification,
          approvedBy: null,
          approvedAt: null,
        })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.changes_requested",
        entityType: "disease",
        entityId: diseaseId,
        metadata: {
          justification: parsed.data.justification,
        },
      });

      return {
        editorialStatus: "draft" as const,
        reviewDecision: "changes_requested" as const,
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
 * Transicao: Em revisao (`in_review`) -> Aprovado (`in_review` + `review_decision = 'approved'`).
 * Valida independencia de revisao para `clinical_reviewer` e checklist editorial obrigatorio.
 */
export async function approveDiseaseForPublication(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly reviewDecision: "approved"; readonly selfReviewOverride: boolean }> {
  assertReviewerActor(actor);
  const parsed = workflowApproveSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Justificativa de aprovação obrigatória.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [disease] = await tx
        .select({
          id: diseases.id,
          editorialStatus: diseases.editorialStatus,
          lastEditedBy: diseases.lastEditedBy,
          submittedForReviewBy: diseases.submittedForReviewBy,
        })
        .from(diseases)
        .where(eq(diseases.id, diseaseId))
        .limit(1);

      if (!disease) {
        throw new AdminServiceError(404, "DISEASE_NOT_FOUND", "Capítulo não encontrado.");
      }

      if (disease.editorialStatus !== "in_review") {
        throw new AdminServiceError(
          409,
          "INVALID_STATUS_TRANSITION",
          "Apenas capítulos enviados para revisão podem ser aprovados.",
        );
      }

      const { selfReviewOverride } = evaluateReviewIndependence(actor, disease);

      const sectionRows = await tx
        .select({ id: diseaseSections.id })
        .from(diseaseSections)
        .where(eq(diseaseSections.diseaseId, diseaseId))
        .limit(1);
      if (sectionRows.length === 0) {
        throw new AdminServiceError(
          422,
          "MISSING_SECTIONS",
          "Capítulo sem seções clínicas não pode ser aprovado.",
        );
      }

      const sourceRows = await tx
        .select({ id: contentSources.id })
        .from(contentSources)
        .where(
          and(
            eq(contentSources.entityType, "disease"),
            eq(contentSources.entityId, diseaseId),
          ),
        )
        .limit(1);
      if (sourceRows.length === 0) {
        throw new AdminServiceError(
          422,
          "MISSING_SOURCES",
          "Capítulo sem fonte científica verificável não pode ser aprovado.",
        );
      }

      await tx
        .update(diseases)
        .set({
          reviewDecision: "approved",
          reviewNotes: parsed.data.justification,
          approvedBy: actor.actorId,
          approvedAt: new Date(),
        })
        .where(eq(diseases.id, diseaseId));

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.approved",
        entityType: "disease",
        entityId: diseaseId,
        metadata: {
          justification: parsed.data.justification,
          selfReviewOverride,
        },
      });

      return { reviewDecision: "approved" as const, selfReviewOverride };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

/**
 * Transicao: Aprovado (`in_review` + `review_decision = 'approved'`) -> Publicado (`published`).
 * Executa atomicamente na mesma transacao:
 * 1. Valida requisitos obrigatorios (>= 1 secao, >= 1 fonte, aprovacao previa, independencia).
 * 2. Congela `published_snapshot` imutavel (validado por `parseDiseasePublishedSnapshot`) em `content_versions`.
 * 3. Atualiza `diseases` (`published_version_id`, `current_version`, `last_reviewed_at/by`, `has_unpublished_changes = false`).
 * 4. Atualiza `search_documents` respeitando `visibility`.
 * 5. Registra `disease.published` em `audit_logs`.
 */
export async function publishDisease(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly versionId: string; readonly versionNumber: number }> {
  assertReviewerActor(actor);
  const parsed = workflowPublishSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Resumo da mudança obrigatório.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [disease] = await tx
        .select({
          id: diseases.id,
          specialtyId: diseases.specialtyId,
          specialtyName: specialties.name,
          slug: diseases.slug,
          name: diseases.name,
          summary: diseases.summary,
          icd10Codes: diseases.icd10Codes,
          synonyms: diseases.synonyms,
          popularTerms: diseases.popularTerms,
          visibility: diseases.visibility,
          editorialStatus: diseases.editorialStatus,
          reviewDecision: diseases.reviewDecision,
          currentVersion: diseases.currentVersion,
          lastEditedBy: diseases.lastEditedBy,
          submittedForReviewBy: diseases.submittedForReviewBy,
          pendingRestoredFromVersionId: diseases.pendingRestoredFromVersionId,
        })
        .from(diseases)
        .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
        .where(eq(diseases.id, diseaseId))
        .limit(1);

      if (!disease) {
        throw new AdminServiceError(404, "DISEASE_NOT_FOUND", "Capítulo não encontrado.");
      }

      if (
        disease.editorialStatus !== "in_review" ||
        disease.reviewDecision !== "approved"
      ) {
        throw new AdminServiceError(
          409,
          "APPROVAL_REQUIRED_BEFORE_PUBLISH",
          "O capítulo precisa estar em revisão e formalmente aprovado antes da publicação.",
        );
      }

      const { selfReviewOverride } = evaluateReviewIndependence(actor, disease);

      const sectionRows = await tx
        .select()
        .from(diseaseSections)
        .where(eq(diseaseSections.diseaseId, diseaseId))
        .orderBy(asc(diseaseSections.sortOrder), asc(diseaseSections.title));

      if (sectionRows.length === 0) {
        throw new AdminServiceError(
          422,
          "MISSING_SECTIONS",
          "Não é possível publicar um capítulo sem seções clínicas.",
        );
      }

      const linkedSources = await tx
        .select({
          sourceId: sources.id,
          title: sources.title,
          institution: sources.institution,
          authors: sources.authors,
          journalOrPublisher: sources.journalOrPublisher,
          volume: sources.volume,
          issue: sources.issue,
          pages: sources.pages,
          doi: sources.doi,
          pmid: sources.pmid,
          pmcid: sources.pmcid,
          nctId: sources.nctId,
          sourceType: sources.sourceType,
          evidenceCategory: sources.evidenceCategory,
          publicationYear: sources.publicationYear,
          versionLabel: sources.versionLabel,
          url: sources.url,
          accessedAt: sources.accessedAt,
          verificationStatus: sources.verificationStatus,
          lastVerifiedAt: sources.lastVerifiedAt,
          retractionNote: sources.retractionNote,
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

      if (linkedSources.length === 0) {
        throw new AdminServiceError(
          422,
          "MISSING_SOURCES",
          "Não é possível publicar sem ao menos uma fonte científica vinculada.",
        );
      }

      // Congela tambem afirmacoes rastreaveis, aplicabilidade brasileira e algoritmos revisados
      const claimRows = await tx
        .select()
        .from(clinicalClaims)
        .where(eq(clinicalClaims.diseaseId, diseaseId))
        .orderBy(asc(clinicalClaims.sortOrder), asc(clinicalClaims.createdAt));

      const claimIds = claimRows.map((c) => c.id);
      const claimLinkRows =
        claimIds.length > 0
          ? await tx
              .select({
                link: claimSourceLinks,
                source: sources,
              })
              .from(claimSourceLinks)
              .innerJoin(sources, eq(claimSourceLinks.sourceId, sources.id))
              .where(inArray(claimSourceLinks.claimId, claimIds))
          : [];

      const linkedClaimSourceIds = Array.from(
        new Set(claimLinkRows.map((r) => r.source.id)),
      );
      const openAlertSourceRows =
        linkedClaimSourceIds.length > 0
          ? await tx
              .select({ sourceId: scientificMonitoringEvents.sourceId })
              .from(scientificMonitoringEvents)
              .where(
                and(
                  inArray(
                    scientificMonitoringEvents.sourceId,
                    linkedClaimSourceIds,
                  ),
                  notInArray(scientificMonitoringEvents.status, [
                    "resolved",
                    "dismissed",
                  ]),
                ),
              )
          : [];
      const openAlertSourceIds = new Set(
        openAlertSourceRows
          .map((r) => r.sourceId)
          .filter((id): id is string => Boolean(id)),
      );

      const linksByClaimId = new Map<
        string,
        Array<{
          linkId: string;
          sourceId: string;
          sourceTitle: string;
          sourceInstitution: string;
          sourceVersionLabel: string | null;
          sourcePublicationYear: number;
          sourceUrl: string | null;
          doi: string | null;
          pmid: string | null;
          verificationStatus: typeof sources.$inferSelect.verificationStatus;
          lastVerifiedAt: string | null;
          retractionNote: string | null;
          hasPosteriorUpdateAlert: boolean;
          abntCitation: string;
          vancouverCitation: string;
          precision: LocationPrecision;
          locationSummary: string;
          deepLinkUrl: string | null;
          locatorInstructions: string | null;
          excerptNote: string | null;
        }>
      >();

      for (const { link, source } of claimLinkRows) {
        const citationInput = {
          title: source.title,
          institution: source.institution,
          authors: source.authors,
          journalOrPublisher: source.journalOrPublisher,
          volume: source.volume,
          issue: source.issue,
          pages: source.pages,
          publicationYear: source.publicationYear,
          versionLabel: source.versionLabel,
          doi: source.doi,
          pmid: source.pmid,
          pmcid: source.pmcid,
          nctId: source.nctId,
          url: source.url,
          accessedAt: source.accessedAt.toISOString(),
        };
        const arr = linksByClaimId.get(link.claimId) ?? [];
        arr.push({
          linkId: link.id,
          sourceId: source.id,
          sourceTitle: source.title,
          sourceInstitution: source.institution,
          sourceVersionLabel: source.versionLabel ?? null,
          sourcePublicationYear: source.publicationYear,
          sourceUrl: source.url ?? null,
          doi: source.doi ?? null,
          pmid: source.pmid ?? null,
          verificationStatus: source.verificationStatus,
          lastVerifiedAt: source.lastVerifiedAt
            ? source.lastVerifiedAt.toISOString()
            : null,
          retractionNote: source.retractionNote ?? null,
          hasPosteriorUpdateAlert:
            openAlertSourceIds.has(source.id) ||
            Boolean(source.supersededBySourceId) ||
            source.verificationStatus === "retracted" ||
            source.verificationStatus === "superseded",
          abntCitation: formatAbntCitation(citationInput),
          vancouverCitation: formatVancouverCitation(citationInput),
          precision: link.precision as LocationPrecision,
          locationSummary: formatSourceLocationSummary({
            precision: link.precision as LocationPrecision,
            documentPage: link.documentPage,
            viewerPage: link.viewerPage,
            sectionLabel: link.sectionLabel,
            subsectionLabel: link.subsectionLabel,
            paragraphLabel: link.paragraphLabel,
            recommendationNumber: link.recommendationNumber,
            tableLabel: link.tableLabel,
            figureLabel: link.figureLabel,
            supplementLabel: link.supplementLabel,
            lineReference: link.lineReference,
            locatorInstructions: link.locatorInstructions,
          }),
          deepLinkUrl: link.deepLinkUrl ?? null,
          locatorInstructions: link.locatorInstructions ?? null,
          excerptNote: link.excerptNote ?? null,
        });
        linksByClaimId.set(link.claimId, arr);
      }

      const applicabilityRows = await tx
        .select()
        .from(brazilianApplicabilityAssessments)
        .where(
          claimIds.length > 0
            ? or(
                eq(brazilianApplicabilityAssessments.diseaseId, diseaseId),
                inArray(brazilianApplicabilityAssessments.claimId, claimIds),
              )
            : eq(brazilianApplicabilityAssessments.diseaseId, diseaseId),
        )
        .orderBy(desc(brazilianApplicabilityAssessments.updatedAt));

      const nationalSourceIds = Array.from(
        new Set(
          applicabilityRows
            .map((a) => a.nationalSourceId)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      const nationalSourceRows =
        nationalSourceIds.length > 0
          ? await tx
              .select({
                id: sources.id,
                title: sources.title,
                institution: sources.institution,
                versionLabel: sources.versionLabel,
                url: sources.url,
              })
              .from(sources)
              .where(inArray(sources.id, nationalSourceIds))
          : [];
      const nationalSourceById = new Map(
        nationalSourceRows.map((s) => [s.id, s]),
      );

      const serializedApplicability = applicabilityRows.map((a) => {
        const natSrc = a.nationalSourceId
          ? nationalSourceById.get(a.nationalSourceId)
          : undefined;
        return {
          id: a.id,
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
          nationalSourceTitle: natSrc?.title ?? null,
          nationalSourceInstitution: natSrc?.institution ?? null,
          nationalSourceVersion: natSrc?.versionLabel ?? null,
          nationalSourceUrl: natSrc?.url ?? null,
          lastVerifiedAt: a.lastVerifiedAt
            ? a.lastVerifiedAt.toISOString()
            : null,
        };
      });

      const applicabilityByClaimId = new Map<
        string,
        (typeof serializedApplicability)[number]
      >();
      for (const item of serializedApplicability) {
        if (item.claimId && !applicabilityByClaimId.has(item.claimId)) {
          applicabilityByClaimId.set(item.claimId, item);
        }
      }

      const algorithmRows = await tx
        .select({
          alg: guidelineAlgorithms,
          sourceTitle: sources.title,
          sourceInstitution: sources.institution,
          sourceUrl: sources.url,
        })
        .from(guidelineAlgorithms)
        .innerJoin(sources, eq(guidelineAlgorithms.sourceId, sources.id))
        .where(
          and(
            eq(guidelineAlgorithms.diseaseId, diseaseId),
            eq(guidelineAlgorithms.isClinicallyReviewed, true),
          ),
        )
        .orderBy(asc(guidelineAlgorithms.title));

      const lineRows = await tx
        .select()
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
                roleNote: therapeuticLineMedications.roleNote,
                genericName: medications.genericName,
                publishedVersionId: medications.publishedVersionId,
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
        {
          medicationId: string;
          medicationName: string;
          notes: string | null;
        }[]
      >();
      const resolvedMedVersionIds = new Set<string>();
      for (const m of lineMedRows) {
        if (m.publishedVersionId) {
          resolvedMedVersionIds.add(m.publishedVersionId);
        }
        const list = medsByLine.get(m.therapeuticLineId) ?? [];
        list.push({
          medicationId: m.medicationId,
          medicationName: m.genericName,
          notes: m.roleNote ?? null,
        });
        medsByLine.set(m.therapeuticLineId, list);
      }

      const now = new Date();
      const capturedAt = now.toISOString();
      const nextVersionNumber = disease.currentVersion + 1;
      const finalVisibility = parsed.data.visibility ?? disease.visibility;

      const snapshotPayload: PublishedSnapshotPayload = {
        schemaVersion: 1,
        entityType: "disease",
        entityId: disease.id,
        capturedAt,
        data: {
          slug: disease.slug,
          name: disease.name,
          summary: disease.summary,
          synonyms: Array.isArray(disease.synonyms) ? disease.synonyms : [],
          popularTerms: Array.isArray(disease.popularTerms)
            ? disease.popularTerms
            : [],
          icd10Codes: Array.isArray(disease.icd10Codes)
            ? disease.icd10Codes
            : [],
          sections: sectionRows.map((s) => ({
            id: s.id,
            sectionType: s.sectionType,
            title: s.title,
            contentMd: s.contentMd,
            copyableText: s.copyableText ?? null,
            sortOrder: s.sortOrder,
          })),
          therapeuticLines: lineRows.map((l) => ({
            id: l.id,
            category: l.lineCategory,
            careSetting: l.careSetting,
            title: l.title,
            recommendationMd: l.clinicalRationale,
            contraindicationsNote: l.contraindicationsNotes ?? null,
            medications: medsByLine.get(l.id) ?? [],
            sortOrder: l.sortOrder,
          })),
          references: linkedSources.map((s) => ({
            id: s.sourceId,
            title: s.title,
            institution: s.institution,
            author: s.authors ?? null,
            journalOrPublisher: s.journalOrPublisher ?? null,
            volume: s.volume ?? null,
            issue: s.issue ?? null,
            pages: s.pages ?? null,
            publicationYear: s.publicationYear,
            sourceType: s.sourceType,
            evidenceCategory: s.evidenceCategory ?? null,
            versionLabel: s.versionLabel ?? null,
            citationDetail: s.citationDetail ?? null,
            doi: s.doi ?? null,
            pmid: s.pmid ?? null,
            pmcid: s.pmcid ?? null,
            nctId: s.nctId ?? null,
            url: s.url ?? null,
            accessedAt: s.accessedAt.toISOString(),
            verificationStatus: s.verificationStatus,
            lastVerifiedAt: s.lastVerifiedAt
              ? s.lastVerifiedAt.toISOString()
              : null,
            retractionNote: s.retractionNote ?? null,
          })),
          claims: claimRows.map((c) => ({
            id: c.id,
            sectionId: c.sectionId ?? null,
            statementText: c.statementText,
            recommendationSummary: c.recommendationSummary ?? null,
            originalScaleLabel: c.originalScaleLabel ?? null,
            evidenceQualityLabel: c.evidenceQualityLabel ?? null,
            strengthLabel: c.strengthLabel ?? null,
            sortOrder: c.sortOrder,
            links: linksByClaimId.get(c.id) ?? [],
            brazilianApplicability: applicabilityByClaimId.get(c.id) ?? null,
          })),
          brazilianApplicability: serializedApplicability.filter(
            (a) => a.claimId === null,
          ),
          algorithms: algorithmRows.map(
            ({ alg, sourceTitle, sourceInstitution, sourceUrl }) => ({
              id: alg.id,
              title: alg.title,
              description: alg.description ?? null,
              originType: alg.originType,
              sourceTitle,
              sourceInstitution,
              sourceUrl: sourceUrl ?? null,
              sourceLocationNote: alg.sourceLocationNote ?? null,
              versionLabel: alg.versionLabel ?? null,
              publishedDate: alg.publishedDate ?? null,
              lastVerifiedAt: alg.lastVerifiedAt
                ? alg.lastVerifiedAt.toISOString()
                : null,
              licenseNote: alg.licenseNote ?? null,
              allowDownloadPrint: alg.allowDownloadPrint,
              externalUrl: alg.externalUrl ?? null,
              diagramDefinition: alg.diagramDefinition ?? null,
            }),
          ),
        },
        resolvedReferences: {
          sourceIds: Array.from(
            new Set([
              ...linkedSources.map((s) => s.sourceId),
              ...claimLinkRows.map((r) => r.source.id),
              ...algorithmRows.map((r) => r.alg.sourceId),
            ]),
          ),
          medicationVersionIds: Array.from(resolvedMedVersionIds),
        },
      };

      // Defesa em profundidade: valida o snapshot contra o parser do leitor antes de persistir
      if (!parseDiseasePublishedSnapshot(snapshotPayload, disease.id)) {
        throw new AdminServiceError(
          500,
          "SNAPSHOT_VALIDATION_FAILED",
          "Falha interna ao validar a integridade do snapshot antes da publicação.",
        );
      }

      const authoredBy =
        disease.lastEditedBy ?? disease.submittedForReviewBy ?? actor.actorId;

      const [createdVersion] = await tx
        .insert(contentVersions)
        .values({
          entityType: "disease",
          entityId: disease.id,
          versionNumber: nextVersionNumber,
          snapshotSchemaVersion: 1,
          publishedSnapshot: snapshotPayload,
          changeSummary: parsed.data.changeSummary,
          restoredFromVersionId: disease.pendingRestoredFromVersionId ?? null,
          authoredBy,
          reviewedBy: actor.actorId,
          publishedAt: now,
        })
        .returning({
          id: contentVersions.id,
          versionNumber: contentVersions.versionNumber,
        });

      if (!createdVersion) {
        throw new AdminServiceError(
          500,
          "VERSION_INSERT_FAILED",
          "Não foi possível criar a versão imutável publicada.",
        );
      }

      await tx
        .update(diseases)
        .set({
          editorialStatus: "published",
          visibility: finalVisibility,
          currentVersion: nextVersionNumber,
          publishedVersionId: createdVersion.id,
          hasUnpublishedChanges: false,
          lastReviewedAt: now,
          lastReviewedBy: actor.actorId,
          pendingRestoredFromVersionId: null,
        })
        .where(eq(diseases.id, disease.id));

      // Reindexa em search_documents (a trigger gera search_vector_pt/simple automaticamente)
      const bodyText = [
        disease.summary,
        ...sectionRows.map((s) => `${s.title} ${s.contentMd}`),
        ...lineRows.map((l) => `${l.title} ${l.clinicalRationale}`),
      ]
        .join("\n")
        .slice(0, 60000);

      await tx
        .insert(searchDocuments)
        .values({
          entityType: "disease",
          entityId: disease.id,
          slug: disease.slug,
          visibility: finalVisibility,
          title: disease.name,
          subtitle: disease.specialtyName,
          exactAliases: [
            ...(Array.isArray(disease.icd10Codes) ? disease.icd10Codes : []),
            ...(Array.isArray(disease.synonyms) ? disease.synonyms : []),
          ],
          popularTerms: Array.isArray(disease.popularTerms)
            ? disease.popularTerms
            : [],
          bodyText,
        })
        .onConflictDoUpdate({
          target: [searchDocuments.entityType, searchDocuments.entityId],
          set: {
            slug: disease.slug,
            visibility: finalVisibility,
            title: disease.name,
            subtitle: disease.specialtyName,
            exactAliases: [
              ...(Array.isArray(disease.icd10Codes) ? disease.icd10Codes : []),
              ...(Array.isArray(disease.synonyms) ? disease.synonyms : []),
            ],
            popularTerms: Array.isArray(disease.popularTerms)
              ? disease.popularTerms
              : [],
            bodyText,
          },
        });

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.published",
        entityType: "disease",
        entityId: disease.id,
        metadata: {
          versionId: createdVersion.id,
          versionNumber: createdVersion.versionNumber,
          visibility: finalVisibility,
          changeSummary: parsed.data.changeSummary,
          restoredFromVersionId: disease.pendingRestoredFromVersionId ?? null,
          selfReviewOverride,
        },
      });

      return {
        versionId: createdVersion.id,
        versionNumber: createdVersion.versionNumber,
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
 * Restauracao segura de versao anterior (Rollback Formal):
 * - NUNCA sobrescreve `content_versions` nem remove o `published_version_id` vigente.
 * - Carrega metadados e secoes do snapshot `vK` para as tabelas operacionais de rascunho,
 *   define `editorialStatus = 'draft'`, `hasUnpublishedChanges = true`,
 *   `pendingRestoredFromVersionId = vK.id`, exigindo nova revisao e publicacao (`vN+1`).
 */
export async function restoreDiseaseVersionToDraft(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly restoredFromVersionId: string; readonly restoredVersionNumber: number }> {
  assertReviewerActor(actor);
  const parsed = workflowRestoreVersionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Dados inválidos para restauração.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [versionRow] = await tx
        .select({
          id: contentVersions.id,
          versionNumber: contentVersions.versionNumber,
          publishedSnapshot: contentVersions.publishedSnapshot,
        })
        .from(contentVersions)
        .where(
          and(
            eq(contentVersions.id, parsed.data.versionId),
            eq(contentVersions.entityType, "disease"),
            eq(contentVersions.entityId, diseaseId),
          ),
        )
        .limit(1);

      if (!versionRow) {
        throw new AdminServiceError(
          404,
          "VERSION_NOT_FOUND",
          "Versão publicada informada não encontrada para este capítulo.",
        );
      }

      const parsedSnapshot = parseDiseasePublishedSnapshot(
        versionRow.publishedSnapshot,
        diseaseId,
      );
      if (!parsedSnapshot) {
        throw new AdminServiceError(
          422,
          "INVALID_SNAPSHOT",
          "O snapshot selecionado não possui estrutura íntegra para restauração.",
        );
      }

      await tx
        .update(diseases)
        .set({
          name: parsedSnapshot.name,
          summary: parsedSnapshot.summary,
          synonyms: [...parsedSnapshot.synonyms],
          icd10Codes: [...parsedSnapshot.icd10Codes],
          editorialStatus: "draft",
          hasUnpublishedChanges: true,
          reviewDecision: null,
          reviewNotes: `Restauração da versão v${versionRow.versionNumber} preparada para nova revisão: ${parsed.data.justification}`,
          approvedBy: null,
          approvedAt: null,
          lastEditedBy: actor.actorId,
          pendingRestoredFromVersionId: versionRow.id,
        })
        .where(eq(diseases.id, diseaseId));

      await tx
        .delete(diseaseSections)
        .where(eq(diseaseSections.diseaseId, diseaseId));

      if (parsedSnapshot.sections.length > 0) {
        await tx.insert(diseaseSections).values(
          parsedSnapshot.sections.map((s, idx) => ({
            diseaseId,
            sectionType: s.sectionType,
            title: s.title,
            contentMd: s.contentMd,
            copyableText: s.copyableText,
            sortOrder: (idx + 1) * 10,
          })),
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.restore_staged",
        entityType: "disease",
        entityId: diseaseId,
        metadata: {
          restoredFromVersionId: versionRow.id,
          restoredVersionNumber: versionRow.versionNumber,
          justification: parsed.data.justification,
        },
      });

      return {
        restoredFromVersionId: versionRow.id,
        restoredVersionNumber: versionRow.versionNumber,
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function archiveDisease(
  actor: AuthenticatedActorContext,
  diseaseId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly editorialStatus: "archived" }> {
  assertReviewerActor(actor);
  const parsed = workflowArchiveSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Motivo do arquivamento obrigatório.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const updated = await tx
        .update(diseases)
        .set({
          editorialStatus: "archived",
          reviewNotes: parsed.data.justification,
        })
        .where(eq(diseases.id, diseaseId))
        .returning({ id: diseases.id });

      if (updated.length === 0) {
        throw new AdminServiceError(404, "DISEASE_NOT_FOUND", "Capítulo não encontrado.");
      }

      await tx
        .delete(searchDocuments)
        .where(
          and(
            eq(searchDocuments.entityType, "disease"),
            eq(searchDocuments.entityId, diseaseId),
          ),
        );

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "disease.archived",
        entityType: "disease",
        entityId: diseaseId,
        metadata: { justification: parsed.data.justification },
      });

      return { editorialStatus: "archived" as const };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}
