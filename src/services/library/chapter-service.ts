import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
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
import { diseases, specialties } from "@/db/schema/clinical";
import { contentVersions, sources } from "@/db/schema/governance";
import {
  LibraryDatabaseUnavailableError,
  tryResolveCloudflareAppEnv,
} from "./library-service";
import {
  parseDiseasePublishedSnapshot,
  type ChapterReferenceItem,
  type ChapterVersionHistoryItem,
  type ClinicalSourceType,
  type PublishedDiseaseChapterData,
} from "./snapshot";

export type PublishedDiseaseChapterResult =
  | {
      readonly status: "ok";
      readonly chapter: PublishedDiseaseChapterData;
    }
  | {
      readonly status: "not_found";
    }
  | {
      readonly status: "requires_auth";
      readonly specialty: {
        readonly slug: string;
        readonly name: string;
      };
    }
  | {
      readonly status: "invalid_snapshot";
      readonly specialty: {
        readonly slug: string;
        readonly name: string;
      };
    }
  | {
      readonly status: "unavailable";
    };

function isProductionRuntime(explicit?: boolean): boolean {
  if (typeof explicit === "boolean") return explicit;
  return (
    typeof process !== "undefined" && process.env.NODE_ENV === "production"
  );
}

function isUnavailableError(error: unknown): boolean {
  if (
    error instanceof LibraryDatabaseUnavailableError ||
    isDatabaseConnectivityError(error)
  ) {
    return true;
  }
  if (
    error instanceof Error &&
    /Missing Hyperdrive binding \(HYPERDRIVE\)/i.test(error.message)
  ) {
    return true;
  }
  return false;
}

function sanitizeSafeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:"
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export interface GetPublishedDiseaseChapterOptions
  extends RuntimeConnectionOptions {
  readonly isProduction?: boolean;
}

/**
 * Carrega um capitulo clinico publicado EXCLUSIVAMENTE a partir do `published_snapshot`
 * imutavel armazenado em `public.content_versions`, sob `withActorTransaction` + `FORCE RLS`.
 *
 * Garantias:
 * - Nunca faz fallback para `disease_sections` ou `therapeutic_lines` operacionais.
 * - Exige `editorial_status = 'published'` e `published_version_id IS NOT NULL`.
 * - Bloqueia `is_demo_placeholder = true` em producao (em dev, apenas se permitido pelo RLS).
 * - Nunca retorna dados de `authenticated_only` para `anon` (defesa em profundidade alem do RLS).
 * - Historico de versoes expoe apenas metadados publicos (versao, data, resumo da mudanca),
 *   sem expor IDs privados de revisores/editores ou logs internos de auditoria.
 */
export async function getPublishedDiseaseChapter(
  actor: VerifiedActorContext,
  rawSpecialtySlug: string,
  rawDiseaseSlug: string,
  options: GetPublishedDiseaseChapterOptions = {},
): Promise<Exclude<PublishedDiseaseChapterResult, { status: "unavailable" }>> {
  const specialtySlug = rawSpecialtySlug.trim().toLowerCase();
  const diseaseSlug = rawDiseaseSlug.trim().toLowerCase();

  if (
    !specialtySlug ||
    !diseaseSlug ||
    specialtySlug.length > 120 ||
    diseaseSlug.length > 160
  ) {
    return { status: "not_found" };
  }

  const isProd = isProductionRuntime(options.isProduction);
  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());

  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        // 1. Verificar especialidade ativa
        const specialtyRows = await tx
          .select({
            id: specialties.id,
            slug: specialties.slug,
            name: specialties.name,
          })
          .from(specialties)
          .where(
            and(
              eq(specialties.slug, specialtySlug),
              eq(specialties.isActive, true),
            ),
          )
          .limit(1);

        const specialty = specialtyRows[0];
        if (!specialty) {
          return { status: "not_found" as const };
        }

        // 2. Buscar registro publicado da doenca na especialidade
        //    (RLS ja restringe anon/reader no banco; filtros abaixo reforcam para todos os papeis)
        const diseaseConditions = [
          eq(diseases.specialtyId, specialty.id),
          eq(diseases.slug, diseaseSlug),
          eq(diseases.editorialStatus, "published"),
          isNotNull(diseases.publishedVersionId),
        ];

        if (isProd) {
          diseaseConditions.push(eq(diseases.isDemoPlaceholder, false));
        }

        const diseaseRows = await tx
          .select({
            id: diseases.id,
            slug: diseases.slug,
            parentId: diseases.parentId,
            visibility: diseases.visibility,
            publishedVersionId: diseases.publishedVersionId,
            lastReviewedAt: diseases.lastReviewedAt,
            isDemoPlaceholder: diseases.isDemoPlaceholder,
          })
          .from(diseases)
          .where(and(...diseaseConditions))
          .limit(1);

        const disease = diseaseRows[0];
        if (!disease || !disease.publishedVersionId) {
          return { status: "not_found" as const };
        }

        // Bloqueio defensivo de placeholder em producao
        if (isProd && disease.isDemoPlaceholder) {
          return { status: "not_found" as const };
        }

        // Defesa em profundidade: jamais retornar conteudo `authenticated_only` para `anon`
        if (
          actor.role === "anon" &&
          disease.visibility === "authenticated_only"
        ) {
          return {
            status: "requires_auth" as const,
            specialty: { slug: specialty.slug, name: specialty.name },
          };
        }

        // 3. Carregar a versao publicada exata (`published_version_id`) — fonte unica de verdade
        const versionRows = await tx
          .select({
            id: contentVersions.id,
            versionNumber: contentVersions.versionNumber,
            publishedSnapshot: contentVersions.publishedSnapshot,
            changeSummary: contentVersions.changeSummary,
            publishedAt: contentVersions.publishedAt,
          })
          .from(contentVersions)
          .where(
            and(
              eq(contentVersions.id, disease.publishedVersionId),
              eq(contentVersions.entityType, "disease"),
              eq(contentVersions.entityId, disease.id),
            ),
          )
          .limit(1);

        const publishedVersion = versionRows[0];
        if (!publishedVersion) {
          return {
            status: "invalid_snapshot" as const,
            specialty: { slug: specialty.slug, name: specialty.name },
          };
        }

        const parsedSnapshot = parseDiseasePublishedSnapshot(
          publishedVersion.publishedSnapshot,
          disease.id,
        );
        if (!parsedSnapshot) {
          return {
            status: "invalid_snapshot" as const,
            specialty: { slug: specialty.slug, name: specialty.name },
          };
        }

        // 4. Capitulo pai (opcional, somente se publicado e visivel pelo RLS)
        let parentChapter: { readonly slug: string; readonly name: string } | null =
          null;
        if (disease.parentId) {
          const parentRows = await tx
            .select({
              slug: diseases.slug,
              name: diseases.name,
            })
            .from(diseases)
            .where(
              and(
                eq(diseases.id, disease.parentId),
                eq(diseases.editorialStatus, "published"),
                isNotNull(diseases.publishedVersionId),
              ),
            )
            .limit(1);
          if (parentRows[0]) {
            parentChapter = parentRows[0];
          }
        }

        // 5. Referencias: prioriza referencias congeladas no snapshot; se ausentes mas houver
        //    sourceIds resolvidos no snapshot, consulta apenas aqueles IDs (com degradacao segura).
        let references: readonly ChapterReferenceItem[] =
          parsedSnapshot.embeddedReferences;
        let referencesLoadFailed = false;

        if (
          references.length === 0 &&
          parsedSnapshot.referencedSourceIds.length > 0
        ) {
          try {
            const sourceRows = await tx
              .select({
                id: sources.id,
                institution: sources.institution,
                title: sources.title,
                sourceType: sources.sourceType,
                publicationYear: sources.publicationYear,
                versionLabel: sources.versionLabel,
                url: sources.url,
                accessedAt: sources.accessedAt,
              })
              .from(sources)
              .where(inArray(sources.id, [...parsedSnapshot.referencedSourceIds]));

            const byId = new Map(sourceRows.map((s) => [s.id, s]));
            references = parsedSnapshot.referencedSourceIds
              .map((id) => byId.get(id))
              .filter((row): row is NonNullable<typeof row> => Boolean(row))
              .map((row) => ({
                id: row.id,
                title: row.title,
                institution: row.institution,
                author: null,
                publicationYear: row.publicationYear,
                sourceType: row.sourceType as ClinicalSourceType,
                versionLabel: row.versionLabel ?? null,
                citationDetail: null,
                doi: null,
                url: sanitizeSafeUrl(row.url),
                accessedAt: row.accessedAt
                  ? row.accessedAt.toISOString()
                  : null,
              }));
          } catch {
            referencesLoadFailed = true;
          }
        }

        // 6. Historico publico de versoes publicadas (sem dados privados de editores/audit_logs)
        const historyRows = await tx
          .select({
            versionNumber: contentVersions.versionNumber,
            changeSummary: contentVersions.changeSummary,
            publishedAt: contentVersions.publishedAt,
            restoredFromVersionId: contentVersions.restoredFromVersionId,
          })
          .from(contentVersions)
          .where(
            and(
              eq(contentVersions.entityType, "disease"),
              eq(contentVersions.entityId, disease.id),
            ),
          )
          .orderBy(desc(contentVersions.versionNumber))
          .limit(20);

        const versionHistory: ChapterVersionHistoryItem[] = historyRows.map(
          (row) => ({
            versionNumber: row.versionNumber,
            changeSummary: row.changeSummary,
            publishedAt: row.publishedAt.toISOString(),
            isRestoration: row.restoredFromVersionId !== null,
          }),
        );

        return {
          status: "ok" as const,
          chapter: {
            diseaseId: disease.id,
            slug: disease.slug,
            specialty,
            parentChapter,
            visibility: disease.visibility,
            isDemoPlaceholder: disease.isDemoPlaceholder,
            versionNumber: publishedVersion.versionNumber,
            versionChangeSummary: publishedVersion.changeSummary,
            publishedAt: publishedVersion.publishedAt.toISOString(),
            lastReviewedAt: disease.lastReviewedAt
              ? disease.lastReviewedAt.toISOString()
              : null,
            snapshotCapturedAt: parsedSnapshot.capturedAt,
            name: parsedSnapshot.name,
            summary: parsedSnapshot.summary,
            synonyms: parsedSnapshot.synonyms,
            icd10Codes: parsedSnapshot.icd10Codes,
            sections: parsedSnapshot.sections,
            therapeuticLines: parsedSnapshot.therapeuticLines,
            references,
            claims: parsedSnapshot.claims,
            brazilianApplicability: parsedSnapshot.brazilianApplicability,
            algorithms: parsedSnapshot.algorithms,
            referencesLoadFailed,
            versionHistory,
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
    if (isUnavailableError(error)) {
      throw new LibraryDatabaseUnavailableError();
    }
    throw error;
  }
}

async function resolveActorSafeForChapter(): Promise<VerifiedActorContext> {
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
 * Ponto de entrada server-side para `/biblioteca/[slug]/[diseaseSlug]` e API de leitura.
 */
export async function loadPublishedDiseaseChapterForCurrentActor(
  specialtySlug: string,
  diseaseSlug: string,
): Promise<PublishedDiseaseChapterResult> {
  try {
    const actor = await resolveActorSafeForChapter();
    return await getPublishedDiseaseChapter(actor, specialtySlug, diseaseSlug);
  } catch (error) {
    if (isUnavailableError(error)) {
      return { status: "unavailable" };
    }
    throw error;
  }
}
