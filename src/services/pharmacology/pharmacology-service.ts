import { and, asc, desc, eq, inArray, isNotNull, or } from "drizzle-orm";
import {
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
  getServerActorContext,
  isDatabaseConnectivityError,
} from "@/auth";
import { ANONYMOUS_ACTOR, type VerifiedActorContext } from "@/db/actor";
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
  activeIngredients,
  anvisaRegulatoryProducts,
  diseaseActiveIngredientLinks,
  pharmacologyIngestionRuns,
  type PharmacologyIngestionDiffSummary,
  type PharmacologySourceProvenance,
} from "@/db/schema/pharmacology";
import { renameEntries } from "@/db/schema/scientific";
import { tryResolveCloudflareAppEnv } from "@/services/library/library-service";
import { searchPharmacologyCatalog } from "./catalog-search";
import {
  buildPharmacologicalComposition,
  inferInteractionRuleStructure,
  type InteractionRuleScope,
  type PharmacologicalInteractionClass,
} from "./interaction-matcher";
import { isPharmacologyDbUnavailable } from "./pharmacology-errors";

export interface PharmacologyCatalogItem {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly dcbName: string | null;
  readonly therapeuticClasses: readonly string[];
  readonly isCombination: boolean;
  readonly isHighRiskMedication: boolean;
  readonly highRiskCategory: string | null;
  readonly matchConfidence: string;
  readonly identityClassification: string;
  readonly clinicalReviewStatus: string;
  readonly presentationsCount: number;
  readonly sampleCommercialNames: readonly string[];
  readonly sampleConcentrations: readonly string[];
  readonly sampleForms: readonly string[];
  readonly sampleStripes: readonly string[];
  readonly hospitalRestrictedAny: boolean;
  readonly renameComponents: readonly string[];
  readonly renameEntriesCount: number;
  readonly cmedPmc18MinCents: number | null;
  readonly cmedPmc18MaxCents: number | null;
  readonly linkedPublishedChaptersCount: number;
  readonly matchedPresentationHighlight?: string | null;
}

export interface PharmacologyCatalogSearchResult {
  readonly status: "ok" | "unavailable";
  readonly totalActiveIngredients: number;
  readonly totalRegulatoryProducts: number;
  readonly totalRenameEntries: number;
  readonly items: readonly PharmacologyCatalogItem[];
}

export interface PharmacologyProductDetail {
  readonly id: string;
  readonly commercialName: string;
  readonly productType: string | null;
  readonly holderName: string;
  readonly holderCnpj: string | null;
  readonly anvisaRegistration9: string | null;
  readonly anvisaRegistration13: string | null;
  readonly ggremCode: string | null;
  readonly ean1: string | null;
  readonly registrationStatus: string | null;
  readonly registrationExpiresAt: string | null;
  readonly therapeuticClass: string | null;
  readonly presentationRaw: string;
  readonly concentrationText: string | null;
  readonly pharmaceuticalForm: string | null;
  readonly routeHint: string | null;
  readonly stripeClassification: string | null;
  readonly dispensingRestriction: string | null;
  readonly hospitalRestricted: boolean;
  readonly useRestriction: string | null;
  readonly priceRegime: string | null;
  readonly capApplicable: boolean;
  readonly confaz87: boolean;
  readonly icms0: boolean;
  readonly commercializedRecently: boolean | null;
  readonly pfSemImpostosCents: number | null;
  readonly pf18Cents: number | null;
  readonly pmcSemImpostosCents: number | null;
  readonly pmc18Cents: number | null;
  readonly pmc20Cents: number | null;
  readonly pmvgSemImpostosCents: number | null;
  readonly pmvg18Cents: number | null;
  readonly cmedCompetence: string | null;
  readonly matchConfidence: string;
}

export interface PharmacologyRenameDetail {
  readonly id: string;
  readonly activeIngredient: string;
  readonly presentation: string;
  readonly concentration: string | null;
  readonly pharmaceuticalForm: string;
  readonly financingComponent: string;
  readonly classificationCode: string | null;
  readonly renameVersion: string;
  readonly verificationStatus: string;
  readonly matchConfidence: string;
  readonly documentLocator: string | null;
}

export interface PharmacologyRelatedChapterDetail {
  readonly diseaseId: string;
  readonly diseaseSlug: string;
  readonly diseaseName: string;
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly roleSummary: string;
  readonly indicationContext: string | null;
  readonly sourceLocationNote: string | null;
  readonly clinicalReviewStatus: string;
}

export interface PharmacologyDosageDetail {
  readonly id: string;
  readonly schemeTitle: string | null;
  readonly population: string;
  readonly indicationContext: string;
  readonly therapeuticGoal: string;
  readonly severityContext: string | null;
  readonly careSetting: string | null;
  readonly route: string;
  readonly startingDose: string | null;
  readonly maintenanceDose: string | null;
  readonly targetDose: string | null;
  readonly loadingDose: string | null;
  readonly dosePerAdministration: string | null;
  readonly dailyDose: string | null;
  readonly weightBasedDose: string | null;
  readonly maxDose: string | null;
  readonly doseUnit: string | null;
  readonly frequency: string;
  readonly doseInterval: string | null;
  readonly duration: string | null;
  readonly titrationSchedule: string | null;
  readonly specialPopulationNotes: string | null;
  readonly renalAdjustmentNote: string | null;
  readonly hepaticAdjustmentNote: string | null;
  readonly brazilianAlignmentNote: string | null;
  readonly notes: string | null;
  readonly sourceId: string | null;
  readonly sourceLocation: string | null;
  readonly clinicalReviewStatus: string;
}

export interface PharmacologyMonographDetail {
  readonly id: string;
  readonly workflowStage: string;
  readonly editorialStatus: string;
  readonly pharmacologicalClass: string;
  readonly mechanismOfAction: string | null;
  readonly indications: string | null;
  readonly renalAdjustment: string | null;
  readonly hepaticAdjustment: string | null;
  readonly contraindications: string | null;
  readonly adverseReactions: string | null;
  readonly pregnancyLactation: string | null;
  readonly pediatricUse: string | null;
  readonly geriatricUse: string | null;
  readonly specialPrecautions: string | null;
  readonly specialSituations: string | null;
  readonly monitoring: string | null;
  readonly brazilianDivergenceSummary: string | null;
  readonly references: readonly {
    readonly citation: string;
    readonly location?: string | null;
    readonly url?: string | null;
    readonly scope?: string;
  }[];
}

export interface PharmacologySusAccessDetail {
  readonly id: string;
  readonly accessComponent: string;
  readonly requiresPcdt: boolean;
  readonly pcdtReferenceName: string | null;
  readonly pcdtVersion: string | null;
  readonly pcdtUrl: string | null;
  readonly renameEdition: string | null;
  readonly coveredIndication: string | null;
  readonly accessCriteria: string | null;
  readonly dispensingResponsibility: string | null;
  readonly requiredDocuments: readonly string[];
  readonly restrictionsNote: string | null;
  readonly effectivePeriod: string | null;
  readonly sourceCitation: string | null;
  readonly localVariationWarning: string | null;
  readonly verificationStatus: string;
}

export interface PharmacologyInteractionDetail {
  readonly id: string;
  readonly dedupKey?: string | null;
  readonly medicationAId?: string | null;
  readonly medicationBId?: string | null;
  readonly activeIngredientAId?: string | null;
  readonly activeIngredientBId?: string | null;
  readonly sourceIngredientSlug?: string | null;
  readonly sourceIngredientName?: string | null;
  readonly interactingSubstanceName: string;
  readonly interactionScope?: InteractionRuleScope;
  readonly sourceClassKey?: PharmacologicalInteractionClass | null;
  readonly targetClassKey?: PharmacologicalInteractionClass | null;
  readonly severity: string;
  readonly evidenceLevel: string;
  readonly mechanism: string | null;
  readonly clinicalEffect: string;
  readonly management: string;
  readonly populationContext: string | null;
  readonly sourceCitation: string | null;
  readonly sourceLocation: string | null;
  readonly editorialStatus: string;
}

export interface PharmacologyIngredientDetail {
  readonly id: string;
  readonly slug: string;
  readonly displayName: string;
  readonly dcbName: string | null;
  readonly dcbCode: string | null;
  readonly synonyms: readonly string[];
  readonly therapeuticClasses: readonly string[];
  readonly isCombination: boolean;
  readonly isHighRiskMedication: boolean;
  readonly highRiskCategory: string | null;
  readonly matchConfidence: string;
  readonly identityClassification: string;
  readonly identitySourceVersion: string | null;
  readonly clinicalReviewStatus: string;
  readonly sourceProvenance: PharmacologySourceProvenance | null;
  readonly hasPublishedClinicalMonograph: boolean;
  readonly monograph: PharmacologyMonographDetail | null;
  readonly products: readonly PharmacologyProductDetail[];
  readonly renameEntries: readonly PharmacologyRenameDetail[];
  readonly dosages: readonly PharmacologyDosageDetail[];
  readonly susAccess: readonly PharmacologySusAccessDetail[];
  readonly interactions: readonly PharmacologyInteractionDetail[];
  readonly relatedChapters: readonly PharmacologyRelatedChapterDetail[];
  readonly bularioAccessNote: string;
}

export type PharmacologyDetailResult =
  | { readonly status: "ok"; readonly detail: PharmacologyIngredientDetail }
  | { readonly status: "not_found" }
  | { readonly status: "unavailable" };

export interface ChapterLinkedMedicationItem {
  readonly activeIngredientId: string;
  readonly slug: string;
  readonly displayName: string;
  readonly roleSummary: string;
  readonly indicationContext: string | null;
  readonly sourceLocationNote: string | null;
  readonly isHighRiskMedication: boolean;
  readonly highRiskCategory: string | null;
  readonly presentationsCount: number;
  readonly renameComponents: readonly string[];
  readonly sampleConcentrations: readonly string[];
}

export interface PharmacologySearchFilters {
  readonly query?: string;
  readonly susOnly?: boolean;
  readonly susComponent?: string;
  readonly highRiskOnly?: boolean;
  readonly limit?: number;
}

const BULARIO_OFFICIAL_ACCESS_NOTE =
  "A API do Bulário Eletrônico da ANVISA (consultas.anvisa.gov.br/api/consulta/bulario) responde com restrição automatizada (HTTP 403). A CLINBASE não contorna mecanismos de proteção; portanto, textos integrais de bula não foram extraídos automaticamente. Consulte a bula oficial diretamente no portal da ANVISA antes de prescrever.";

function isDbUnavailable(error: unknown): boolean {
  return isPharmacologyDbUnavailable(error);
}

async function resolveSafeActorForPharmacology(): Promise<VerifiedActorContext> {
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
export { searchPharmacologyCatalog } from "./catalog-search";


export async function loadPharmacologyCatalogForCurrentActor(
  filters: PharmacologySearchFilters = {},
): Promise<PharmacologyCatalogSearchResult> {
  const actor = await resolveSafeActorForPharmacology();
  return searchPharmacologyCatalog(actor, filters);
}

/**
 * Carrega ficha completa de principio ativo/medicamento pelo slug sob FORCE RLS.
 * Distingue rigorosamente dado regulatorio oficial (ANVISA/CMED/RENAME) de posologia clinica revisada.
 */
export async function getPharmacologyDetailBySlug(
  actor: VerifiedActorContext,
  rawSlug: string,
  options: RuntimeConnectionOptions = {},
): Promise<PharmacologyDetailResult> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug || slug.length > 140) return { status: "not_found" };

  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());

  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        const ingRows = await tx
          .select()
          .from(activeIngredients)
          .where(
            and(
              eq(activeIngredients.slug, slug),
              eq(activeIngredients.isActive, true),
            ),
          )
          .limit(1);

        const ing = ingRows[0];
        if (!ing) return { status: "not_found" as const };

        const prodRows = await tx
          .select()
          .from(anvisaRegulatoryProducts)
          .where(
            and(
              eq(anvisaRegulatoryProducts.activeIngredientId, ing.id),
              eq(anvisaRegulatoryProducts.isActive, true),
              inArray(anvisaRegulatoryProducts.matchConfidence, [
                "official_id_confirmed",
                "strong_documentary_match",
              ]),
              inArray(anvisaRegulatoryProducts.quarantineStatus, [
                "none",
                "resolved_confirmed",
              ]),
            ),
          )
          .orderBy(asc(anvisaRegulatoryProducts.commercialName), asc(anvisaRegulatoryProducts.presentationRaw));

        const renameRows = await tx
          .select()
          .from(renameEntries)
          .where(
            and(
              eq(renameEntries.activeIngredientId, ing.id),
              eq(renameEntries.verificationStatus, "verified"),
            ),
          )
          .orderBy(asc(renameEntries.financingComponent), asc(renameEntries.concentration));

        // Monografia/esquemas: RLS decide a visibilidade (anon/reader somente publicados; editorial vê drafts).
        // Defesa em profundidade: para leitores públicos exige-se status publicado também no código.
        const isEditorialViewer =
          actor.role === "editor" ||
          actor.role === "clinical_reviewer" ||
          actor.role === "admin";
        let hasPublishedClinicalMonograph = false;
        let dosageRows: PharmacologyDosageDetail[] = [];
        let monograph: PharmacologyMonographDetail | null = null;
        let interactionRows: PharmacologyInteractionDetail[] = [];

        const medCondition = ing.medicationId
          ? eq(medications.id, ing.medicationId)
          : eq(medications.activeIngredientId, ing.id);
        const [medRow] = await tx
          .select()
          .from(medications)
          .where(
            and(
              medCondition,
              eq(medications.isDemoPlaceholder, false),
              ...(isEditorialViewer
                ? []
                : [
                    eq(medications.editorialStatus, "published"),
                    isNotNull(medications.publishedVersionId),
                    ...(actor.role === "anon"
                      ? [eq(medications.visibility, "public_selected")]
                      : []),
                  ]),
            ),
          )
          .limit(1);

        if (medRow) {
          hasPublishedClinicalMonograph =
            medRow.editorialStatus === "published" &&
            medRow.publishedVersionId !== null;
          monograph = {
            id: medRow.id,
            workflowStage: medRow.monographWorkflowStage,
            editorialStatus: medRow.editorialStatus,
            pharmacologicalClass: medRow.pharmacologicalClass,
            mechanismOfAction: medRow.mechanismOfAction,
            indications: medRow.indications,
            renalAdjustment: medRow.renalAdjustment,
            hepaticAdjustment: medRow.hepaticAdjustment,
            contraindications: medRow.contraindications,
            adverseReactions: medRow.adverseReactions,
            pregnancyLactation: medRow.pregnancyLactation,
            pediatricUse: medRow.pediatricUse,
            geriatricUse: medRow.geriatricUse,
            specialPrecautions: medRow.specialPrecautions,
            specialSituations: medRow.specialSituations,
            monitoring: medRow.monitoring,
            brazilianDivergenceSummary: medRow.brazilianDivergenceSummary,
            references: medRow.clinicalReferences ?? [],
          };

          // Defesa em profundidade (F-01): leitores publicos recebem exclusivamente
          // esquemas com clinical_review_status = 'clinically_reviewed',
          // independentemente das politicas RLS (migration 0012).
          const rawDosages = await tx
            .select()
            .from(medicationDosages)
            .where(
              and(
                eq(medicationDosages.medicationId, medRow.id),
                ...(isEditorialViewer
                  ? []
                  : [eq(medicationDosages.clinicalReviewStatus, "clinically_reviewed")]),
              ),
            )
            .orderBy(asc(medicationDosages.sortOrder));
          dosageRows = rawDosages.map((d) => ({
            id: d.id,
            schemeTitle: d.schemeTitle,
            population: d.population,
            indicationContext: d.indicationContext,
            therapeuticGoal: d.therapeuticGoal,
            severityContext: d.severityContext,
            careSetting: d.careSetting,
            route: d.route,
            startingDose: d.startingDose,
            maintenanceDose: d.maintenanceDose,
            targetDose: d.targetDose,
            loadingDose: d.loadingDose,
            dosePerAdministration: d.dosePerAdministration,
            dailyDose: d.dailyDose,
            weightBasedDose: d.weightBasedDose,
            maxDose: d.maxDose,
            doseUnit: d.doseUnit,
            frequency: d.frequency,
            doseInterval: d.doseInterval,
            duration: d.duration,
            titrationSchedule: d.titrationSchedule,
            specialPopulationNotes: d.specialPopulationNotes,
            renalAdjustmentNote: d.renalAdjustmentNote,
            hepaticAdjustmentNote: d.hepaticAdjustmentNote,
            brazilianAlignmentNote: d.brazilianAlignmentNote,
            notes: d.notes,
            sourceId: d.sourceId ?? null,
            sourceLocation: d.sourceLocation ?? null,
            clinicalReviewStatus: d.clinicalReviewStatus,
          }));
        }

        // Etapa 12C-A (F-14 & F-17): Consulta bidirecional (A x B e B x A) e por
        // composicao/classe estruturada (cobrindo os 15 IECAs e ambos os registros ARNI),
        // preservando rigorosamente o filtro editorial_status = 'published' para nao-editores
        // e todas as politicas RLS da Etapa 12A (migration 0012).
        const ingComp = buildPharmacologicalComposition({
          activeIngredientId: ing.id,
          ingredientSlug: ing.slug,
          displayName: ing.displayName,
          dcbName: ing.dcbName,
          dcbCode: ing.dcbCode,
          synonyms: ing.synonyms,
          isCombination: ing.isCombination,
        });

        const directOrConditions = [
          eq(medicationInteractions.activeIngredientAId, ing.id),
          eq(medicationInteractions.activeIngredientBId, ing.id),
        ];
        if (medRow) {
          directOrConditions.push(
            eq(medicationInteractions.medicationAId, medRow.id),
            eq(medicationInteractions.medicationBId, medRow.id),
          );
        }

        // Se o ingrediente pertencer a uma classe de interacao monitorada (ex.: IECA, ARNI,
        // NON_DHP_CCB, DIGITALIS, SYSTEMIC_NSAID), inclui tambem regras editoriais de classe/grupo
        // visiveis para o papel atual (RLS + filtro published para publico).
        const hasTrackedClass = ingComp.pharmacologicalClasses.length > 0;

        const interactionWhere = hasTrackedClass
          ? isEditorialViewer
            ? undefined
            : eq(medicationInteractions.editorialStatus, "published")
          : and(
              or(...directOrConditions),
              ...(isEditorialViewer
                ? []
                : [eq(medicationInteractions.editorialStatus, "published")]),
            );

        const rawInteractions = await tx
          .select({
            id: medicationInteractions.id,
            dedupKey: medicationInteractions.dedupKey,
            medicationAId: medicationInteractions.medicationAId,
            medicationBId: medicationInteractions.medicationBId,
            activeIngredientAId: medicationInteractions.activeIngredientAId,
            activeIngredientBId: medicationInteractions.activeIngredientBId,
            interactingSubstanceName: medicationInteractions.interactingSubstanceName,
            severity: medicationInteractions.severity,
            evidenceLevel: medicationInteractions.evidenceLevel,
            mechanism: medicationInteractions.mechanism,
            clinicalEffect: medicationInteractions.clinicalEffect,
            management: medicationInteractions.management,
            populationContext: medicationInteractions.populationContext,
            sourceCitation: medicationInteractions.sourceCitation,
            sourceLocation: medicationInteractions.sourceLocation,
            editorialStatus: medicationInteractions.editorialStatus,
            sourceIngredientSlug: activeIngredients.slug,
            sourceIngredientName: activeIngredients.displayName,
          })
          .from(medicationInteractions)
          .leftJoin(
            activeIngredients,
            eq(medicationInteractions.activeIngredientAId, activeIngredients.id),
          )
          .where(interactionWhere);

        const seenInteractionIds = new Set<string>();
        interactionRows = rawInteractions
          .map((row) => {
            const structure = inferInteractionRuleStructure({
              dedupKey: row.dedupKey,
              activeIngredientAId: row.activeIngredientAId,
              activeIngredientBId: row.activeIngredientBId,
              sourceIngredientName: row.sourceIngredientName,
              interactingSubstanceName: row.interactingSubstanceName,
            });

            const isDirect =
              row.activeIngredientAId === ing.id ||
              row.activeIngredientBId === ing.id ||
              (medRow !== undefined &&
                (row.medicationAId === medRow.id || row.medicationBId === medRow.id));

            const isClassRelevant =
              (structure.sourceClassKey !== null &&
                ingComp.pharmacologicalClasses.includes(structure.sourceClassKey)) ||
              (structure.targetClassKey !== null &&
                ingComp.pharmacologicalClasses.includes(structure.targetClassKey));

            const isAliasEquivalent =
              row.sourceIngredientName !== null &&
              ingComp.validatedAliases.length > 0 &&
              buildPharmacologicalComposition({
                displayName: row.sourceIngredientName,
              }).validatedAliases.some((a) => ingComp.validatedAliases.includes(a));

            if (!isDirect && !isClassRelevant && !isAliasEquivalent) {
              return null;
            }

            if (seenInteractionIds.has(row.id)) return null;
            seenInteractionIds.add(row.id);

            return {
              id: row.id,
              dedupKey: row.dedupKey ?? null,
              medicationAId: row.medicationAId,
              medicationBId: row.medicationBId ?? null,
              activeIngredientAId: row.activeIngredientAId ?? null,
              activeIngredientBId: row.activeIngredientBId ?? null,
              sourceIngredientSlug: row.sourceIngredientSlug ?? null,
              sourceIngredientName: row.sourceIngredientName ?? null,
              interactingSubstanceName: row.interactingSubstanceName,
              interactionScope: structure.interactionScope,
              sourceClassKey: structure.sourceClassKey,
              targetClassKey: structure.targetClassKey,
              severity: row.severity,
              evidenceLevel: row.evidenceLevel,
              mechanism: row.mechanism,
              clinicalEffect: row.clinicalEffect,
              management: row.management,
              populationContext: row.populationContext,
              sourceCitation: row.sourceCitation,
              sourceLocation: row.sourceLocation,
              editorialStatus: row.editorialStatus,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);

        // Defesa em profundidade (F-03): leitores publicos recebem exclusivamente
        // registros SUS com verification_status = 'verified', independentemente do RLS.
        const susRows = await tx
          .select()
          .from(medicationSusStatus)
          .where(
            and(
              eq(medicationSusStatus.activeIngredientId, ing.id),
              ...(isEditorialViewer
                ? []
                : [eq(medicationSusStatus.verificationStatus, "verified")]),
            ),
          );
        const susAccess: PharmacologySusAccessDetail[] = susRows.map((s) => ({
          id: s.id,
          accessComponent: s.accessComponent,
          requiresPcdt: s.requiresPcdt,
          pcdtReferenceName: s.pcdtReferenceName,
          pcdtVersion: s.pcdtVersion,
          pcdtUrl: s.pcdtUrl,
          renameEdition: s.renameEdition,
          coveredIndication: s.coveredIndication,
          accessCriteria: s.accessCriteria,
          dispensingResponsibility: s.dispensingResponsibility,
          requiredDocuments: s.requiredDocuments,
          restrictionsNote: s.restrictionsNote,
          effectivePeriod: s.effectivePeriod,
          sourceCitation: s.sourceCitation,
          localVariationWarning: s.localVariationWarning,
          verificationStatus: s.verificationStatus,
        }));

        // Capitulos clinicos relacionados: ESTRITAMENTE publicados (defesa em profundidade alem do RLS)
        const chapterConditions = [
          eq(diseaseActiveIngredientLinks.activeIngredientId, ing.id),
          eq(diseases.editorialStatus, "published"),
          isNotNull(diseases.publishedVersionId),
          eq(diseases.isDemoPlaceholder, false),
        ];
        if (actor.role === "anon") {
          chapterConditions.push(eq(diseases.visibility, "public_selected"));
        }

        const relatedChapterRows = await tx
          .select({
            diseaseId: diseases.id,
            diseaseSlug: diseases.slug,
            diseaseName: diseases.name,
            specialtySlug: specialties.slug,
            specialtyName: specialties.name,
            roleSummary: diseaseActiveIngredientLinks.roleSummary,
            indicationContext: diseaseActiveIngredientLinks.indicationContext,
            sourceLocationNote: diseaseActiveIngredientLinks.sourceLocationNote,
            clinicalReviewStatus: diseaseActiveIngredientLinks.clinicalReviewStatus,
          })
          .from(diseaseActiveIngredientLinks)
          .innerJoin(diseases, eq(diseaseActiveIngredientLinks.diseaseId, diseases.id))
          .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
          .where(and(...chapterConditions))
          .orderBy(asc(diseases.name));

        return {
          status: "ok" as const,
          detail: {
            id: ing.id,
            slug: ing.slug,
            displayName: ing.displayName,
            dcbName: ing.dcbName,
            dcbCode: ing.dcbCode,
            synonyms: ing.synonyms,
            therapeuticClasses: ing.therapeuticClasses,
            isCombination: ing.isCombination,
            isHighRiskMedication: ing.isHighRiskMedication,
            highRiskCategory: ing.highRiskCategory,
            matchConfidence: ing.matchConfidence,
            identityClassification: ing.identityClassification,
            identitySourceVersion: ing.identitySourceVersion,
            clinicalReviewStatus: ing.clinicalReviewStatus,
            sourceProvenance: ing.sourceProvenance ?? null,
            hasPublishedClinicalMonograph,
            monograph,
            products: prodRows.map((p) => ({
              id: p.id,
              commercialName: p.commercialName,
              productType: p.productType,
              holderName: p.holderName,
              holderCnpj: p.holderCnpj,
              anvisaRegistration9: p.anvisaRegistration9,
              anvisaRegistration13: p.anvisaRegistration13,
              ggremCode: p.ggremCode,
              ean1: p.ean1,
              registrationStatus: p.registrationStatus,
              registrationExpiresAt: p.registrationExpiresAt,
              therapeuticClass: p.therapeuticClass,
              presentationRaw: p.presentationRaw,
              concentrationText: p.concentrationText,
              pharmaceuticalForm: p.pharmaceuticalForm,
              routeHint: p.routeHint,
              stripeClassification: p.stripeClassification,
              dispensingRestriction: p.dispensingRestriction,
              hospitalRestricted: p.hospitalRestricted,
              useRestriction: p.useRestriction,
              priceRegime: p.priceRegime,
              capApplicable: p.capApplicable,
              confaz87: p.confaz87,
              icms0: p.icms0,
              commercializedRecently: p.commercializedRecently,
              pfSemImpostosCents: p.pfSemImpostosCents,
              pf18Cents: p.pf18Cents,
              pmcSemImpostosCents: p.pmcSemImpostosCents,
              pmc18Cents: p.pmc18Cents,
              pmc20Cents: p.pmc20Cents,
              pmvgSemImpostosCents: p.pmvgSemImpostosCents,
              pmvg18Cents: p.pmvg18Cents,
              cmedCompetence: p.cmedCompetence,
              matchConfidence: p.matchConfidence,
            })),
            renameEntries: renameRows.map((r) => {
              const prov = (r.sourceProvenance ?? {}) as { documentLocator?: string };
              return {
                id: r.id,
                activeIngredient: r.activeIngredient,
                presentation: r.presentation,
                concentration: r.concentration,
                pharmaceuticalForm: r.pharmaceuticalForm,
                financingComponent: r.financingComponent,
                classificationCode: r.classificationCode,
                renameVersion: r.renameVersion,
                verificationStatus: r.verificationStatus,
                matchConfidence: r.matchConfidence,
                documentLocator: prov.documentLocator ?? null,
              };
            }),
            dosages: dosageRows,
            susAccess,
            interactions: interactionRows,
            relatedChapters: relatedChapterRows,
            bularioAccessNote: BULARIO_OFFICIAL_ACCESS_NOTE,
          },
        };
      },
      {
        env: runtimeEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );
  } catch (error) {
    if (isDbUnavailable(error)) return { status: "unavailable" };
    throw error;
  }
}

export async function loadPharmacologyDetailForCurrentActor(
  slug: string,
): Promise<PharmacologyDetailResult> {
  const actor = await resolveSafeActorForPharmacology();
  return getPharmacologyDetailBySlug(actor, slug);
}

/**
 * Carrega os principios ativos vinculados explicitamente a um capitulo clinico publicado
 * para exibicao integrada na pagina de leitura (`/biblioteca/[slug]/[diseaseSlug]`).
 */
export interface QuarantineProductAuditItem {
  readonly id: string;
  readonly dedupKey: string;
  readonly commercialName: string;
  readonly holderName: string;
  readonly anvisaRegistration9: string | null;
  readonly ggremCode: string | null;
  readonly presentationRaw: string;
  readonly ingredientDisplayName: string;
  readonly quarantineStatus: string;
  readonly quarantineReason: string | null;
  readonly quarantinedAt: string | null;
}

export interface IngestionRunAuditItem {
  readonly id: string;
  readonly sourceKey: string;
  readonly sourceName: string;
  readonly competenceLabel: string | null;
  readonly status: string;
  readonly rowsRead: number;
  readonly rowsNormalized: number;
  readonly confirmedCount: number;
  readonly conflictingCount: number;
  readonly rejectedCount: number;
  readonly diffSummary: PharmacologyIngestionDiffSummary | null;
  readonly startedAt: string;
  readonly finishedAt: string | null;
}

export interface PharmacologyQuarantineOverview {
  readonly totalQuarantined: number;
  readonly sampleItems: readonly QuarantineProductAuditItem[];
  readonly recentRuns: readonly IngestionRunAuditItem[];
}

/**
 * Carrega painel administrativo de auditoria da quarentena farmacologica e execucoes de ingestao
 * sob FORCE RLS (somente perfis editoriais: editor, clinical_reviewer, admin).
 */
export async function loadPharmacologyQuarantineOverview(
  actor: VerifiedActorContext,
  limit = 25,
  options: RuntimeConnectionOptions = {},
): Promise<PharmacologyQuarantineOverview> {
  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());
  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        const allQ = await tx
          .select({
            id: anvisaRegulatoryProducts.id,
            dedupKey: anvisaRegulatoryProducts.dedupKey,
            commercialName: anvisaRegulatoryProducts.commercialName,
            holderName: anvisaRegulatoryProducts.holderName,
            anvisaRegistration9: anvisaRegulatoryProducts.anvisaRegistration9,
            ggremCode: anvisaRegulatoryProducts.ggremCode,
            presentationRaw: anvisaRegulatoryProducts.presentationRaw,
            quarantineStatus: anvisaRegulatoryProducts.quarantineStatus,
            quarantineReason: anvisaRegulatoryProducts.quarantineReason,
            quarantinedAt: anvisaRegulatoryProducts.quarantinedAt,
            ingredientDisplayName: activeIngredients.displayName,
          })
          .from(anvisaRegulatoryProducts)
          .innerJoin(
            activeIngredients,
            eq(anvisaRegulatoryProducts.activeIngredientId, activeIngredients.id),
          )
          .where(eq(anvisaRegulatoryProducts.quarantineStatus, "quarantined"))
          .orderBy(asc(anvisaRegulatoryProducts.anvisaRegistration9), asc(anvisaRegulatoryProducts.commercialName));

        const runs = await tx
          .select()
          .from(pharmacologyIngestionRuns)
          .orderBy(desc(pharmacologyIngestionRuns.startedAt))
          .limit(8);

        return {
          totalQuarantined: allQ.length,
          sampleItems: allQ.slice(0, limit).map((r) => ({
            id: r.id,
            dedupKey: r.dedupKey,
            commercialName: r.commercialName,
            holderName: r.holderName,
            anvisaRegistration9: r.anvisaRegistration9,
            ggremCode: r.ggremCode,
            presentationRaw: r.presentationRaw,
            ingredientDisplayName: r.ingredientDisplayName,
            quarantineStatus: r.quarantineStatus,
            quarantineReason: r.quarantineReason,
            quarantinedAt: r.quarantinedAt ? r.quarantinedAt.toISOString() : null,
          })),
          recentRuns: runs.map((r) => ({
            id: r.id,
            sourceKey: r.sourceKey,
            sourceName: r.sourceName,
            competenceLabel: r.competenceLabel,
            status: r.status,
            rowsRead: r.rowsRead,
            rowsNormalized: r.rowsNormalized,
            confirmedCount: r.confirmedCount,
            conflictingCount: r.conflictingCount,
            rejectedCount: r.rejectedCount,
            diffSummary: r.diffSummary ?? null,
            startedAt: r.startedAt.toISOString(),
            finishedAt: r.finishedAt ? r.finishedAt.toISOString() : null,
          })),
        };
      },
      { env: runtimeEnv, localFallbackUrl: options.localFallbackUrl },
    );
  } catch {
    return { totalQuarantined: 0, sampleItems: [], recentRuns: [] };
  }
}

export async function loadLinkedMedicationsForPublishedChapter(
  diseaseId: string,
): Promise<readonly ChapterLinkedMedicationItem[]> {
  try {
    const actor = await resolveSafeActorForPharmacology();
    const runtimeEnv = await tryResolveCloudflareAppEnv();

    return await withActorTransaction(
      actor,
      async (tx) => {
        const links = await tx
          .select({
            activeIngredientId: activeIngredients.id,
            slug: activeIngredients.slug,
            displayName: activeIngredients.displayName,
            isHighRiskMedication: activeIngredients.isHighRiskMedication,
            highRiskCategory: activeIngredients.highRiskCategory,
            roleSummary: diseaseActiveIngredientLinks.roleSummary,
            indicationContext: diseaseActiveIngredientLinks.indicationContext,
            sourceLocationNote: diseaseActiveIngredientLinks.sourceLocationNote,
          })
          .from(diseaseActiveIngredientLinks)
          .innerJoin(
            activeIngredients,
            eq(diseaseActiveIngredientLinks.activeIngredientId, activeIngredients.id),
          )
          .where(
            and(
              eq(diseaseActiveIngredientLinks.diseaseId, diseaseId),
              eq(activeIngredients.isActive, true),
            ),
          )
          .orderBy(asc(activeIngredients.displayName));

        if (links.length === 0) return [];
        const ingIds = links.map((l) => l.activeIngredientId);

        const prods = await tx
          .select({
            activeIngredientId: anvisaRegulatoryProducts.activeIngredientId,
            concentrationText: anvisaRegulatoryProducts.concentrationText,
          })
          .from(anvisaRegulatoryProducts)
          .where(
            and(
              inArray(anvisaRegulatoryProducts.activeIngredientId, ingIds),
              eq(anvisaRegulatoryProducts.isActive, true),
              inArray(anvisaRegulatoryProducts.quarantineStatus, [
                "none",
                "resolved_confirmed",
              ]),
              inArray(anvisaRegulatoryProducts.matchConfidence, [
                "official_id_confirmed",
                "strong_documentary_match",
              ]),
            ),
          );

        const renames = await tx
          .select({
            activeIngredientId: renameEntries.activeIngredientId,
            financingComponent: renameEntries.financingComponent,
          })
          .from(renameEntries)
          .where(
            and(
              inArray(renameEntries.activeIngredientId, ingIds),
              eq(renameEntries.verificationStatus, "verified"),
            ),
          );

        const prodCount = new Map<string, number>();
        const concs = new Map<string, Set<string>>();
        for (const p of prods) {
          prodCount.set(p.activeIngredientId, (prodCount.get(p.activeIngredientId) ?? 0) + 1);
          if (p.concentrationText) {
            const set = concs.get(p.activeIngredientId) ?? new Set<string>();
            set.add(p.concentrationText);
            concs.set(p.activeIngredientId, set);
          }
        }

        const renameComps = new Map<string, Set<string>>();
        for (const r of renames) {
          if (!r.activeIngredientId) continue;
          const set = renameComps.get(r.activeIngredientId) ?? new Set<string>();
          set.add(r.financingComponent);
          renameComps.set(r.activeIngredientId, set);
        }

        return links.map((l) => ({
          activeIngredientId: l.activeIngredientId,
          slug: l.slug,
          displayName: l.displayName,
          roleSummary: l.roleSummary,
          indicationContext: l.indicationContext,
          sourceLocationNote: l.sourceLocationNote,
          isHighRiskMedication: l.isHighRiskMedication,
          highRiskCategory: l.highRiskCategory,
          presentationsCount: prodCount.get(l.activeIngredientId) ?? 0,
          renameComponents: Array.from(renameComps.get(l.activeIngredientId) ?? []),
          sampleConcentrations: Array.from(concs.get(l.activeIngredientId) ?? []).slice(0, 4),
        }));
      },
      { env: runtimeEnv },
    );
  } catch {
    return [];
  }
}
