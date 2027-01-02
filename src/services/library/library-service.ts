import { getCloudflareContext } from "@opennextjs/cloudflare";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import {
  AuthConfigurationError,
  AuthDatabaseUnavailableError,
  getServerActorContext,
  isDatabaseConnectivityError,
} from "@/auth";
import { ANONYMOUS_ACTOR, type VerifiedActorContext } from "@/db/actor";
import {
  withActorTransaction,
  type CloudflareRuntimeDbEnv,
  type RuntimeConnectionOptions,
} from "@/db/runtime";
import { diseases, specialties } from "@/db/schema/clinical";
import { contentVersions } from "@/db/schema/governance";
import { parseDiseasePublishedSnapshot } from "./snapshot";
import { buildDiseaseHierarchyTree } from "./tree";
import type {
  LibraryAccessLevel,
  LibraryDiseaseSummary,
  LibraryOverviewResult,
  LibrarySpecialtyItem,
  SpecialtyLibraryResult,
} from "./types";

export class LibraryDatabaseUnavailableError extends Error {
  constructor(
    message = "Clinical library database connection is temporarily unavailable.",
  ) {
    super(message);
    this.name = "LibraryDatabaseUnavailableError";
  }
}

/**
 * Le o binding HYPERDRIVE do contexto atual do OpenNext/Cloudflare (por requisicao).
 * Retorna objeto vazio fora do runtime OpenNext/Cloudflare (ex.: Vitest / Node local).
 * Nunca le DIRECT_DATABASE_URL.
 */
export async function tryResolveCloudflareAppEnv(): Promise<CloudflareRuntimeDbEnv> {
  try {
    const context = await getCloudflareContext({ async: true });
    const rawEnv = context?.env as Partial<CloudflareRuntimeDbEnv> | undefined;
    if (!rawEnv?.HYPERDRIVE) {
      return {};
    }
    return {
      HYPERDRIVE: rawEnv.HYPERDRIVE,
    };
  } catch {
    return {};
  }
}

function isAppDatabaseUnavailableError(error: unknown): boolean {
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

function resolveAccessLevel(actor: VerifiedActorContext): LibraryAccessLevel {
  return actor.kind === "authenticated" ? "authenticated" : "anonymous";
}

function buildPublishedDiseaseConditions(actor: VerifiedActorContext) {
  // Defesa em profundidade: mesmo para perfis editoriais (editor, clinical_reviewer, admin)
  // que possuem permissao RLS de leitura de rascunhos no banco, a camada publica da
  // Biblioteca Clinica exibe ESTRITAMENTE capitulos publicados, com snapshot imutavel
  // vinculado e is_demo_placeholder = false.
  const conditions = [
    eq(diseases.editorialStatus, "published"),
    isNotNull(diseases.publishedVersionId),
    eq(diseases.isDemoPlaceholder, false),
  ];

  if (actor.role === "anon") {
    conditions.push(eq(diseases.visibility, "public_selected"));
  }

  return conditions;
}

function mapSpecialtyItem(
  row: {
    readonly id: string;
    readonly slug: string;
    readonly name: string;
    readonly description: string | null;
    readonly iconName: string | null;
    readonly isPilot: boolean;
    readonly sortOrder: number;
  },
  publishedChapterCount: number,
): LibrarySpecialtyItem {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    iconName: row.iconName,
    isPilot: row.isPilot,
    sortOrder: row.sortOrder,
    publishedChapterCount,
    maturity:
      publishedChapterCount > 0 ? "published" : "specialty_registered",
  };
}

/**
 * Lista todas as especialidades ativas da CLINBASE com a contagem real de capitulos
 * publicados visiveis ao ator, executando em uma unica transacao `withActorTransaction`
 * sob FORCE ROW LEVEL SECURITY (role `clinbase_app`).
 */
export async function listLibrarySpecialties(
  actor: VerifiedActorContext,
  options: RuntimeConnectionOptions = {},
): Promise<Extract<LibraryOverviewResult, { status: "ok" }>> {
  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());

  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        const specialtyRows = await tx
          .select({
            id: specialties.id,
            slug: specialties.slug,
            name: specialties.name,
            description: specialties.description,
            iconName: specialties.iconName,
            isPilot: specialties.isPilot,
            sortOrder: specialties.sortOrder,
          })
          .from(specialties)
          .where(eq(specialties.isActive, true))
          .orderBy(asc(specialties.sortOrder), asc(specialties.name));

        const countRows = await tx
          .select({
            specialtyId: diseases.specialtyId,
            publishedCount: sql<number>`count(*)::int`,
          })
          .from(diseases)
          .where(and(...buildPublishedDiseaseConditions(actor)))
          .groupBy(diseases.specialtyId);

        const countBySpecialtyId = new Map<string, number>();
        for (const row of countRows) {
          countBySpecialtyId.set(row.specialtyId, Number(row.publishedCount) || 0);
        }

        let totalPublishedChapters = 0;
        const items = specialtyRows.map((row) => {
          const count = countBySpecialtyId.get(row.id) ?? 0;
          totalPublishedChapters += count;
          return mapSpecialtyItem(row, count);
        });

        return {
          status: "ok" as const,
          accessLevel: resolveAccessLevel(actor),
          actorRole: actor.role,
          specialties: items,
          totalPublishedChapters,
        };
      },
      {
        env: runtimeEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );
  } catch (error) {
    if (isAppDatabaseUnavailableError(error)) {
      throw new LibraryDatabaseUnavailableError();
    }
    throw error;
  }
}

/**
 * Carrega uma especialidade ativa pelo slug e sua arvore hierarquica de capitulos/doencas
 * estritamente publicados e visiveis ao ator, em uma unica transacao `withActorTransaction`
 * sob FORCE ROW LEVEL SECURITY (role `clinbase_app`).
 */
export async function getSpecialtyLibrary(
  actor: VerifiedActorContext,
  rawSlug: string,
  options: RuntimeConnectionOptions = {},
): Promise<Exclude<SpecialtyLibraryResult, { status: "unavailable" }>> {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug || slug.length > 120) {
    return { status: "not_found" };
  }

  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());

  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        const specialtyRows = await tx
          .select({
            id: specialties.id,
            slug: specialties.slug,
            name: specialties.name,
            description: specialties.description,
            iconName: specialties.iconName,
            isPilot: specialties.isPilot,
            sortOrder: specialties.sortOrder,
          })
          .from(specialties)
          .where(and(eq(specialties.slug, slug), eq(specialties.isActive, true)))
          .limit(1);

        const specialtyRow = specialtyRows[0];
        if (!specialtyRow) {
          return { status: "not_found" as const };
        }

        const diseaseRows = await tx
          .select({
            id: diseases.id,
            specialtyId: diseases.specialtyId,
            parentId: diseases.parentId,
            slug: diseases.slug,
            name: diseases.name,
            summary: diseases.summary,
            icd10Codes: diseases.icd10Codes,
            visibility: diseases.visibility,
            currentVersion: diseases.currentVersion,
            lastReviewedAt: diseases.lastReviewedAt,
            sortOrder: diseases.sortOrder,
            publishedSnapshot: contentVersions.publishedSnapshot,
          })
          .from(diseases)
          .leftJoin(
            contentVersions,
            eq(diseases.publishedVersionId, contentVersions.id),
          )
          .where(
            and(
              eq(diseases.specialtyId, specialtyRow.id),
              ...buildPublishedDiseaseConditions(actor),
            ),
          )
          .orderBy(asc(diseases.sortOrder), asc(diseases.name));

        const summaries: LibraryDiseaseSummary[] = diseaseRows.map((row) => {
          const parsedSnapshot = parseDiseasePublishedSnapshot(
            row.publishedSnapshot,
            row.id,
          );
          return {
            id: row.id,
            specialtyId: row.specialtyId,
            parentId: row.parentId,
            slug: row.slug,
            name: parsedSnapshot?.name ?? row.name,
            summary: parsedSnapshot?.summary ?? row.summary,
            icd10Codes: parsedSnapshot
              ? [...parsedSnapshot.icd10Codes]
              : Array.isArray(row.icd10Codes)
                ? row.icd10Codes
                : [],
            visibility: row.visibility,
            currentVersion: row.currentVersion,
            lastReviewedAt: row.lastReviewedAt ?? null,
            sortOrder: row.sortOrder,
          };
        });

        const chapterTree = buildDiseaseHierarchyTree(summaries);
        const specialty = mapSpecialtyItem(specialtyRow, summaries.length);

        return {
          status: "ok" as const,
          accessLevel: resolveAccessLevel(actor),
          actorRole: actor.role,
          specialty,
          chapterTree,
          totalPublishedChapters: summaries.length,
        };
      },
      {
        env: runtimeEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );
  } catch (error) {
    if (isAppDatabaseUnavailableError(error)) {
      throw new LibraryDatabaseUnavailableError();
    }
    throw error;
  }
}

async function resolveActorFailSafeForPublicLibrary(): Promise<VerifiedActorContext> {
  try {
    return await getServerActorContext();
  } catch (error) {
    // Em paginas hibridas da Biblioteca (/biblioteca), se o banco de auth estiver
    // temporariamente indisponivel, falha fechado para ANONYMOUS_ACTOR (nunca expoe
    // conteudo restrito a autenticados nem provoca HTTP 500).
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

export interface LibraryPublishedSearchHit {
  readonly diseaseId: string;
  readonly slug: string;
  readonly name: string;
  readonly summary: string;
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly icd10Codes: readonly string[];
  readonly visibility: "public_selected" | "authenticated_only";
}

function normalizeSearchToken(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesSearchToken(haystack: string, needle: string): boolean {
  if (!needle) return false;
  if (needle.length <= 3) {
    const tokens = haystack.split(/[^a-z0-9]+/).filter(Boolean);
    return tokens.some((tok) => tok === needle || tok.startsWith(needle));
  }
  return haystack.includes(needle);
}

/**
 * Busca capitulos clinicos estritamente publicados e visiveis ao ator atual
 * (por nome, sinonimos, termos populares, CID-10 ou especialidade), sob FORCE RLS.
 * Jamais expoe rascunhos, capitulos em revisao ou conteudo `authenticated_only` a `anon`.
 */
export async function searchPublishedLibraryChapters(
  actor: VerifiedActorContext,
  rawQuery: string,
  options: RuntimeConnectionOptions & { readonly limit?: number } = {},
): Promise<readonly LibraryPublishedSearchHit[]> {
  const normalizedQuery = normalizeSearchToken(rawQuery);
  const maxItems = Math.min(Math.max(options.limit ?? 8, 1), 20);
  const runtimeEnv = options.env ?? (await tryResolveCloudflareAppEnv());

  try {
    return await withActorTransaction(
      actor,
      async (tx) => {
        const rows = await tx
          .select({
            id: diseases.id,
            slug: diseases.slug,
            name: diseases.name,
            summary: diseases.summary,
            icd10Codes: diseases.icd10Codes,
            synonyms: diseases.synonyms,
            popularTerms: diseases.popularTerms,
            visibility: diseases.visibility,
            specialtySlug: specialties.slug,
            specialtyName: specialties.name,
            publishedSnapshot: contentVersions.publishedSnapshot,
          })
          .from(diseases)
          .innerJoin(specialties, eq(diseases.specialtyId, specialties.id))
          .leftJoin(
            contentVersions,
            eq(diseases.publishedVersionId, contentVersions.id),
          )
          .where(
            and(
              eq(specialties.isActive, true),
              ...buildPublishedDiseaseConditions(actor),
            ),
          )
          .orderBy(asc(diseases.name))
          .limit(100);

        const hits: Array<LibraryPublishedSearchHit & { rank: number }> = [];

        for (const row of rows) {
          const parsedSnap = parseDiseasePublishedSnapshot(
            row.publishedSnapshot,
            row.id,
          );
          const name = parsedSnap?.name ?? row.name;
          const summary = parsedSnap?.summary ?? row.summary;
          const icd10Codes = parsedSnap
            ? [...parsedSnap.icd10Codes]
            : Array.isArray(row.icd10Codes)
              ? row.icd10Codes
              : [];
          const synonyms = parsedSnap
            ? [...parsedSnap.synonyms]
            : Array.isArray(row.synonyms)
              ? row.synonyms
              : [];
          const popularTerms = Array.isArray(row.popularTerms)
            ? row.popularTerms
            : [];

          if (!normalizedQuery) {
            hits.push({
              diseaseId: row.id,
              slug: row.slug,
              name,
              summary,
              specialtySlug: row.specialtySlug,
              specialtyName: row.specialtyName,
              icd10Codes,
              visibility: row.visibility,
              rank: 50,
            });
            continue;
          }

          const normName = normalizeSearchToken(name);
          const normSpec = normalizeSearchToken(row.specialtyName);
          const normSummary = normalizeSearchToken(summary);
          const normCodes = icd10Codes.map(normalizeSearchToken);
          const normSyns = [...synonyms, ...popularTerms].map(
            normalizeSearchToken,
          );

          let rank = 0;
          if (
            normName === normalizedQuery ||
            normCodes.includes(normalizedQuery) ||
            normSyns.includes(normalizedQuery)
          ) {
            rank = 100;
          } else if (
            matchesSearchToken(normName, normalizedQuery) ||
            normSyns.some((s) => matchesSearchToken(s, normalizedQuery))
          ) {
            rank = 85;
          } else if (normCodes.some((c) => c.startsWith(normalizedQuery))) {
            rank = 80;
          } else if (
            matchesSearchToken(normSpec, normalizedQuery) ||
            matchesSearchToken(normSummary, normalizedQuery)
          ) {
            rank = 60;
          }

          if (rank > 0) {
            hits.push({
              diseaseId: row.id,
              slug: row.slug,
              name,
              summary,
              specialtySlug: row.specialtySlug,
              specialtyName: row.specialtyName,
              icd10Codes,
              visibility: row.visibility,
              rank,
            });
          }
        }

        return hits
          .sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name, "pt-BR"))
          .slice(0, maxItems)
          .map((item) => ({
            diseaseId: item.diseaseId,
            slug: item.slug,
            name: item.name,
            summary: item.summary,
            specialtySlug: item.specialtySlug,
            specialtyName: item.specialtyName,
            icd10Codes: item.icd10Codes,
            visibility: item.visibility,
          }));
      },
      {
        env: runtimeEnv,
        localFallbackUrl: options.localFallbackUrl,
        clientFactory: options.clientFactory,
      },
    );
  } catch (error) {
    if (isAppDatabaseUnavailableError(error)) {
      throw new LibraryDatabaseUnavailableError();
    }
    throw error;
  }
}

export async function loadPublishedLibrarySearchForCurrentActor(
  query: string,
  limit = 8,
): Promise<{
  readonly status: "ok" | "unavailable";
  readonly chapters: readonly LibraryPublishedSearchHit[];
}> {
  try {
    const actor = await resolveActorFailSafeForPublicLibrary();
    const chapters = await searchPublishedLibraryChapters(actor, query, {
      limit,
    });
    return { status: "ok", chapters };
  } catch (error) {
    if (isAppDatabaseUnavailableError(error)) {
      return { status: "unavailable", chapters: [] };
    }
    throw error;
  }
}

/**
 * Ponto de entrada server-side para `/biblioteca`.
 * Resolve o ator verificado no servidor e carrega a visao geral da Biblioteca
 * tratando indisponibilidade do banco sem HTTP 500 e sem expor detalhes internos.
 */
export async function loadLibraryOverviewForCurrentActor(): Promise<LibraryOverviewResult> {
  try {
    const actor = await resolveActorFailSafeForPublicLibrary();
    return await listLibrarySpecialties(actor);
  } catch (error) {
    if (isAppDatabaseUnavailableError(error)) {
      return { status: "unavailable" };
    }
    throw error;
  }
}

/**
 * Ponto de entrada server-side para `/biblioteca/[slug]`.
 * Resolve o ator verificado no servidor e carrega a especialidade e sua arvore
 * hierarquica de capitulos publicados tratando indisponibilidade sem HTTP 500.
 */
export async function loadSpecialtyLibraryForCurrentActor(
  slug: string,
): Promise<SpecialtyLibraryResult> {
  try {
    const actor = await resolveActorFailSafeForPublicLibrary();
    return await getSpecialtyLibrary(actor, slug);
  } catch (error) {
    if (isAppDatabaseUnavailableError(error)) {
      return { status: "unavailable" };
    }
    throw error;
  }
}
