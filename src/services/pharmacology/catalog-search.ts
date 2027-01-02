import { sql } from "drizzle-orm";
import type { VerifiedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { tryResolveCloudflareAppEnv } from "@/services/library/library-service";
import { normalizePharmaText } from "./ingestion-engine";
import type {
  PharmacologyCatalogItem,
  PharmacologyCatalogSearchResult,
  PharmacologySearchFilters,
} from "./pharmacology-service";
import { isPharmacologyDbUnavailable } from "./pharmacology-errors";

interface CatalogRow extends Record<string, unknown> {
  id: string;
  slug: string;
  display_name: string;
  dcb_name: string | null;
  therapeutic_classes: string[];
  is_combination: boolean;
  is_high_risk_medication: boolean;
  high_risk_category: string | null;
  match_confidence: string;
  identity_classification: string;
  clinical_review_status: string;
  presentations_count: number;
  sample_commercial_names: string[] | null;
  sample_concentrations: string[] | null;
  sample_forms: string[] | null;
  sample_stripes: string[] | null;
  hospital_restricted_any: boolean;
  rename_components: string[] | null;
  rename_entries_count: number;
  pmc18_min: number | null;
  pmc18_max: number | null;
  linked_chapters: number;
  highlight: string | null;
}

const CONFIRMED_QUARANTINE_FREE = sql`p.is_active = true
  AND p.match_confidence IN ('official_id_confirmed', 'strong_documentary_match')
  AND p.quarantine_status IN ('none', 'resolved_confirmed')`;

/**
 * Pesquisa no catalogo farmacologico nacional (escala de ~2,2 mil principios ativos e ~26 mil apresentacoes).
 * A agregacao e feita no PostgreSQL (sob FORCE RLS / clinbase_app) para nao carregar o catalogo em memoria.
 * Apresentacoes em quarentena ou conflitantes NUNCA sao retornadas (alem do filtro RLS, filtro explicito aqui).
 */
export async function searchPharmacologyCatalog(
  actor: VerifiedActorContext,
  filters: PharmacologySearchFilters = {},
  options: RuntimeConnectionOptions = {},
): Promise<PharmacologyCatalogSearchResult> {
  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());
  const normQuery = normalizePharmaText(filters.query ?? "");
  const digits = normQuery.replace(/\D/g, "");
  const limit = Math.min(Math.max(filters.limit ?? 30, 1), 100);
  const likeQuery = `%${normQuery.replace(/[%_\\]/g, "\\$&")}%`;
  const prefixQuery = `${normQuery.replace(/[%_\\]/g, "\\$&")}%`;
  const registrationQuery = digits.length >= 6 ? `${digits}%` : null;

  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        const hasQuery = normQuery.length > 0;

        const rows = await tx.execute<CatalogRow>(sql`
          WITH prod AS (
            SELECT
              p.active_ingredient_id,
              count(*)::int AS presentations_count,
              (array_agg(DISTINCT p.commercial_name ORDER BY p.commercial_name))[1:6] AS sample_commercial_names,
              (array_agg(DISTINCT p.concentration_text) FILTER (WHERE p.concentration_text IS NOT NULL))[1:5] AS sample_concentrations,
              (array_agg(DISTINCT p.pharmaceutical_form) FILTER (WHERE p.pharmaceutical_form IS NOT NULL))[1:4] AS sample_forms,
              (array_agg(DISTINCT p.stripe_classification) FILTER (WHERE p.stripe_classification IS NOT NULL))[1:3] AS sample_stripes,
              bool_or(p.hospital_restricted) AS hospital_restricted_any,
              min(p.pmc_18_cents) AS pmc18_min,
              max(p.pmc_18_cents) AS pmc18_max,
              ${
                hasQuery
                  ? sql`max(
                  CASE
                    WHEN ${registrationQuery}::text IS NOT NULL
                      AND (coalesce(p.anvisa_registration_13, '') LIKE ${registrationQuery ?? ""}
                        OR coalesce(p.anvisa_registration_9, '') LIKE ${registrationQuery ?? ""}
                        OR coalesce(p.ean_1, '') LIKE ${registrationQuery ?? ""}) THEN 96
                    WHEN lower(unaccent(p.commercial_name)) = ${normQuery} THEN 95
                    WHEN lower(unaccent(p.commercial_name)) LIKE ${likeQuery} ESCAPE '\\' THEN 84
                    WHEN lower(unaccent(p.presentation_raw)) LIKE ${likeQuery} ESCAPE '\\'
                      OR lower(unaccent(coalesce(p.pharmaceutical_form, ''))) LIKE ${likeQuery} ESCAPE '\\'
                      OR lower(unaccent(coalesce(p.concentration_text, ''))) LIKE ${likeQuery} ESCAPE '\\' THEN 72
                    ELSE 0
                  END
                ) AS product_rank,
                (array_agg(p.commercial_name || ' — ' || p.presentation_raw ORDER BY
                  CASE WHEN lower(unaccent(p.commercial_name)) LIKE ${likeQuery} ESCAPE '\\'
                       OR lower(unaccent(p.presentation_raw)) LIKE ${likeQuery} ESCAPE '\\' THEN 0 ELSE 1 END,
                  p.commercial_name))[1] AS highlight`
                  : sql`0 AS product_rank, NULL::text AS highlight`
              }
            FROM public.anvisa_regulatory_products p
            WHERE ${CONFIRMED_QUARANTINE_FREE}
            GROUP BY p.active_ingredient_id
          ),
          ren AS (
            SELECT
              r.active_ingredient_id,
              count(*)::int AS rename_entries_count,
              array_agg(DISTINCT r.financing_component::text) AS rename_components
            FROM public.rename_entries r
            WHERE r.verification_status = 'verified' AND r.active_ingredient_id IS NOT NULL
            GROUP BY r.active_ingredient_id
          ),
          chap AS (
            SELECT l.active_ingredient_id, count(DISTINCT l.disease_id)::int AS linked_chapters
            FROM public.disease_active_ingredient_links l
            JOIN public.diseases d ON d.id = l.disease_id
            WHERE d.editorial_status = 'published'
              AND d.published_version_id IS NOT NULL
              AND d.is_demo_placeholder = false
            GROUP BY l.active_ingredient_id
          )
          SELECT * FROM (
            SELECT
              ai.id, ai.slug, ai.display_name, ai.dcb_name, ai.therapeutic_classes,
              ai.is_combination, ai.is_high_risk_medication, ai.high_risk_category,
              ai.match_confidence, ai.identity_classification, ai.clinical_review_status,
              coalesce(prod.presentations_count, 0) AS presentations_count,
              prod.sample_commercial_names, prod.sample_concentrations, prod.sample_forms, prod.sample_stripes,
              coalesce(prod.hospital_restricted_any, false) AS hospital_restricted_any,
              ren.rename_components,
              coalesce(ren.rename_entries_count, 0) AS rename_entries_count,
              prod.pmc18_min, prod.pmc18_max,
              coalesce(chap.linked_chapters, 0) AS linked_chapters,
              prod.highlight,
              ${
                hasQuery
                  ? sql`greatest(
                      CASE
                        WHEN ai.normalized_name = ${normQuery} THEN 100
                        WHEN ai.normalized_name LIKE ${prefixQuery} ESCAPE '\\' THEN 92
                        WHEN ai.normalized_name LIKE ${likeQuery} ESCAPE '\\' THEN 85
                        WHEN EXISTS (
                          SELECT 1 FROM unnest(ai.synonyms) s
                          WHERE lower(unaccent(s)) LIKE ${likeQuery} ESCAPE '\\'
                        ) THEN 82
                        WHEN EXISTS (
                          SELECT 1 FROM unnest(ai.therapeutic_classes) c
                          WHERE lower(unaccent(c)) LIKE ${likeQuery} ESCAPE '\\'
                        ) THEN 65
                        ELSE 0
                      END,
                      coalesce(prod.product_rank, 0)
                    )`
                  : sql`50 + coalesce(chap.linked_chapters, 0) * 15 + CASE WHEN coalesce(ren.rename_entries_count, 0) > 0 THEN 10 ELSE 0 END`
              } AS rank
            FROM public.active_ingredients ai
            LEFT JOIN prod ON prod.active_ingredient_id = ai.id
            LEFT JOIN ren ON ren.active_ingredient_id = ai.id
            LEFT JOIN chap ON chap.active_ingredient_id = ai.id
            WHERE ai.is_active = true
              AND ai.match_confidence IN ('official_id_confirmed', 'strong_documentary_match')
              AND ai.identity_classification <> 'conflicting'
              AND coalesce(prod.presentations_count, 0) > 0
              ${filters.susOnly ? sql`AND coalesce(ren.rename_entries_count, 0) > 0` : sql``}
              ${
                filters.susComponent
                  ? sql`AND ${filters.susComponent} = ANY (coalesce(ren.rename_components, ARRAY[]::text[]))`
                  : sql``
              }
              ${filters.highRiskOnly ? sql`AND ai.is_high_risk_medication = true` : sql``}
          ) ranked
          WHERE ${hasQuery ? sql`rank > 0` : sql`true`}
          ORDER BY rank DESC, display_name ASC
          LIMIT ${limit}
        `);

        const totals = await tx.execute<{
          ingredients: number;
          products: number;
          rename: number;
        }>(sql`
          SELECT
            (SELECT count(*)::int FROM public.active_ingredients ai
              WHERE ai.is_active = true
                AND ai.match_confidence IN ('official_id_confirmed', 'strong_documentary_match')
                AND ai.identity_classification <> 'conflicting'
                AND EXISTS (
                  SELECT 1 FROM public.anvisa_regulatory_products p
                  WHERE p.active_ingredient_id = ai.id AND ${CONFIRMED_QUARANTINE_FREE}
                )) AS ingredients,
            (SELECT count(*)::int FROM public.anvisa_regulatory_products p
              WHERE ${CONFIRMED_QUARANTINE_FREE}) AS products,
            (SELECT count(*)::int FROM public.rename_entries r
              WHERE r.verification_status = 'verified') AS rename
        `);

        const items: PharmacologyCatalogItem[] = rows.rows.map((r) => ({
          id: r.id,
          slug: r.slug,
          displayName: r.display_name,
          dcbName: r.dcb_name,
          therapeuticClasses: r.therapeutic_classes ?? [],
          isCombination: r.is_combination,
          isHighRiskMedication: r.is_high_risk_medication,
          highRiskCategory: r.high_risk_category,
          matchConfidence: r.match_confidence,
          identityClassification: r.identity_classification,
          clinicalReviewStatus: r.clinical_review_status,
          presentationsCount: Number(r.presentations_count),
          sampleCommercialNames: r.sample_commercial_names ?? [],
          sampleConcentrations: r.sample_concentrations ?? [],
          sampleForms: r.sample_forms ?? [],
          sampleStripes: r.sample_stripes ?? [],
          hospitalRestrictedAny: r.hospital_restricted_any,
          renameComponents: r.rename_components ?? [],
          renameEntriesCount: Number(r.rename_entries_count),
          cmedPmc18MinCents: r.pmc18_min === null ? null : Number(r.pmc18_min),
          cmedPmc18MaxCents: r.pmc18_max === null ? null : Number(r.pmc18_max),
          linkedPublishedChaptersCount: Number(r.linked_chapters),
          matchedPresentationHighlight: hasQuery ? r.highlight : null,
        }));

        const t = totals.rows[0];
        return {
          status: "ok" as const,
          totalActiveIngredients: Number(t?.ingredients ?? 0),
          totalRegulatoryProducts: Number(t?.products ?? 0),
          totalRenameEntries: Number(t?.rename ?? 0),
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
    if (isPharmacologyDbUnavailable(error)) {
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
