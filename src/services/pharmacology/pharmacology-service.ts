import { and, asc, eq, inArray, isNotNull } from "drizzle-orm";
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
  medications,
  specialties,
} from "@/db/schema/clinical";
import {
  activeIngredients,
  anvisaRegulatoryProducts,
  diseaseActiveIngredientLinks,
  type PharmacologySourceProvenance,
} from "@/db/schema/pharmacology";
import { renameEntries } from "@/db/schema/scientific";
import { tryResolveCloudflareAppEnv } from "@/services/library/library-service";
import { normalizePharmaText } from "./ingestion-engine";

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
  readonly population: string;
  readonly indicationContext: string;
  readonly route: string;
  readonly dosePerAdministration: string | null;
  readonly dailyDose: string | null;
  readonly weightBasedDose: string | null;
  readonly maxDose: string | null;
  readonly doseUnit: string | null;
  readonly frequency: string;
  readonly duration: string | null;
  readonly notes: string | null;
  readonly sourceLocation: string | null;
  readonly clinicalReviewStatus: string;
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
  readonly clinicalReviewStatus: string;
  readonly sourceProvenance: PharmacologySourceProvenance | null;
  readonly hasPublishedClinicalMonograph: boolean;
  readonly products: readonly PharmacologyProductDetail[];
  readonly renameEntries: readonly PharmacologyRenameDetail[];
  readonly dosages: readonly PharmacologyDosageDetail[];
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
  if (isDatabaseConnectivityError(error)) return true;
  if (
    error instanceof Error &&
    /Missing Hyperdrive binding \(HYPERDRIVE\)/i.test(error.message)
  ) {
    return true;
  }
  return false;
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

/**
 * Pesquisa no catalogo farmacologico brasileiro (principios ativos, nomes comerciais confirmados,
 * apresentacoes, concentracoes, formas, registro ANVISA e RENAME 2024) sob FORCE RLS.
 * Somente vinculos confirmados (`official_id_confirmed` / `strong_documentary_match`) sao expostos.
 */
export async function searchPharmacologyCatalog(
  actor: VerifiedActorContext,
  filters: PharmacologySearchFilters = {},
  options: RuntimeConnectionOptions = {},
): Promise<PharmacologyCatalogSearchResult> {
  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());
  const normQuery = normalizePharmaText(filters.query ?? "");
  const limit = Math.min(Math.max(filters.limit ?? 30, 1), 100);

  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        const ingRows = await tx
          .select()
          .from(activeIngredients)
          .where(
            and(
              eq(activeIngredients.isActive, true),
              inArray(activeIngredients.matchConfidence, [
                "official_id_confirmed",
                "strong_documentary_match",
              ]),
            ),
          )
          .orderBy(asc(activeIngredients.displayName));

        const prodRows = await tx
          .select()
          .from(anvisaRegulatoryProducts)
          .where(
            and(
              eq(anvisaRegulatoryProducts.isActive, true),
              inArray(anvisaRegulatoryProducts.matchConfidence, [
                "official_id_confirmed",
                "strong_documentary_match",
              ]),
            ),
          )
          .orderBy(asc(anvisaRegulatoryProducts.commercialName));

        const renameRows = await tx
          .select({
            id: renameEntries.id,
            activeIngredientId: renameEntries.activeIngredientId,
            activeIngredient: renameEntries.activeIngredient,
            financingComponent: renameEntries.financingComponent,
            presentation: renameEntries.presentation,
          })
          .from(renameEntries)
          .where(eq(renameEntries.verificationStatus, "verified"));

        const linkRows = await tx
          .select({
            activeIngredientId: diseaseActiveIngredientLinks.activeIngredientId,
            diseaseId: diseaseActiveIngredientLinks.diseaseId,
          })
          .from(diseaseActiveIngredientLinks)
          .innerJoin(diseases, eq(diseaseActiveIngredientLinks.diseaseId, diseases.id))
          .where(
            and(
              eq(diseases.editorialStatus, "published"),
              isNotNull(diseases.publishedVersionId),
              eq(diseases.isDemoPlaceholder, false),
            ),
          );

        const prodsByIng = new Map<string, (typeof prodRows)[number][]>();
        for (const p of prodRows) {
          const list = prodsByIng.get(p.activeIngredientId) ?? [];
          list.push(p);
          prodsByIng.set(p.activeIngredientId, list);
        }

        const renameByIng = new Map<string, { comps: Set<string>; count: number }>();
        for (const r of renameRows) {
          if (!r.activeIngredientId) continue;
          const entry = renameByIng.get(r.activeIngredientId) ?? {
            comps: new Set<string>(),
            count: 0,
          };
          entry.comps.add(r.financingComponent);
          entry.count += 1;
          renameByIng.set(r.activeIngredientId, entry);
        }

        const chaptersByIng = new Map<string, Set<string>>();
        for (const lk of linkRows) {
          const set = chaptersByIng.get(lk.activeIngredientId) ?? new Set<string>();
          set.add(lk.diseaseId);
          chaptersByIng.set(lk.activeIngredientId, set);
        }

        const ranked: Array<PharmacologyCatalogItem & { rank: number }> = [];

        for (const ing of ingRows) {
          const ingProds = prodsByIng.get(ing.id) ?? [];
          const ingRename = renameByIng.get(ing.id);
          const renameComps = ingRename ? Array.from(ingRename.comps) : [];
          const renameCount = ingRename?.count ?? 0;

          if (filters.susOnly && renameCount === 0) continue;
          if (filters.susComponent && !renameComps.includes(filters.susComponent)) {
            continue;
          }
          if (filters.highRiskOnly && !ing.isHighRiskMedication) continue;

          const commercialSet = new Set<string>();
          const concSet = new Set<string>();
          const formSet = new Set<string>();
          const stripeSet = new Set<string>();
          let hospAny = false;
          let minPmc18: number | null = null;
          let maxPmc18: number | null = null;
          let matchedPresentationHighlight: string | null = null;

          let bestRank = normQuery ? 0 : 50;

          if (normQuery) {
            if (ing.normalizedName === normQuery) {
              bestRank = 100;
            } else if (ing.normalizedName.startsWith(normQuery)) {
              bestRank = 92;
            } else if (ing.normalizedName.includes(normQuery)) {
              bestRank = 85;
            } else if (
              ing.synonyms.some((s) => normalizePharmaText(s).includes(normQuery))
            ) {
              bestRank = 82;
            } else if (
              ing.therapeuticClasses.some((c) =>
                normalizePharmaText(c).includes(normQuery),
              )
            ) {
              bestRank = 65;
            }
          }

          for (const p of ingProds) {
            commercialSet.add(p.commercialName);
            if (p.concentrationText) concSet.add(p.concentrationText);
            if (p.pharmaceuticalForm) formSet.add(p.pharmaceuticalForm);
            if (p.stripeClassification) stripeSet.add(p.stripeClassification);
            if (p.hospitalRestricted) hospAny = true;
            if (typeof p.pmc18Cents === "number") {
              minPmc18 = minPmc18 === null ? p.pmc18Cents : Math.min(minPmc18, p.pmc18Cents);
              maxPmc18 = maxPmc18 === null ? p.pmc18Cents : Math.max(maxPmc18, p.pmc18Cents);
            }

            if (normQuery) {
              const normComm = normalizePharmaText(p.commercialName);
              const normPres = normalizePharmaText(p.presentationRaw);
              const normForm = normalizePharmaText(p.pharmaceuticalForm ?? "");
              const normReg = `${p.anvisaRegistration9 ?? ""} ${p.anvisaRegistration13 ?? ""} ${p.ean1 ?? ""}`;

              if (normComm === normQuery) {
                if (bestRank < 95) bestRank = 95;
                matchedPresentationHighlight = `${p.commercialName} — ${p.presentationRaw}`;
              } else if (normComm.includes(normQuery)) {
                if (bestRank < 84) bestRank = 84;
                if (!matchedPresentationHighlight) {
                  matchedPresentationHighlight = `${p.commercialName} — ${p.presentationRaw}`;
                }
              } else if (
                normReg.includes(normQuery.replace(/\D/g, "")) &&
                normQuery.replace(/\D/g, "").length >= 6
              ) {
                if (bestRank < 96) bestRank = 96;
                matchedPresentationHighlight = `Registro ANVISA ${p.anvisaRegistration13 ?? p.anvisaRegistration9} · ${p.commercialName}`;
              } else if (normPres.includes(normQuery) || normForm.includes(normQuery)) {
                if (bestRank < 72) bestRank = 72;
                if (!matchedPresentationHighlight) {
                  matchedPresentationHighlight = `${p.commercialName} — ${p.presentationRaw}`;
                }
              }
            }
          }

          if (normQuery && bestRank === 0) continue;

          // Leve bonus de ordenacao para principios ativos com RENAME ou capitulo publicado
          const chapterCount = chaptersByIng.get(ing.id)?.size ?? 0;
          if (!normQuery) {
            bestRank += chapterCount * 15 + (renameCount > 0 ? 10 : 0);
          }

          ranked.push({
            id: ing.id,
            slug: ing.slug,
            displayName: ing.displayName,
            dcbName: ing.dcbName,
            therapeuticClasses: ing.therapeuticClasses,
            isCombination: ing.isCombination,
            isHighRiskMedication: ing.isHighRiskMedication,
            highRiskCategory: ing.highRiskCategory,
            matchConfidence: ing.matchConfidence,
            clinicalReviewStatus: ing.clinicalReviewStatus,
            presentationsCount: ingProds.length,
            sampleCommercialNames: Array.from(commercialSet).slice(0, 6),
            sampleConcentrations: Array.from(concSet).slice(0, 5),
            sampleForms: Array.from(formSet).slice(0, 4),
            sampleStripes: Array.from(stripeSet).slice(0, 3),
            hospitalRestrictedAny: hospAny,
            renameComponents: renameComps,
            renameEntriesCount: renameCount,
            cmedPmc18MinCents: minPmc18,
            cmedPmc18MaxCents: maxPmc18,
            linkedPublishedChaptersCount: chapterCount,
            matchedPresentationHighlight,
            rank: bestRank,
          });
        }

        const items = ranked
          .sort((a, b) => b.rank - a.rank || a.displayName.localeCompare(b.displayName, "pt-BR"))
          .slice(0, limit)
          .map((item) => ({
            id: item.id,
            slug: item.slug,
            displayName: item.displayName,
            dcbName: item.dcbName,
            therapeuticClasses: item.therapeuticClasses,
            isCombination: item.isCombination,
            isHighRiskMedication: item.isHighRiskMedication,
            highRiskCategory: item.highRiskCategory,
            matchConfidence: item.matchConfidence,
            clinicalReviewStatus: item.clinicalReviewStatus,
            presentationsCount: item.presentationsCount,
            sampleCommercialNames: item.sampleCommercialNames,
            sampleConcentrations: item.sampleConcentrations,
            sampleForms: item.sampleForms,
            sampleStripes: item.sampleStripes,
            hospitalRestrictedAny: item.hospitalRestrictedAny,
            renameComponents: item.renameComponents,
            renameEntriesCount: item.renameEntriesCount,
            cmedPmc18MinCents: item.cmedPmc18MinCents,
            cmedPmc18MaxCents: item.cmedPmc18MaxCents,
            linkedPublishedChaptersCount: item.linkedPublishedChaptersCount,
            matchedPresentationHighlight: item.matchedPresentationHighlight,
          }));

        return {
          status: "ok" as const,
          totalActiveIngredients: ingRows.length,
          totalRegulatoryProducts: prodRows.length,
          totalRenameEntries: renameRows.length,
          items,
        };
      },
      {
        env: runtimeEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );
  } catch (error) {
    if (isDbUnavailable(error)) {
      return {
        status: "unavailable",
        totalActiveIngredients: 0,
        totalRegulatoryProducts: 0,
        totalRenameEntries: 0,
        items: [],
      };
    }
    throw error;
  }
}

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

        // Somente expoe posologias de ficha clinica PUBLICADA (nunca rascunho!)
        let hasPublishedClinicalMonograph = false;
        let dosageRows: PharmacologyDosageDetail[] = [];

        if (ing.medicationId) {
          const medRows = await tx
            .select({
              id: medications.id,
              editorialStatus: medications.editorialStatus,
              publishedVersionId: medications.publishedVersionId,
            })
            .from(medications)
            .where(
              and(
                eq(medications.id, ing.medicationId),
                eq(medications.editorialStatus, "published"),
                isNotNull(medications.publishedVersionId),
                eq(medications.isDemoPlaceholder, false),
              ),
            )
            .limit(1);

          if (medRows[0]) {
            hasPublishedClinicalMonograph = true;
            const rawDosages = await tx
              .select()
              .from(medicationDosages)
              .where(eq(medicationDosages.medicationId, medRows[0].id));
            dosageRows = rawDosages.map((d) => ({
              id: d.id,
              population: d.population,
              indicationContext: d.indicationContext,
              route: d.route,
              dosePerAdministration: d.dosePerAdministration,
              dailyDose: d.dailyDose,
              weightBasedDose: d.weightBasedDose,
              maxDose: d.maxDose,
              doseUnit: d.doseUnit,
              frequency: d.frequency,
              duration: d.duration,
              notes: d.notes,
              sourceLocation: d.sourceLocation ?? null,
              clinicalReviewStatus: d.clinicalReviewStatus,
            }));
          }
        }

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
            clinicalReviewStatus: ing.clinicalReviewStatus,
            sourceProvenance: ing.sourceProvenance ?? null,
            hasPublishedClinicalMonograph,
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
