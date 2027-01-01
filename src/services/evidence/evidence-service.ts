import { and, asc, desc, eq, ilike, inArray, notInArray, or, sql } from "drizzle-orm";
import type {
  AuthenticatedActorContext,
  VerifiedActorContext,
} from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { diseases, diseaseSections, specialties } from "@/db/schema/clinical";
import {
  auditLogs,
  contentSources,
  sources,
  type SourceEvidenceAppraisal,
} from "@/db/schema/governance";
import {
  brazilianApplicabilityAssessments,
  claimSourceLinks,
  clinicalClaims,
  guidelineAlgorithms,
  renameEntries,
  scientificMonitoringEvents,
  sourceOrganizations,
  sourceOrganizationSpecialties,
  sourceVerificationLogs,
} from "@/db/schema/scientific";
import {
  AdminServiceError,
  EDITORIAL_ROLES,
  resolveAdminRuntimeEnv,
  REVIEWER_ROLES,
} from "@/services/admin/guard";
import {
  formatAbntCitation,
  formatSourceLocationSummary,
  formatVancouverCitation,
} from "./citation-formatter";
import type {
  AlgorithmOriginType,
  BrazilianAlignmentStatus,
  EvidenceCategory,
  LocationPrecision,
  MonitoringEventStatus,
  MonitoringImpactLevel,
  SourceOrganizationKind,
  SourceScope,
  SourceVerificationStatus,
} from "./constants";
import {
  lookupCrossrefByDoi,
  verifyExternalDocumentUrl,
} from "./discovery-service";
import {
  createClaimSourceLinkSchema,
  createClinicalClaimSchema,
  createGuidelineAlgorithmSchema,
  createMonitoringEventSchema,
  createRenameEntrySchema,
  enrichSourceMetadataSchema,
  markSourceSupersededSchema,
  transitionMonitoringEventSchema,
  updateBrazilianApplicabilitySchema,
  updateClaimSourceLinkSchema,
  upsertBrazilianApplicabilitySchema,
} from "./schemas";

export interface ScientificOrganizationItem {
  readonly id: string;
  readonly slug: string;
  readonly acronym: string | null;
  readonly name: string;
  readonly kind: SourceOrganizationKind;
  readonly scope: SourceScope;
  readonly countryCode: string | null;
  readonly officialUrl: string | null;
  readonly issn: string | null;
  readonly description: string | null;
  readonly verificationStatus: SourceVerificationStatus;
  readonly lastVerifiedAt: string | null;
  readonly httpStatusCode: number | null;
  readonly specialtyNames: readonly string[];
}

export interface EnrichedScientificSourceItem {
  readonly id: string;
  readonly title: string;
  readonly institution: string;
  readonly authors: string | null;
  readonly journalOrPublisher: string | null;
  readonly volume: string | null;
  readonly issue: string | null;
  readonly pages: string | null;
  readonly publicationYear: number;
  readonly versionLabel: string | null;
  readonly scope: SourceScope;
  readonly sourceType: string;
  readonly evidenceCategory: EvidenceCategory | null;
  readonly doi: string | null;
  readonly pmid: string | null;
  readonly pmcid: string | null;
  readonly nctId: string | null;
  readonly issn: string | null;
  readonly url: string | null;
  readonly accessedAt: string;
  readonly verificationStatus: SourceVerificationStatus;
  readonly lastVerifiedAt: string | null;
  readonly supersededBySourceId: string | null;
  readonly retractionNote: string | null;
  readonly evidenceAppraisal: SourceEvidenceAppraisal | null;
  readonly abntCitation: string;
  readonly vancouverCitation: string;
}

export interface RenameCatalogItem {
  readonly id: string;
  readonly activeIngredient: string;
  readonly presentation: string;
  readonly concentration: string | null;
  readonly pharmaceuticalForm: string;
  readonly financingComponent: string;
  readonly classificationCode: string | null;
  readonly plannedIndication: string | null;
  readonly dispensingRestrictions: string | null;
  readonly pcdtReference: string | null;
  readonly renameVersion: string;
  readonly effectiveDate: string | null;
  readonly verificationStatus: SourceVerificationStatus;
  readonly lastVerifiedAt: string | null;
}

export interface GuidelineAlgorithmItem {
  readonly id: string;
  readonly diseaseId: string | null;
  readonly specialtyId: string;
  readonly specialtyName: string;
  readonly title: string;
  readonly description: string | null;
  readonly originType: AlgorithmOriginType;
  readonly sourceId: string;
  readonly sourceTitle: string;
  readonly sourceInstitution: string;
  readonly sourceUrl: string | null;
  readonly sourceLocationNote: string | null;
  readonly versionLabel: string | null;
  readonly publishedDate: string | null;
  readonly lastVerifiedAt: string | null;
  readonly licenseNote: string | null;
  readonly allowDownloadPrint: boolean;
  readonly externalUrl: string | null;
  readonly diagramDefinition: string | null;
  readonly isClinicallyReviewed: boolean;
}

export interface DiseaseClaimEvidenceItem {
  readonly id: string;
  readonly diseaseId: string;
  readonly sectionId: string | null;
  readonly statementText: string;
  readonly recommendationSummary: string | null;
  readonly originalScaleLabel: string | null;
  readonly evidenceQualityLabel: string | null;
  readonly strengthLabel: string | null;
  readonly sortOrder: number;
  readonly links: readonly {
    readonly linkId: string;
    readonly sourceId: string;
    readonly sourceTitle: string;
    readonly sourceInstitution: string;
    readonly sourceVersionLabel?: string | null;
    readonly sourcePublicationYear?: number | null;
    readonly sourceUrl: string | null;
    readonly doi: string | null;
    readonly pmid: string | null;
    readonly verificationStatus: SourceVerificationStatus;
    readonly lastVerifiedAt: string | null;
    readonly retractionNote?: string | null;
    readonly hasPosteriorUpdateAlert?: boolean;
    readonly abntCitation: string;
    readonly vancouverCitation: string;
    readonly precision: LocationPrecision;
    readonly locationSummary: string;
    readonly deepLinkUrl: string | null;
    readonly locatorInstructions: string | null;
    readonly excerptNote: string | null;
  }[];
}

export interface BrazilianApplicabilityItem {
  readonly id: string;
  readonly diseaseId: string | null;
  readonly claimId: string | null;
  readonly alignmentStatus: BrazilianAlignmentStatus;
  readonly internationalEvidenceNote: string | null;
  readonly internationalRecommendationNote: string | null;
  readonly brazilianSocietyNote: string | null;
  readonly msProtocolNote: string | null;
  readonly anvisaRegulatoryStatus: string | null;
  readonly susIncorporationStatus: string | null;
  readonly susAvailabilityNote: string | null;
  readonly divergenceSummary: string | null;
  readonly nationalSourceId: string | null;
  readonly nationalSourceTitle?: string | null;
  readonly nationalSourceInstitution?: string | null;
  readonly nationalSourceVersion?: string | null;
  readonly nationalSourceUrl?: string | null;
  readonly lastVerifiedAt: string | null;
}

export interface MonitoringEventItem {
  readonly id: string;
  readonly sourceId: string | null;
  readonly organizationId: string | null;
  readonly specialtyId: string | null;
  readonly eventType: string;
  readonly impactLevel: MonitoringImpactLevel;
  readonly status: MonitoringEventStatus;
  readonly title: string;
  readonly summary: string;
  readonly externalReferenceUrl: string | null;
  readonly externalIdentifier: string | null;
  readonly impactedDiseaseIds: readonly string[];
  readonly detectedAt: string;
  readonly verifiedAt: string | null;
  readonly resolvedAt: string | null;
  readonly resolutionNotes: string | null;
}

function assertEditorial(actor: AuthenticatedActorContext): void {
  if (!EDITORIAL_ROLES.includes(actor.role)) {
    throw new AdminServiceError(403, "FORBIDDEN", "Permissão editorial insuficiente.");
  }
}

function assertReviewer(actor: AuthenticatedActorContext): void {
  if (!REVIEWER_ROLES.includes(actor.role)) {
    throw new AdminServiceError(
      403,
      "FORBIDDEN_REVIEWER_ONLY",
      "Apenas revisores clínicos ou administradores podem executar esta ação.",
    );
  }
}

function mapSourceItem(
  row: typeof sources.$inferSelect,
): EnrichedScientificSourceItem {
  const accessedAt = row.accessedAt.toISOString();
  const citationInput = {
    title: row.title,
    institution: row.institution,
    authors: row.authors,
    journalOrPublisher: row.journalOrPublisher,
    volume: row.volume,
    issue: row.issue,
    pages: row.pages,
    publicationYear: row.publicationYear,
    versionLabel: row.versionLabel,
    doi: row.doi,
    pmid: row.pmid,
    pmcid: row.pmcid,
    nctId: row.nctId,
    url: row.url,
    accessedAt,
  };

  return {
    id: row.id,
    title: row.title,
    institution: row.institution,
    authors: row.authors ?? null,
    journalOrPublisher: row.journalOrPublisher ?? null,
    volume: row.volume ?? null,
    issue: row.issue ?? null,
    pages: row.pages ?? null,
    publicationYear: row.publicationYear,
    versionLabel: row.versionLabel ?? null,
    scope: row.scope as SourceScope,
    sourceType: row.sourceType,
    evidenceCategory: (row.evidenceCategory as EvidenceCategory | null) ?? null,
    doi: row.doi ?? null,
    pmid: row.pmid ?? null,
    pmcid: row.pmcid ?? null,
    nctId: row.nctId ?? null,
    issn: row.issn ?? null,
    url: row.url ?? null,
    accessedAt,
    verificationStatus: row.verificationStatus as SourceVerificationStatus,
    lastVerifiedAt: row.lastVerifiedAt ? row.lastVerifiedAt.toISOString() : null,
    supersededBySourceId: row.supersededBySourceId ?? null,
    retractionNote: row.retractionNote ?? null,
    evidenceAppraisal: row.evidenceAppraisal ?? null,
    abntCitation: formatAbntCitation(citationInput),
    vancouverCitation: formatVancouverCitation(citationInput),
  };
}

/**
 * Busca publica/editorial unificada da camada de Inteligencia Cientifica (/evidencias):
 * retorna organizacoes/sociedades/periodicos/bases, fontes verificadas (com ABNT/Vancouver),
 * entradas RENAME/SUS e algoritmos revisados, respeitando integralmente FORCE RLS.
 */
export async function searchScientificIntelligence(
  actor: VerifiedActorContext,
  filters: {
    readonly query?: string;
    readonly specialtySlug?: string;
    readonly scope?: SourceScope;
    readonly orgKind?: SourceOrganizationKind;
    readonly evidenceCategory?: EvidenceCategory;
    readonly susComponent?: string;
  } = {},
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly specialties: readonly { id: string; slug: string; name: string }[];
  readonly organizations: readonly ScientificOrganizationItem[];
  readonly sources: readonly EnrichedScientificSourceItem[];
  readonly renameEntries: readonly RenameCatalogItem[];
  readonly algorithms: readonly GuidelineAlgorithmItem[];
  readonly stats: {
    readonly totalOrganizations: number;
    readonly verifiedOrganizations: number;
    readonly totalSources: number;
    readonly totalRenameEntries: number;
    readonly totalAlgorithms: number;
  };
}> {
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

      const selectedSpecialty = filters.specialtySlug
        ? spRows.find((s) => s.slug === filters.specialtySlug)
        : undefined;

      // 1. Organizações (com filtro por especialidade, escopo, tipo e busca)
      let orgIdsFilter: string[] | null = null;
      if (selectedSpecialty) {
        const links = await tx
          .select({ orgId: sourceOrganizationSpecialties.organizationId })
          .from(sourceOrganizationSpecialties)
          .where(eq(sourceOrganizationSpecialties.specialtyId, selectedSpecialty.id));
        orgIdsFilter = links.map((l) => l.orgId);
      }

      const orgConditions = [eq(sourceOrganizations.isActive, true)];
      if (filters.scope) {
        orgConditions.push(eq(sourceOrganizations.scope, filters.scope));
      }
      if (filters.orgKind) {
        orgConditions.push(eq(sourceOrganizations.kind, filters.orgKind));
      }
      if (filters.query && filters.query.trim()) {
        const pattern = `%${filters.query.trim()}%`;
        orgConditions.push(
          or(
            ilike(sourceOrganizations.name, pattern),
            ilike(sourceOrganizations.acronym, pattern),
            ilike(sourceOrganizations.description, pattern),
          )!,
        );
      }

      const orgRows =
        orgIdsFilter !== null && orgIdsFilter.length === 0
          ? []
          : await tx
              .select()
              .from(sourceOrganizations)
              .where(
                and(
                  ...orgConditions,
                  ...(orgIdsFilter
                    ? [inArray(sourceOrganizations.id, orgIdsFilter)]
                    : []),
                ),
              )
              .orderBy(asc(sourceOrganizations.scope), asc(sourceOrganizations.name))
              .limit(200);

      const allOrgIds = orgRows.map((o) => o.id);
      const orgSpLinks =
        allOrgIds.length > 0
          ? await tx
              .select({
                organizationId: sourceOrganizationSpecialties.organizationId,
                specialtyName: specialties.name,
              })
              .from(sourceOrganizationSpecialties)
              .innerJoin(
                specialties,
                eq(sourceOrganizationSpecialties.specialtyId, specialties.id),
              )
              .where(
                inArray(sourceOrganizationSpecialties.organizationId, allOrgIds),
              )
              .orderBy(asc(specialties.name))
          : [];

      const spNamesByOrg = new Map<string, string[]>();
      for (const link of orgSpLinks) {
        const arr = spNamesByOrg.get(link.organizationId) ?? [];
        arr.push(link.specialtyName);
        spNamesByOrg.set(link.organizationId, arr);
      }

      // 2. Fontes científicas (public.sources)
      const srcConditions = [];
      if (filters.scope) srcConditions.push(eq(sources.scope, filters.scope));
      if (filters.evidenceCategory) {
        srcConditions.push(eq(sources.evidenceCategory, filters.evidenceCategory));
      }
      if (filters.query && filters.query.trim()) {
        const pattern = `%${filters.query.trim()}%`;
        srcConditions.push(
          or(
            ilike(sources.title, pattern),
            ilike(sources.institution, pattern),
            ilike(sources.authors, pattern),
            ilike(sources.doi, pattern),
            ilike(sources.pmid, pattern),
          )!,
        );
      }

      const sourceRows = await tx
        .select()
        .from(sources)
        .where(srcConditions.length > 0 ? and(...srcConditions) : undefined)
        .orderBy(desc(sources.publicationYear), asc(sources.title))
        .limit(100);

      // 3. RENAME / SUS (RLS já limita anônimo/reader a verified)
      const renameConditions = [];
      if (filters.susComponent) {
        renameConditions.push(
          eq(
            renameEntries.financingComponent,
            filters.susComponent as typeof renameEntries.$inferSelect.financingComponent,
          ),
        );
      }
      if (filters.query && filters.query.trim()) {
        const pattern = `%${filters.query.trim()}%`;
        renameConditions.push(
          or(
            ilike(renameEntries.activeIngredient, pattern),
            ilike(renameEntries.presentation, pattern),
            ilike(renameEntries.pcdtReference, pattern),
          )!,
        );
      }

      const renameRows = await tx
        .select()
        .from(renameEntries)
        .where(renameConditions.length > 0 ? and(...renameConditions) : undefined)
        .orderBy(asc(renameEntries.activeIngredient))
        .limit(100);

      // 4. Algoritmos (RLS já limita anônimo/reader a is_clinically_reviewed = true)
      const algConditions = [];
      if (selectedSpecialty) {
        algConditions.push(eq(guidelineAlgorithms.specialtyId, selectedSpecialty.id));
      }
      if (filters.query && filters.query.trim()) {
        const pattern = `%${filters.query.trim()}%`;
        algConditions.push(
          or(
            ilike(guidelineAlgorithms.title, pattern),
            ilike(guidelineAlgorithms.description, pattern),
          )!,
        );
      }

      const algRows = await tx
        .select({
          alg: guidelineAlgorithms,
          specialtyName: specialties.name,
          sourceTitle: sources.title,
          sourceInstitution: sources.institution,
          sourceUrl: sources.url,
        })
        .from(guidelineAlgorithms)
        .innerJoin(
          specialties,
          eq(guidelineAlgorithms.specialtyId, specialties.id),
        )
        .innerJoin(sources, eq(guidelineAlgorithms.sourceId, sources.id))
        .where(algConditions.length > 0 ? and(...algConditions) : undefined)
        .orderBy(desc(guidelineAlgorithms.updatedAt))
        .limit(60);

      const [orgStats] = await tx
        .select({
          total: sql<number>`count(*)::int`,
          verified: sql<number>`count(*) FILTER (WHERE ${sourceOrganizations.verificationStatus} = 'verified')::int`,
        })
        .from(sourceOrganizations)
        .where(eq(sourceOrganizations.isActive, true));

      return {
        specialties: spRows,
        organizations: orgRows.map((o) => ({
          id: o.id,
          slug: o.slug,
          acronym: o.acronym ?? null,
          name: o.name,
          kind: o.kind as SourceOrganizationKind,
          scope: o.scope as SourceScope,
          countryCode: o.countryCode ?? null,
          officialUrl: o.officialUrl ?? null,
          issn: o.issn ?? null,
          description: o.description ?? null,
          verificationStatus: o.verificationStatus as SourceVerificationStatus,
          lastVerifiedAt: o.lastVerifiedAt ? o.lastVerifiedAt.toISOString() : null,
          httpStatusCode: o.httpStatusCode ?? null,
          specialtyNames: spNamesByOrg.get(o.id) ?? [],
        })),
        sources: sourceRows.map(mapSourceItem),
        renameEntries: renameRows.map((r) => ({
          id: r.id,
          activeIngredient: r.activeIngredient,
          presentation: r.presentation,
          concentration: r.concentration ?? null,
          pharmaceuticalForm: r.pharmaceuticalForm,
          financingComponent: r.financingComponent,
          classificationCode: r.classificationCode ?? null,
          plannedIndication: r.plannedIndication ?? null,
          dispensingRestrictions: r.dispensingRestrictions ?? null,
          pcdtReference: r.pcdtReference ?? null,
          renameVersion: r.renameVersion,
          effectiveDate: r.effectiveDate ?? null,
          verificationStatus: r.verificationStatus as SourceVerificationStatus,
          lastVerifiedAt: r.lastVerifiedAt ? r.lastVerifiedAt.toISOString() : null,
        })),
        algorithms: algRows.map(({ alg, specialtyName, sourceTitle, sourceInstitution, sourceUrl }) => ({
          id: alg.id,
          diseaseId: alg.diseaseId ?? null,
          specialtyId: alg.specialtyId,
          specialtyName,
          title: alg.title,
          description: alg.description ?? null,
          originType: alg.originType as AlgorithmOriginType,
          sourceId: alg.sourceId,
          sourceTitle,
          sourceInstitution,
          sourceUrl: sourceUrl ?? null,
          sourceLocationNote: alg.sourceLocationNote ?? null,
          versionLabel: alg.versionLabel ?? null,
          publishedDate: alg.publishedDate ?? null,
          lastVerifiedAt: alg.lastVerifiedAt ? alg.lastVerifiedAt.toISOString() : null,
          licenseNote: alg.licenseNote ?? null,
          allowDownloadPrint: alg.allowDownloadPrint,
          externalUrl: alg.externalUrl ?? null,
          diagramDefinition: alg.diagramDefinition ?? null,
          isClinicallyReviewed: alg.isClinicallyReviewed,
        })),
        stats: {
          totalOrganizations: Number(orgStats?.total ?? 0),
          verifiedOrganizations: Number(orgStats?.verified ?? 0),
          totalSources: sourceRows.length,
          totalRenameEntries: renameRows.length,
          totalAlgorithms: algRows.length,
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

/**
 * Enriquecimento cientifico de uma fonte em public.sources (metadados ABNT/Vancouver,
 * DOI/PMID/PMCID/NCT, categoria de evidencia e avaliacao metodologica GRADE/AGREE II/COR-LOE).
 */
export async function enrichSourceScientificMetadata(
  actor: AuthenticatedActorContext,
  sourceId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<EnrichedScientificSourceItem> {
  assertEditorial(actor);
  const parsed = enrichSourceMetadataSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Metadados científicos inválidos.",
    );
  }
  const input = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const updatePayload: Partial<typeof sources.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (input.organizationId !== undefined) updatePayload.organizationId = input.organizationId;
      if (input.scope !== undefined) updatePayload.scope = input.scope;
      if (input.evidenceCategory !== undefined) updatePayload.evidenceCategory = input.evidenceCategory;
      if (input.journalOrPublisher !== undefined) updatePayload.journalOrPublisher = input.journalOrPublisher;
      if (input.volume !== undefined) updatePayload.volume = input.volume;
      if (input.issue !== undefined) updatePayload.issue = input.issue;
      if (input.pages !== undefined) updatePayload.pages = input.pages;
      if (input.pmid !== undefined) updatePayload.pmid = input.pmid;
      if (input.pmcid !== undefined) updatePayload.pmcid = input.pmcid;
      if (input.nctId !== undefined) updatePayload.nctId = input.nctId;
      if (input.issn !== undefined) updatePayload.issn = input.issn;
      if (input.isbn !== undefined) updatePayload.isbn = input.isbn;
      if (input.publishedDate !== undefined) updatePayload.publishedDate = input.publishedDate;
      if (input.lastUpdatedDate !== undefined) updatePayload.lastUpdatedDate = input.lastUpdatedDate;
      if (input.supersededBySourceId !== undefined) updatePayload.supersededBySourceId = input.supersededBySourceId;
      if (input.retractionNote !== undefined) updatePayload.retractionNote = input.retractionNote;
      if (input.evidenceAppraisal !== undefined) updatePayload.evidenceAppraisal = input.evidenceAppraisal;
      if (input.verificationStatus !== undefined && REVIEWER_ROLES.includes(actor.role)) {
        updatePayload.verificationStatus = input.verificationStatus;
        updatePayload.lastVerifiedAt = new Date();
        updatePayload.lastVerifiedBy = actor.actorId;
      }

      const [updated] = await tx
        .update(sources)
        .set(updatePayload)
        .where(eq(sources.id, sourceId))
        .returning();

      if (!updated) {
        throw new AdminServiceError(
          403,
          "SOURCE_UPDATE_FORBIDDEN_OR_NOT_FOUND",
          "Fonte não encontrada ou bloqueada para alteração por estar vinculada a capítulo publicado.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "source.scientific_metadata_updated",
        entityType: "source",
        entityId: sourceId,
        metadata: { fields: Object.keys(input) },
      });

      return mapSourceItem(updated);
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

/**
 * Executa verificacao documental real de uma fonte (HTTP + Crossref se houver DOI),
 * grava historico imutavel em `source_verification_logs` e gera alerta de monitoramento
 * caso detecte retratacao ou falha critica — SEM publicar nem alterar capitulos automaticamente.
 */
export async function verifyScientificSourceDocument(
  actor: AuthenticatedActorContext,
  sourceId: string,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly verificationStatus: SourceVerificationStatus;
  readonly httpStatusCode: number | null;
  readonly lastVerifiedAt: string;
  readonly notes: string;
  readonly monitoringAlertCreated: boolean;
}> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  const sourceRow = await withActorTransaction(
    actor,
    async (tx) => {
      const [row] = await tx
        .select()
        .from(sources)
        .where(eq(sources.id, sourceId))
        .limit(1);
      return row ?? null;
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  if (!sourceRow) {
    throw new AdminServiceError(404, "SOURCE_NOT_FOUND", "Fonte científica não encontrada.");
  }

  let nextStatus: SourceVerificationStatus = "incomplete_metadata";
  let httpStatusCode: number | null = null;
  let notes = "Fonte sem URL oficial ou DOI verificável.";
  let retractionDetected = false;

  if (sourceRow.doi) {
    try {
      const crossref = await lookupCrossrefByDoi(sourceRow.doi);
      if (crossref?.isRetractedFlag) {
        retractionDetected = true;
        nextStatus = "retracted";
        notes = "Alerta Crossref: DOI sinalizado com atualização/retratação. Revisão humana imediata necessária.";
      } else if (crossref) {
        nextStatus = "verified";
        httpStatusCode = 200;
        notes = `DOI confirmado via Crossref (${crossref.journalOrInstitution ?? "registro oficial"}).`;
      }
    } catch {
      // Fallback para verificacao direta da URL
    }
  }

  if (!retractionDetected && sourceRow.url) {
    const probe = await verifyExternalDocumentUrl(sourceRow.url);
    httpStatusCode = probe.httpStatusCode;
    if (nextStatus !== "verified" || probe.status === "verification_failed") {
      nextStatus = probe.status;
      notes = probe.notes;
    }
  }

  const now = new Date();
  let monitoringAlertCreated = false;

  await withActorTransaction(
    actor,
    async (tx) => {
      await tx.insert(sourceVerificationLogs).values({
        sourceId,
        previousStatus: sourceRow.verificationStatus,
        newStatus: nextStatus,
        httpStatusCode,
        verificationMethod: sourceRow.doi ? "crossref_and_http_probe" : "http_probe",
        notes,
        verifiedBy: actor.actorId,
        verifiedAt: now,
      });

      if (REVIEWER_ROLES.includes(actor.role)) {
        await tx
          .update(sources)
          .set({
            verificationStatus: nextStatus,
            lastVerifiedAt: now,
            lastVerifiedBy: actor.actorId,
            updatedAt: now,
          })
          .where(eq(sources.id, sourceId));
      }

      // Se houver retratacao ou falha de verificacao, abre evento de monitoramento automaticamente
      if (retractionDetected || nextStatus === "verification_failed") {
        const linkedDiseases = await tx
          .select({ entityId: contentSources.entityId })
          .from(contentSources)
          .where(
            and(
              eq(contentSources.entityType, "disease"),
              eq(contentSources.sourceId, sourceId),
            ),
          );

        const dedupKey = `${retractionDetected ? "retraction" : "verify_fail"}:${sourceId}:${now.toISOString().slice(0, 10)}`;
        const inserted = await tx
          .insert(scientificMonitoringEvents)
          .values({
            sourceId,
            eventType: retractionDetected ? "retraction" : "verification_failure",
            impactLevel: retractionDetected ? "critical" : "moderate",
            status: "alert_opened",
            title: retractionDetected
              ? `Possível retratação detectada: ${sourceRow.title}`
              : `Falha na verificação documental: ${sourceRow.title}`,
            summary: notes,
            externalReferenceUrl: sourceRow.url ?? null,
            externalIdentifier: sourceRow.doi ?? sourceRow.pmid ?? null,
            dedupKey,
            impactedDiseaseIds: linkedDiseases.map((d) => d.entityId),
            verifiedAt: now,
          })
          .onConflictDoNothing({ target: scientificMonitoringEvents.dedupKey })
          .returning({ id: scientificMonitoringEvents.id });

        monitoringAlertCreated = inserted.length > 0;
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "source.document_verified",
        entityType: "source",
        entityId: sourceId,
        metadata: { nextStatus, httpStatusCode, monitoringAlertCreated },
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );

  return {
    verificationStatus: nextStatus,
    httpStatusCode,
    lastVerifiedAt: now.toISOString(),
    notes,
    monitoringAlertCreated,
  };
}

/**
 * Carrega afirmacoes clinicas, localizacoes exatas, aplicabilidade brasileira e algoritmos de uma doenca.
 */
export async function getDiseaseEvidenceBundle(
  actor: VerifiedActorContext,
  diseaseId: string,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly claims: readonly DiseaseClaimEvidenceItem[];
  readonly applicability: readonly BrazilianApplicabilityItem[];
  readonly algorithms: readonly GuidelineAlgorithmItem[];
}> {
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const claimRows = await tx
        .select()
        .from(clinicalClaims)
        .where(eq(clinicalClaims.diseaseId, diseaseId))
        .orderBy(asc(clinicalClaims.sortOrder), asc(clinicalClaims.createdAt));

      const claimIds = claimRows.map((c) => c.id);
      const linkRows =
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

      const linkedSourceIds = Array.from(
        new Set(linkRows.map((r) => r.source.id)),
      );
      const alertRows =
        linkedSourceIds.length > 0 &&
        actor.kind === "authenticated" &&
        EDITORIAL_ROLES.includes(actor.role)
          ? await tx
              .select({ sourceId: scientificMonitoringEvents.sourceId })
              .from(scientificMonitoringEvents)
              .where(
                and(
                  inArray(scientificMonitoringEvents.sourceId, linkedSourceIds),
                  notInArray(scientificMonitoringEvents.status, [
                    "resolved",
                    "dismissed",
                  ]),
                ),
              )
          : [];
      const openAlertSourceIds = new Set(
        alertRows
          .map((r) => r.sourceId)
          .filter((id): id is string => Boolean(id)),
      );

      const linksByClaim = new Map<string, DiseaseClaimEvidenceItem["links"][number][]>();
      for (const { link, source } of linkRows) {
        const mappedSource = mapSourceItem(source);
        const list = linksByClaim.get(link.claimId) ?? [];
        list.push({
          linkId: link.id,
          sourceId: source.id,
          sourceTitle: source.title,
          sourceInstitution: source.institution,
          sourceVersionLabel: source.versionLabel ?? null,
          sourcePublicationYear: source.publicationYear,
          sourceUrl: source.url ?? null,
          doi: source.doi ?? null,
          pmid: source.pmid ?? null,
          verificationStatus: mappedSource.verificationStatus,
          lastVerifiedAt: mappedSource.lastVerifiedAt,
          retractionNote: source.retractionNote ?? null,
          hasPosteriorUpdateAlert:
            openAlertSourceIds.has(source.id) ||
            Boolean(source.supersededBySourceId) ||
            source.verificationStatus === "retracted" ||
            source.verificationStatus === "superseded",
          abntCitation: mappedSource.abntCitation,
          vancouverCitation: mappedSource.vancouverCitation,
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
          deepLinkUrl: link.deepLinkUrl ?? source.url ?? null,
          locatorInstructions: link.locatorInstructions ?? null,
          excerptNote: link.excerptNote ?? null,
        });
        linksByClaim.set(link.claimId, list);
      }

      const appRows = await tx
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

      const natSrcIds = Array.from(
        new Set(
          appRows
            .map((a) => a.nationalSourceId)
            .filter((id): id is string => Boolean(id)),
        ),
      );
      const natSrcRows =
        natSrcIds.length > 0
          ? await tx
              .select({
                id: sources.id,
                title: sources.title,
                institution: sources.institution,
                versionLabel: sources.versionLabel,
                url: sources.url,
              })
              .from(sources)
              .where(inArray(sources.id, natSrcIds))
          : [];
      const natSrcById = new Map(natSrcRows.map((s) => [s.id, s]));

      const algRows = await tx
        .select({
          alg: guidelineAlgorithms,
          specialtyName: specialties.name,
          sourceTitle: sources.title,
          sourceInstitution: sources.institution,
          sourceUrl: sources.url,
        })
        .from(guidelineAlgorithms)
        .innerJoin(
          specialties,
          eq(guidelineAlgorithms.specialtyId, specialties.id),
        )
        .innerJoin(sources, eq(guidelineAlgorithms.sourceId, sources.id))
        .where(eq(guidelineAlgorithms.diseaseId, diseaseId))
        .orderBy(desc(guidelineAlgorithms.updatedAt));

      return {
        claims: claimRows.map((c) => ({
          id: c.id,
          diseaseId: c.diseaseId,
          sectionId: c.sectionId ?? null,
          statementText: c.statementText,
          recommendationSummary: c.recommendationSummary ?? null,
          originalScaleLabel: c.originalScaleLabel ?? null,
          evidenceQualityLabel: c.evidenceQualityLabel ?? null,
          strengthLabel: c.strengthLabel ?? null,
          sortOrder: c.sortOrder,
          links: linksByClaim.get(c.id) ?? [],
        })),
        applicability: appRows.map((a) => {
          const nat = a.nationalSourceId
            ? natSrcById.get(a.nationalSourceId)
            : undefined;
          return {
            id: a.id,
            diseaseId: a.diseaseId ?? null,
            claimId: a.claimId ?? null,
            alignmentStatus: a.alignmentStatus as BrazilianAlignmentStatus,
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
            nationalSourceTitle: nat?.title ?? null,
            nationalSourceInstitution: nat?.institution ?? null,
            nationalSourceVersion: nat?.versionLabel ?? null,
            nationalSourceUrl: nat?.url ?? null,
            lastVerifiedAt: a.lastVerifiedAt ? a.lastVerifiedAt.toISOString() : null,
          };
        }),
        algorithms: algRows.map(
          ({ alg, specialtyName, sourceTitle, sourceInstitution, sourceUrl }) => ({
            id: alg.id,
            diseaseId: alg.diseaseId ?? null,
            specialtyId: alg.specialtyId,
            specialtyName,
            title: alg.title,
            description: alg.description ?? null,
            originType: alg.originType as AlgorithmOriginType,
            sourceId: alg.sourceId,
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
            isClinicallyReviewed: alg.isClinicallyReviewed,
          }),
        ),
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function createClinicalClaim(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorial(actor);
  const parsed = createClinicalClaimSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Afirmação clínica inválida.",
    );
  }
  const input = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(clinicalClaims)
        .values({
          diseaseId: input.diseaseId,
          sectionId: input.sectionId ?? null,
          statementText: input.statementText,
          recommendationSummary: input.recommendationSummary ?? null,
          originalScaleLabel: input.originalScaleLabel ?? null,
          evidenceQualityLabel: input.evidenceQualityLabel ?? null,
          strengthLabel: input.strengthLabel ?? null,
          sortOrder: input.sortOrder,
          createdBy: actor.actorId,
        })
        .returning({ id: clinicalClaims.id });

      if (!created) {
        throw new AdminServiceError(500, "CLAIM_CREATE_FAILED", "Erro ao criar afirmação.");
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "evidence.claim_created",
        entityType: "disease",
        entityId: input.diseaseId,
        metadata: { claimId: created.id },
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

export async function attachClaimSourceLocation(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorial(actor);
  const parsed = createClaimSourceLinkSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Vínculo de localização inválido.",
    );
  }
  const input = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(claimSourceLinks)
        .values({
          claimId: input.claimId,
          sourceId: input.sourceId,
          precision: input.precision,
          documentPage: input.documentPage ?? null,
          viewerPage: input.viewerPage ?? null,
          sectionLabel: input.sectionLabel ?? null,
          subsectionLabel: input.subsectionLabel ?? null,
          paragraphLabel: input.paragraphLabel ?? null,
          recommendationNumber: input.recommendationNumber ?? null,
          tableLabel: input.tableLabel ?? null,
          figureLabel: input.figureLabel ?? null,
          supplementLabel: input.supplementLabel ?? null,
          lineReference: input.lineReference ?? null,
          deepLinkUrl: input.deepLinkUrl ?? null,
          locatorInstructions: input.locatorInstructions ?? null,
          excerptNote: input.excerptNote ?? null,
        })
        .returning({ id: claimSourceLinks.id });

      if (!created) {
        throw new AdminServiceError(500, "CLAIM_LINK_FAILED", "Erro ao vincular localização.");
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "evidence.claim_source_linked",
        entityType: "clinical_claim",
        entityId: input.claimId,
        metadata: { sourceId: input.sourceId, precision: input.precision },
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

export function isGenericPortalIndexUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const normalized = url.trim().replace(/\/+$/, "").toLowerCase();
  return normalized.endsWith(
    "/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
  );
}

export async function createBrazilianApplicabilityAssessment(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorial(actor);
  const parsed = upsertBrazilianApplicabilitySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Avaliação de aplicabilidade brasileira inválida.",
    );
  }
  const input = parsed.data;
  if (input.alignmentStatus === "aligned" && !input.nationalSourceId) {
    throw new AdminServiceError(
      422,
      "ALIGNED_REQUIRES_NATIONAL_SOURCE",
      "Classificação 'aligned' exige documento nacional brasileiro específico vinculado em nationalSourceId.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      if (input.alignmentStatus === "aligned" && input.nationalSourceId) {
        const [natSrc] = await tx
          .select({
            id: sources.id,
            scope: sources.scope,
            url: sources.url,
            verificationStatus: sources.verificationStatus,
          })
          .from(sources)
          .where(eq(sources.id, input.nationalSourceId))
          .limit(1);

        if (
          !natSrc ||
          natSrc.scope !== "national_br" ||
          natSrc.verificationStatus === "retracted" ||
          natSrc.verificationStatus === "superseded" ||
          isGenericPortalIndexUrl(natSrc.url)
        ) {
          throw new AdminServiceError(
            422,
            "ALIGNED_REQUIRES_VALID_NATIONAL_DOCUMENT",
            "Classificação 'aligned' exige documento nacional brasileiro específico, ativo e não substituído/retratado.",
          );
        }
      }

      const [created] = await tx
        .insert(brazilianApplicabilityAssessments)
        .values({
          diseaseId: input.diseaseId ?? null,
          claimId: input.claimId ?? null,
          alignmentStatus: input.alignmentStatus,
          internationalEvidenceNote: input.internationalEvidenceNote ?? null,
          internationalRecommendationNote:
            input.internationalRecommendationNote ?? null,
          brazilianSocietyNote: input.brazilianSocietyNote ?? null,
          msProtocolNote: input.msProtocolNote ?? null,
          anvisaRegulatoryStatus: input.anvisaRegulatoryStatus ?? null,
          susIncorporationStatus: input.susIncorporationStatus ?? null,
          susAvailabilityNote: input.susAvailabilityNote ?? null,
          divergenceSummary: input.divergenceSummary ?? null,
          nationalSourceId: input.nationalSourceId ?? null,
          lastVerifiedAt: REVIEWER_ROLES.includes(actor.role) ? new Date() : null,
          verifiedBy: REVIEWER_ROLES.includes(actor.role) ? actor.actorId : null,
        })
        .returning({ id: brazilianApplicabilityAssessments.id });

      if (!created) {
        throw new AdminServiceError(500, "APPLICABILITY_CREATE_FAILED", "Erro ao salvar aplicabilidade.");
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "evidence.brazilian_applicability_recorded",
        entityType: input.diseaseId ? "disease" : "clinical_claim",
        entityId: input.diseaseId ?? input.claimId ?? created.id,
        metadata: {
          alignmentStatus: input.alignmentStatus,
          nationalSourceId: input.nationalSourceId ?? null,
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

export async function updateClaimSourceLocation(
  actor: AuthenticatedActorContext,
  linkId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string; readonly precision: LocationPrecision }> {
  assertEditorial(actor);
  const parsed = updateClaimSourceLinkSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Atualização de localização inválida.",
    );
  }
  const input = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [existing] = await tx
        .select({
          id: claimSourceLinks.id,
          claimId: claimSourceLinks.claimId,
          sourceId: claimSourceLinks.sourceId,
          precision: claimSourceLinks.precision,
        })
        .from(claimSourceLinks)
        .where(eq(claimSourceLinks.id, linkId))
        .limit(1);

      if (!existing) {
        throw new AdminServiceError(
          404,
          "CLAIM_LINK_NOT_FOUND",
          "Vínculo de localização não encontrado.",
        );
      }

      const [updated] = await tx
        .update(claimSourceLinks)
        .set({
          sourceId: input.sourceId ?? existing.sourceId,
          precision: input.precision,
          documentPage: input.documentPage ?? null,
          viewerPage: input.viewerPage ?? null,
          sectionLabel: input.sectionLabel ?? null,
          subsectionLabel: input.subsectionLabel ?? null,
          paragraphLabel: input.paragraphLabel ?? null,
          recommendationNumber: input.recommendationNumber ?? null,
          tableLabel: input.tableLabel ?? null,
          figureLabel: input.figureLabel ?? null,
          supplementLabel: input.supplementLabel ?? null,
          lineReference: input.lineReference ?? null,
          deepLinkUrl: input.deepLinkUrl ?? null,
          locatorInstructions: input.locatorInstructions ?? null,
          excerptNote: input.excerptNote ?? null,
        })
        .where(eq(claimSourceLinks.id, linkId))
        .returning({ id: claimSourceLinks.id, precision: claimSourceLinks.precision });

      if (!updated) {
        throw new AdminServiceError(
          403,
          "CLAIM_LINK_UPDATE_FORBIDDEN",
          "Não foi possível atualizar a localização (capítulo publicado protegido).",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "evidence.claim_source_location_updated",
        entityType: "clinical_claim",
        entityId: existing.claimId,
        metadata: {
          linkId,
          previousPrecision: existing.precision,
          newPrecision: input.precision,
          previousSourceId: existing.sourceId,
          newSourceId: input.sourceId ?? existing.sourceId,
        },
      });

      return { id: updated.id, precision: updated.precision as LocationPrecision };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function updateBrazilianApplicabilityAssessment(
  actor: AuthenticatedActorContext,
  assessmentId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string; readonly alignmentStatus: BrazilianAlignmentStatus }> {
  assertEditorial(actor);
  const parsed = updateBrazilianApplicabilitySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Atualização de aplicabilidade inválida.",
    );
  }
  const input = parsed.data;
  if (input.alignmentStatus === "aligned" && !input.nationalSourceId) {
    throw new AdminServiceError(
      422,
      "ALIGNED_REQUIRES_NATIONAL_SOURCE",
      "Classificação 'aligned' exige documento nacional brasileiro específico vinculado em nationalSourceId.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [existing] = await tx
        .select({
          id: brazilianApplicabilityAssessments.id,
          claimId: brazilianApplicabilityAssessments.claimId,
          diseaseId: brazilianApplicabilityAssessments.diseaseId,
          alignmentStatus: brazilianApplicabilityAssessments.alignmentStatus,
          nationalSourceId: brazilianApplicabilityAssessments.nationalSourceId,
        })
        .from(brazilianApplicabilityAssessments)
        .where(eq(brazilianApplicabilityAssessments.id, assessmentId))
        .limit(1);

      if (!existing) {
        throw new AdminServiceError(
          404,
          "APPLICABILITY_NOT_FOUND",
          "Avaliação de aplicabilidade brasileira não encontrada.",
        );
      }

      if (input.alignmentStatus === "aligned" && input.nationalSourceId) {
        const [natSrc] = await tx
          .select({
            id: sources.id,
            scope: sources.scope,
            url: sources.url,
            verificationStatus: sources.verificationStatus,
          })
          .from(sources)
          .where(eq(sources.id, input.nationalSourceId))
          .limit(1);

        if (
          !natSrc ||
          natSrc.scope !== "national_br" ||
          natSrc.verificationStatus === "retracted" ||
          natSrc.verificationStatus === "superseded" ||
          isGenericPortalIndexUrl(natSrc.url)
        ) {
          throw new AdminServiceError(
            422,
            "ALIGNED_REQUIRES_VALID_NATIONAL_DOCUMENT",
            "Classificação 'aligned' exige documento nacional brasileiro específico, ativo e não substituído/retratado.",
          );
        }
      }

      const [updated] = await tx
        .update(brazilianApplicabilityAssessments)
        .set({
          alignmentStatus: input.alignmentStatus,
          internationalEvidenceNote: input.internationalEvidenceNote ?? undefined,
          internationalRecommendationNote:
            input.internationalRecommendationNote ?? undefined,
          brazilianSocietyNote: input.brazilianSocietyNote ?? undefined,
          msProtocolNote: input.msProtocolNote ?? undefined,
          anvisaRegulatoryStatus: input.anvisaRegulatoryStatus ?? undefined,
          susIncorporationStatus: input.susIncorporationStatus ?? undefined,
          susAvailabilityNote: input.susAvailabilityNote ?? undefined,
          divergenceSummary:
            input.divergenceSummary !== undefined ? input.divergenceSummary : undefined,
          nationalSourceId:
            input.nationalSourceId !== undefined ? input.nationalSourceId : undefined,
          lastVerifiedAt: REVIEWER_ROLES.includes(actor.role) ? new Date() : undefined,
          verifiedBy: REVIEWER_ROLES.includes(actor.role) ? actor.actorId : undefined,
          updatedAt: new Date(),
        })
        .where(eq(brazilianApplicabilityAssessments.id, assessmentId))
        .returning({
          id: brazilianApplicabilityAssessments.id,
          alignmentStatus: brazilianApplicabilityAssessments.alignmentStatus,
        });

      if (!updated) {
        throw new AdminServiceError(
          403,
          "APPLICABILITY_UPDATE_FORBIDDEN",
          "Não foi possível atualizar a aplicabilidade brasileira.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "evidence.brazilian_applicability_updated",
        entityType: existing.claimId ? "clinical_claim" : "disease",
        entityId: existing.claimId ?? existing.diseaseId ?? assessmentId,
        metadata: {
          assessmentId,
          previousStatus: existing.alignmentStatus,
          newStatus: input.alignmentStatus,
          previousNationalSourceId: existing.nationalSourceId,
          newNationalSourceId: input.nationalSourceId ?? null,
          auditReason: input.auditReason ?? null,
        },
      });

      return {
        id: updated.id,
        alignmentStatus: updated.alignmentStatus as BrazilianAlignmentStatus,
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
 * Marca formalmente uma fonte como substituida por edicao mais recente, preservando
 * todo o historico, gravando log append-only em `source_verification_logs` e abrindo
 * evento de monitoramento para os capitulos impactados (SEM alterar nem publicar snapshots).
 */
export async function markSourceSuperseded(
  actor: AuthenticatedActorContext,
  sourceId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly sourceId: string;
  readonly supersededBySourceId: string;
  readonly monitoringEventId: string;
  readonly impactedDiseaseCount: number;
}> {
  assertReviewer(actor);
  const parsed = markSourceSupersededSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Parâmetros de substituição de fonte inválidos.",
    );
  }
  const { supersededBySourceId, reason, impactLevel } = parsed.data;
  if (sourceId === supersededBySourceId) {
    throw new AdminServiceError(
      422,
      "SELF_SUPERSEDE_FORBIDDEN",
      "Uma fonte não pode substituir a si mesma.",
    );
  }
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [oldSource] = await tx
        .select({
          id: sources.id,
          title: sources.title,
          institution: sources.institution,
          publicationYear: sources.publicationYear,
          verificationStatus: sources.verificationStatus,
        })
        .from(sources)
        .where(eq(sources.id, sourceId))
        .limit(1);

      if (!oldSource) {
        throw new AdminServiceError(404, "SOURCE_NOT_FOUND", "Fonte original não encontrada.");
      }

      const [newSource] = await tx
        .select({
          id: sources.id,
          title: sources.title,
          url: sources.url,
          doi: sources.doi,
          publicationYear: sources.publicationYear,
        })
        .from(sources)
        .where(eq(sources.id, supersededBySourceId))
        .limit(1);

      if (!newSource) {
        throw new AdminServiceError(
          404,
          "SUCCESSOR_SOURCE_NOT_FOUND",
          "Fonte sucessora não encontrada.",
        );
      }

      await tx
        .update(sources)
        .set({
          verificationStatus: "superseded",
          supersededBySourceId,
          lastVerifiedAt: new Date(),
          lastVerifiedBy: actor.actorId,
          updatedAt: new Date(),
        })
        .where(eq(sources.id, sourceId));

      await tx.insert(sourceVerificationLogs).values({
        sourceId,
        previousStatus: oldSource.verificationStatus,
        newStatus: "superseded",
        verificationMethod: "scientific_audit_supersession",
        notes: `${reason} | Sucessora: ${newSource.title} (${newSource.publicationYear})`,
        verifiedBy: actor.actorId,
      });

      const directLinks = await tx
        .select({ entityId: contentSources.entityId })
        .from(contentSources)
        .where(
          and(
            eq(contentSources.entityType, "disease"),
            eq(contentSources.sourceId, sourceId),
          ),
        );
      const claimLinks = await tx
        .select({ diseaseId: clinicalClaims.diseaseId })
        .from(claimSourceLinks)
        .innerJoin(clinicalClaims, eq(claimSourceLinks.claimId, clinicalClaims.id))
        .where(eq(claimSourceLinks.sourceId, sourceId));

      const impactedIds = Array.from(
        new Set([
          ...directLinks.map((d) => d.entityId),
          ...claimLinks.map((c) => c.diseaseId),
        ]),
      );

      const dedupKey = `supersede:${sourceId}:${supersededBySourceId}`;
      const [existingEvent] = await tx
        .select({ id: scientificMonitoringEvents.id })
        .from(scientificMonitoringEvents)
        .where(eq(scientificMonitoringEvents.dedupKey, dedupKey))
        .limit(1);

      let monitoringEventId = existingEvent?.id;
      if (!monitoringEventId) {
        const [createdEvt] = await tx
          .insert(scientificMonitoringEvents)
          .values({
            sourceId,
            eventType: "source_superseded",
            impactLevel,
            status: impactedIds.length > 0 ? "alert_opened" : "verified",
            title: `Fonte substituída: ${oldSource.institution} (${oldSource.publicationYear}) → ${newSource.publicationYear}`,
            summary: `${reason} Documento sucessor verificado: "${newSource.title}" (${newSource.publicationYear}). Capítulos impactados exigem revisão clínica humana antes de qualquer publicação.`,
            externalReferenceUrl: newSource.url ?? null,
            externalIdentifier: newSource.doi ?? null,
            dedupKey,
            impactedDiseaseIds: impactedIds,
            verifiedAt: new Date(),
          })
          .returning({ id: scientificMonitoringEvents.id });
        monitoringEventId = createdEvt!.id;
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "sources.marked_superseded",
        entityType: "source",
        entityId: sourceId,
        metadata: {
          supersededBySourceId,
          monitoringEventId,
          impactedDiseaseCount: impactedIds.length,
          reason,
        },
      });

      return {
        sourceId,
        supersededBySourceId,
        monitoringEventId,
        impactedDiseaseCount: impactedIds.length,
      };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function createRenameCatalogEntry(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorial(actor);
  const parsed = createRenameEntrySchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Entrada RENAME inválida.",
    );
  }
  const input = parsed.data;
  const effectiveStatus: SourceVerificationStatus = REVIEWER_ROLES.includes(
    actor.role,
  )
    ? input.verificationStatus
    : "pending_verification";

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(renameEntries)
        .values({
          medicationId: input.medicationId ?? null,
          activeIngredient: input.activeIngredient,
          presentation: input.presentation,
          concentration: input.concentration ?? null,
          pharmaceuticalForm: input.pharmaceuticalForm,
          financingComponent: input.financingComponent,
          classificationCode: input.classificationCode ?? null,
          plannedIndication: input.plannedIndication ?? null,
          dispensingRestrictions: input.dispensingRestrictions ?? null,
          pcdtReference: input.pcdtReference ?? null,
          referenceSourceId: input.referenceSourceId ?? null,
          renameVersion: input.renameVersion,
          effectiveDate: input.effectiveDate ?? null,
          verificationStatus: effectiveStatus,
          lastVerifiedAt:
            effectiveStatus === "verified" ? new Date() : null,
        })
        .returning({ id: renameEntries.id });

      if (!created) {
        throw new AdminServiceError(500, "RENAME_CREATE_FAILED", "Erro ao registrar item RENAME.");
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "sus.rename_entry_created",
        entityType: "rename_entry",
        entityId: created.id,
        metadata: {
          activeIngredient: input.activeIngredient,
          financingComponent: input.financingComponent,
          verificationStatus: effectiveStatus,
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

export async function createGuidelineAlgorithm(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string }> {
  assertEditorial(actor);
  const parsed = createGuidelineAlgorithmSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Algoritmo clínico inválido.",
    );
  }
  const input = parsed.data;
  const canApprove = REVIEWER_ROLES.includes(actor.role);
  const isReviewed = canApprove ? Boolean(input.isClinicallyReviewed) : false;

  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const [created] = await tx
        .insert(guidelineAlgorithms)
        .values({
          diseaseId: input.diseaseId ?? null,
          specialtyId: input.specialtyId,
          title: input.title,
          description: input.description ?? null,
          originType: input.originType,
          sourceId: input.sourceId,
          sourceLocationNote: input.sourceLocationNote ?? null,
          versionLabel: input.versionLabel ?? null,
          publishedDate: input.publishedDate ?? null,
          lastVerifiedAt: isReviewed ? new Date() : null,
          licenseNote: input.licenseNote ?? null,
          allowDownloadPrint: input.allowDownloadPrint,
          externalUrl: input.externalUrl ?? null,
          diagramDefinition: input.diagramDefinition ?? null,
          isClinicallyReviewed: isReviewed,
          reviewedBy: isReviewed ? actor.actorId : null,
        })
        .returning({ id: guidelineAlgorithms.id });

      if (!created) {
        throw new AdminServiceError(500, "ALGORITHM_CREATE_FAILED", "Erro ao salvar algoritmo.");
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "evidence.algorithm_created",
        entityType: "guideline_algorithm",
        entityId: created.id,
        metadata: {
          originType: input.originType,
          isClinicallyReviewed: isReviewed,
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

export async function listMonitoringEvents(
  actor: AuthenticatedActorContext,
  filters: {
    readonly status?: MonitoringEventStatus;
    readonly impactLevel?: MonitoringImpactLevel;
  } = {},
  options: RuntimeConnectionOptions = {},
): Promise<{
  readonly events: readonly MonitoringEventItem[];
  readonly summary: {
    readonly openAlerts: number;
    readonly criticalAlerts: number;
    readonly failedSources: number;
    readonly retractedSources: number;
    readonly supersededSources: number;
    readonly claimsWithoutLinks: number;
  };
}> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const conditions = [];
      if (filters.status) {
        conditions.push(eq(scientificMonitoringEvents.status, filters.status));
      }
      if (filters.impactLevel) {
        conditions.push(
          eq(scientificMonitoringEvents.impactLevel, filters.impactLevel),
        );
      }

      const rows = await tx
        .select()
        .from(scientificMonitoringEvents)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(scientificMonitoringEvents.detectedAt))
        .limit(100);

      const [eventStats] = await tx
        .select({
          openAlerts: sql<number>`count(*) FILTER (WHERE ${scientificMonitoringEvents.status} NOT IN ('resolved', 'dismissed'))::int`,
          criticalAlerts: sql<number>`count(*) FILTER (WHERE ${scientificMonitoringEvents.status} NOT IN ('resolved', 'dismissed') AND ${scientificMonitoringEvents.impactLevel} = 'critical')::int`,
        })
        .from(scientificMonitoringEvents);

      const [srcStats] = await tx
        .select({
          failedSources: sql<number>`count(*) FILTER (WHERE ${sources.verificationStatus} = 'verification_failed')::int`,
          retractedSources: sql<number>`count(*) FILTER (WHERE ${sources.verificationStatus} = 'retracted')::int`,
          supersededSources: sql<number>`count(*) FILTER (WHERE ${sources.verificationStatus} = 'superseded')::int`,
        })
        .from(sources);

      const [unlinkedClaims] = await tx
        .select({
          total: sql<number>`count(*)::int`,
        })
        .from(clinicalClaims)
        .where(
          sql`NOT EXISTS (SELECT 1 FROM public.claim_source_links l WHERE l.claim_id = ${clinicalClaims.id})`,
        );

      return {
        events: rows.map((r) => ({
          id: r.id,
          sourceId: r.sourceId ?? null,
          organizationId: r.organizationId ?? null,
          specialtyId: r.specialtyId ?? null,
          eventType: r.eventType,
          impactLevel: r.impactLevel as MonitoringImpactLevel,
          status: r.status as MonitoringEventStatus,
          title: r.title,
          summary: r.summary,
          externalReferenceUrl: r.externalReferenceUrl ?? null,
          externalIdentifier: r.externalIdentifier ?? null,
          impactedDiseaseIds: Array.isArray(r.impactedDiseaseIds)
            ? r.impactedDiseaseIds
            : [],
          detectedAt: r.detectedAt.toISOString(),
          verifiedAt: r.verifiedAt ? r.verifiedAt.toISOString() : null,
          resolvedAt: r.resolvedAt ? r.resolvedAt.toISOString() : null,
          resolutionNotes: r.resolutionNotes ?? null,
        })),
        summary: {
          openAlerts: Number(eventStats?.openAlerts ?? 0),
          criticalAlerts: Number(eventStats?.criticalAlerts ?? 0),
          failedSources: Number(srcStats?.failedSources ?? 0),
          retractedSources: Number(srcStats?.retractedSources ?? 0),
          supersededSources: Number(srcStats?.supersededSources ?? 0),
          claimsWithoutLinks: Number(unlinkedClaims?.total ?? 0),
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

/**
 * Registra evento de monitoramento com deduplicacao e deteccao automatica de capitulos impactados.
 * NUNCA altera nem publica conteudo clinico automaticamente.
 */
export async function createMonitoringEvent(
  actor: AuthenticatedActorContext,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string; readonly impactedDiseaseCount: number }> {
  assertEditorial(actor);
  const parsed = createMonitoringEventSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Evento de monitoramento inválido.",
    );
  }
  const input = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const impactedIds = new Set<string>();
      if (input.sourceId) {
        const directLinks = await tx
          .select({ entityId: contentSources.entityId })
          .from(contentSources)
          .where(
            and(
              eq(contentSources.entityType, "disease"),
              eq(contentSources.sourceId, input.sourceId),
            ),
          );
        for (const d of directLinks) impactedIds.add(d.entityId);

        const claimLinks = await tx
          .select({ diseaseId: clinicalClaims.diseaseId })
          .from(claimSourceLinks)
          .innerJoin(
            clinicalClaims,
            eq(claimSourceLinks.claimId, clinicalClaims.id),
          )
          .where(eq(claimSourceLinks.sourceId, input.sourceId));
        for (const c of claimLinks) impactedIds.add(c.diseaseId);
      }

      const impactedArray = Array.from(impactedIds);
      const [created] = await tx
        .insert(scientificMonitoringEvents)
        .values({
          sourceId: input.sourceId ?? null,
          organizationId: input.organizationId ?? null,
          specialtyId: input.specialtyId ?? null,
          eventType: input.eventType,
          impactLevel: input.impactLevel,
          status: impactedArray.length > 0 ? "alert_opened" : "detected",
          title: input.title,
          summary: input.summary,
          externalReferenceUrl: input.externalReferenceUrl ?? null,
          externalIdentifier: input.externalIdentifier ?? null,
          dedupKey: input.dedupKey ?? null,
          impactedDiseaseIds: impactedArray,
        })
        .returning({ id: scientificMonitoringEvents.id });

      if (!created) {
        throw new AdminServiceError(500, "MONITORING_CREATE_FAILED", "Erro ao registrar alerta.");
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "monitoring.event_created",
        entityType: "scientific_monitoring_event",
        entityId: created.id,
        metadata: {
          eventType: input.eventType,
          impactLevel: input.impactLevel,
          impactedDiseaseCount: impactedArray.length,
        },
      });

      return { id: created.id, impactedDiseaseCount: impactedArray.length };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function transitionMonitoringEventStatus(
  actor: AuthenticatedActorContext,
  eventId: string,
  rawInput: unknown,
  options: RuntimeConnectionOptions = {},
): Promise<{ readonly id: string; readonly status: MonitoringEventStatus }> {
  assertReviewer(actor);
  const parsed = transitionMonitoringEventSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new AdminServiceError(
      400,
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Transição de monitoramento inválida.",
    );
  }
  const { status, resolutionNotes } = parsed.data;
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const now = new Date();
      const [updated] = await tx
        .update(scientificMonitoringEvents)
        .set({
          status,
          resolutionNotes: resolutionNotes ?? undefined,
          verifiedAt: status === "verified" ? now : undefined,
          resolvedBy:
            status === "resolved" || status === "dismissed"
              ? actor.actorId
              : undefined,
          resolvedAt:
            status === "resolved" || status === "dismissed" ? now : undefined,
        })
        .where(eq(scientificMonitoringEvents.id, eventId))
        .returning({ id: scientificMonitoringEvents.id });

      if (!updated) {
        throw new AdminServiceError(404, "MONITORING_EVENT_NOT_FOUND", "Evento de monitoramento não encontrado.");
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "monitoring.event_transitioned",
        entityType: "scientific_monitoring_event",
        entityId: eventId,
        metadata: { status, resolutionNotes: resolutionNotes ?? null },
      });

      return { id: eventId, status };
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function deleteClinicalClaim(
  actor: AuthenticatedActorContext,
  claimId: string,
  options: RuntimeConnectionOptions = {},
): Promise<void> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  await withActorTransaction(
    actor,
    async (tx) => {
      const deleted = await tx
        .delete(clinicalClaims)
        .where(eq(clinicalClaims.id, claimId))
        .returning({ id: clinicalClaims.id, diseaseId: clinicalClaims.diseaseId });

      if (deleted.length === 0) {
        throw new AdminServiceError(
          403,
          "CLAIM_DELETE_FORBIDDEN_OR_NOT_FOUND",
          "Afirmação não encontrada ou bloqueada para exclusão por pertencer a capítulo já publicado.",
        );
      }

      await tx.insert(auditLogs).values({
        actorId: actor.actorId,
        action: "evidence.claim_deleted",
        entityType: "disease",
        entityId: deleted[0]!.diseaseId,
        metadata: { claimId },
      });
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export interface AdminEvidenceWorkbenchDiseaseSummary {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly specialtyName: string;
  readonly sections: readonly { id: string; title: string }[];
  readonly claims: readonly {
    readonly id: string;
    readonly sectionId: string | null;
    readonly sectionTitle: string | null;
    readonly statementText: string;
    readonly originalScaleLabel: string | null;
    readonly evidenceQualityLabel: string | null;
    readonly strengthLabel: string | null;
    readonly linkCount: number;
    readonly hasExactLocation: boolean;
    readonly brazilianAlignmentStatus: BrazilianAlignmentStatus | null;
  }[];
}

export async function listAdminEvidenceWorkbenchData(
  actor: AuthenticatedActorContext,
  options: RuntimeConnectionOptions = {},
): Promise<readonly AdminEvidenceWorkbenchDiseaseSummary[]> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      const diseaseRows = await tx
        .select({
          id: diseases.id,
          name: diseases.name,
          slug: diseases.slug,
          specialtyName: specialties.name,
        })
        .from(diseases)
        .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
        .orderBy(asc(diseases.name))
        .limit(200);

      if (diseaseRows.length === 0) return [];
      const diseaseIds = diseaseRows.map((d) => d.id);

      const [sectionRows, claimRows] = await Promise.all([
        tx
          .select({
            id: diseaseSections.id,
            diseaseId: diseaseSections.diseaseId,
            title: diseaseSections.title,
            sortOrder: diseaseSections.sortOrder,
          })
          .from(diseaseSections)
          .where(inArray(diseaseSections.diseaseId, diseaseIds))
          .orderBy(asc(diseaseSections.sortOrder), asc(diseaseSections.title)),
        tx
          .select({
            id: clinicalClaims.id,
            diseaseId: clinicalClaims.diseaseId,
            sectionId: clinicalClaims.sectionId,
            statementText: clinicalClaims.statementText,
            originalScaleLabel: clinicalClaims.originalScaleLabel,
            evidenceQualityLabel: clinicalClaims.evidenceQualityLabel,
            strengthLabel: clinicalClaims.strengthLabel,
            sortOrder: clinicalClaims.sortOrder,
          })
          .from(clinicalClaims)
          .where(inArray(clinicalClaims.diseaseId, diseaseIds))
          .orderBy(asc(clinicalClaims.sortOrder)),
      ]);

      const claimIds = claimRows.map((c) => c.id);
      const [linkRows, appRows] =
        claimIds.length > 0
          ? await Promise.all([
              tx
                .select({
                  claimId: claimSourceLinks.claimId,
                  precision: claimSourceLinks.precision,
                })
                .from(claimSourceLinks)
                .where(inArray(claimSourceLinks.claimId, claimIds)),
              tx
                .select({
                  claimId: brazilianApplicabilityAssessments.claimId,
                  alignmentStatus:
                    brazilianApplicabilityAssessments.alignmentStatus,
                })
                .from(brazilianApplicabilityAssessments)
                .where(
                  inArray(brazilianApplicabilityAssessments.claimId, claimIds),
                )
                .orderBy(desc(brazilianApplicabilityAssessments.updatedAt)),
            ])
          : [[], []];

      const sectionTitleById = new Map(sectionRows.map((s) => [s.id, s.title]));
      const sectionsByDisease = new Map<string, { id: string; title: string }[]>();
      for (const sec of sectionRows) {
        const list = sectionsByDisease.get(sec.diseaseId) ?? [];
        list.push({ id: sec.id, title: sec.title });
        sectionsByDisease.set(sec.diseaseId, list);
      }

      const linksByClaim = new Map<string, { count: number; hasExact: boolean }>();
      for (const lk of linkRows) {
        const curr = linksByClaim.get(lk.claimId) ?? { count: 0, hasExact: false };
        curr.count += 1;
        if (lk.precision === "exact") curr.hasExact = true;
        linksByClaim.set(lk.claimId, curr);
      }

      const appStatusByClaim = new Map<string, BrazilianAlignmentStatus>();
      for (const app of appRows) {
        if (app.claimId && !appStatusByClaim.has(app.claimId)) {
          appStatusByClaim.set(
            app.claimId,
            app.alignmentStatus as BrazilianAlignmentStatus,
          );
        }
      }

      const claimsByDisease = new Map<
        string,
        AdminEvidenceWorkbenchDiseaseSummary["claims"][number][]
      >();
      for (const c of claimRows) {
        const lkInfo = linksByClaim.get(c.id) ?? { count: 0, hasExact: false };
        const arr = claimsByDisease.get(c.diseaseId) ?? [];
        arr.push({
          id: c.id,
          sectionId: c.sectionId ?? null,
          sectionTitle: c.sectionId ? (sectionTitleById.get(c.sectionId) ?? null) : null,
          statementText: c.statementText,
          originalScaleLabel: c.originalScaleLabel ?? null,
          evidenceQualityLabel: c.evidenceQualityLabel ?? null,
          strengthLabel: c.strengthLabel ?? null,
          linkCount: lkInfo.count,
          hasExactLocation: lkInfo.hasExact,
          brazilianAlignmentStatus: appStatusByClaim.get(c.id) ?? null,
        });
        claimsByDisease.set(c.diseaseId, arr);
      }

      return diseaseRows.map((d) => ({
        id: d.id,
        name: d.name,
        slug: d.slug,
        specialtyName: d.specialtyName,
        sections: sectionsByDisease.get(d.id) ?? [],
        claims: claimsByDisease.get(d.id) ?? [],
      }));
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}

export async function listPublishedDiseaseOptions(
  actor: AuthenticatedActorContext,
  options: RuntimeConnectionOptions = {},
): Promise<readonly { id: string; name: string; slug: string; specialtyName: string }[]> {
  assertEditorial(actor);
  const runtimeEnv = await resolveAdminRuntimeEnv(options.env);

  return withActorTransaction(
    actor,
    async (tx) => {
      return tx
        .select({
          id: diseases.id,
          name: diseases.name,
          slug: diseases.slug,
          specialtyName: specialties.name,
        })
        .from(diseases)
        .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
        .orderBy(asc(diseases.name))
        .limit(300);
    },
    {
      env: runtimeEnv,
      localFallbackUrl: options.localFallbackUrl,
      clientFactory: options.clientFactory,
    },
  );
}
