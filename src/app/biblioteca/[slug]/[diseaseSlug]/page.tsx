import React, { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ChevronRight, ShieldCheck } from "lucide-react";
import {
  buildCleanCopyTextForSection,
  DISEASE_SECTION_LABELS,
  loadPublishedDiseaseChapterForCurrentActor,
} from "@/services/library";
import { SUS_COMPONENT_LABELS } from "@/services/evidence/constants";
import { loadLinkedMedicationsForPublishedChapter } from "@/services/pharmacology";
import { LibraryUnavailableState } from "@/components/library/LibraryUnavailableState";
import { ChapterClaimCard } from "@/components/library/chapter/ChapterClaimCard";
import { ChapterEvidenceSection } from "@/components/library/chapter/ChapterEvidenceSection";
import { ChapterMarkdownContent } from "@/components/library/chapter/ChapterMarkdownContent";
import {
  ChapterAuthRequiredState,
  ChapterInvalidSnapshotState,
} from "@/components/library/chapter/ChapterStateViews";
import {
  ChapterTableOfContents,
  type TocEntry,
} from "@/components/library/chapter/ChapterTableOfContents";
import { ChapterTherapeuticLines } from "@/components/library/chapter/ChapterTherapeuticLines";
import { ChapterVersionHistory } from "@/components/library/chapter/ChapterVersionHistory";
import { CopyBlockButton } from "@/components/library/chapter/CopyBlockButton";

export const dynamic = "force-dynamic";

const getCachedPublishedChapter = cache(
  async (specialtySlug: string, diseaseSlug: string) => {
    return loadPublishedDiseaseChapterForCurrentActor(
      specialtySlug,
      diseaseSlug,
    );
  },
);

function formatDatePtBr(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * Metadados seguros: jamais vaza título, resumo ou existência de capítulos
 * restritos (`requires_auth`), não publicados (`not_found`) ou corrompidos.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; diseaseSlug: string }>;
}): Promise<Metadata> {
  const { slug, diseaseSlug } = await params;
  const result = await getCachedPublishedChapter(slug, diseaseSlug);

  if (result.status === "requires_auth") {
    return {
      title: "Conteúdo restrito · Biblioteca Clínica · CLINBASE",
      robots: { index: false, follow: false },
    };
  }

  if (result.status !== "ok") {
    return {
      title: "Biblioteca Clínica · CLINBASE",
    };
  }

  return {
    title: `${result.chapter.name} · ${result.chapter.specialty.name} · CLINBASE`,
    description: result.chapter.summary,
  };
}

export default async function DiseaseChapterPage({
  params,
}: {
  params: Promise<{ slug: string; diseaseSlug: string }>;
}) {
  const { slug, diseaseSlug } = await params;
  const result = await getCachedPublishedChapter(slug, diseaseSlug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <LibraryUnavailableState
        heading="Capítulo clínico"
        backHref={`/biblioteca/${encodeURIComponent(slug)}`}
        backLabel="Voltar para a especialidade"
      />
    );
  }

  if (result.status === "requires_auth") {
    return (
      <ChapterAuthRequiredState
        specialtySlug={result.specialty.slug}
        specialtyName={result.specialty.name}
        returnPath={`/biblioteca/${result.specialty.slug}/${diseaseSlug}`}
      />
    );
  }

  if (result.status === "invalid_snapshot") {
    return (
      <ChapterInvalidSnapshotState
        specialtySlug={result.specialty.slug}
        specialtyName={result.specialty.name}
      />
    );
  }

  const { chapter } = result;
  const linkedMedications = await loadLinkedMedicationsForPublishedChapter(
    chapter.diseaseId,
  );
  const reviewedDateLabel = formatDatePtBr(chapter.lastReviewedAt);
  const publishedDateLabel = formatDatePtBr(chapter.publishedAt);

  const claims = chapter.claims ?? [];
  const brazilianApplicability = chapter.brazilianApplicability ?? [];
  const algorithms = chapter.algorithms ?? [];
  const sectionIdsSet = new Set(chapter.sections.map((s) => s.id));
  const chapterLevelClaimsCount = claims.filter(
    (c) => !c.sectionId || !sectionIdsSet.has(c.sectionId),
  ).length;
  const chapterLevelAppCount = brazilianApplicability.filter(
    (a) => !a.claimId,
  ).length;

  const tocEntries: TocEntry[] = [
    ...chapter.sections.map((section) => ({
      id: section.anchorId,
      label: section.title,
    })),
    ...(chapter.therapeuticLines.length > 0
      ? [{ id: "linhas-terapeuticas", label: "Linhas terapêuticas" }]
      : []),
    ...(linkedMedications.length > 0
      ? [{ id: "farmacologia-relacionada", label: "Medicamentos relacionados" }]
      : []),
    ...(chapterLevelAppCount > 0
      ? [{ id: "aplicabilidade-brasileira", label: "Aplicabilidade brasileira" }]
      : []),
    ...(chapterLevelClaimsCount > 0
      ? [{ id: "rastreabilidade-afirmacoes", label: "Evidências e localização" }]
      : []),
    ...(algorithms.length > 0
      ? [{ id: "algoritmos-fluxogramas", label: "Algoritmos" }]
      : []),
    { id: "referencias", label: "Referências" },
    { id: "historico-versao", label: "Versão e histórico" },
  ];

  return (
    <div className="space-y-8 pb-10">
      {/* Aviso explicito para placeholders em ambiente de desenvolvimento */}
      {chapter.isDemoPlaceholder && (
        <div
          role="status"
          className="flex items-start gap-2.5 border-l-2 border-amber-600 bg-amber-50/70 px-4 py-3 text-xs font-medium text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          />
          <p>
            [CONTEÚDO DEMONSTRATIVO DE DESENVOLVIMENTO — NÃO UTILIZAR PARA
            CONDUTA CLÍNICA]
          </p>
        </div>
      )}

      {/* Cabecalho editorial do capitulo */}
      <header className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6">
        <nav
          aria-label="Navegação estrutural"
          className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-secondary)]"
        >
          <Link
            href="/biblioteca"
            className="transition-colors hover:text-[var(--color-brand-accent)]"
          >
            Biblioteca Clínica
          </Link>
          <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
          <Link
            href={`/biblioteca/${chapter.specialty.slug}`}
            className="transition-colors hover:text-[var(--color-brand-accent)]"
          >
            {chapter.specialty.name}
          </Link>
          {chapter.parentChapter && (
            <>
              <ChevronRight
                className="h-3.5 w-3.5 opacity-50"
                aria-hidden="true"
              />
              <Link
                href={`/biblioteca/${chapter.specialty.slug}/${chapter.parentChapter.slug}`}
                className="transition-colors hover:text-[var(--color-brand-accent)]"
              >
                {chapter.parentChapter.name}
              </Link>
            </>
          )}
          <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
          <span
            aria-current="page"
            className="font-medium text-[var(--color-text-primary)]"
          >
            {chapter.name}
          </span>
        </nav>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
              {chapter.name}
            </h1>
            <span className="tabular-clinical font-mono text-xs font-semibold text-[var(--color-brand-accent-foreground)]">
              Versão publicada v{chapter.versionNumber}
            </span>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {chapter.summary}
          </p>
        </div>

        {/* Metadados clinicos estruturados */}
        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs text-[var(--color-text-muted)]">
          <div className="flex items-baseline gap-1.5">
            <dt className="font-medium text-[var(--color-text-secondary)]">
              Especialidade:
            </dt>
            <dd>{chapter.specialty.name}</dd>
          </div>

          {chapter.icd10Codes.length > 0 && (
            <div className="flex items-baseline gap-1.5">
              <dt className="font-medium text-[var(--color-text-secondary)]">
                CID-10:
              </dt>
              <dd className="tabular-clinical font-mono text-[var(--color-text-primary)]">
                {chapter.icd10Codes.join(" · ")}
              </dd>
            </div>
          )}

          {reviewedDateLabel && (
            <div className="flex items-baseline gap-1.5">
              <dt className="font-medium text-[var(--color-text-secondary)]">
                Última revisão:
              </dt>
              <dd className="tabular-clinical">{reviewedDateLabel}</dd>
            </div>
          )}

          {publishedDateLabel && (
            <div className="flex items-baseline gap-1.5">
              <dt className="font-medium text-[var(--color-text-secondary)]">
                Publicação:
              </dt>
              <dd className="tabular-clinical">{publishedDateLabel}</dd>
            </div>
          )}
        </dl>

        {chapter.synonyms.length > 0 && (
          <p className="text-xs text-[var(--color-text-muted)]">
            <span className="font-medium text-[var(--color-text-secondary)]">
              Sinônimos e termos relacionados:
            </span>{" "}
            {chapter.synonyms.join(", ")}
          </p>
        )}

        {/* Aviso informativo de apoio a decisao clinica */}
        <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <p>
            Conteúdo de caráter informativo e educacional baseado em fontes
            referenciadas. Não substitui o julgamento clínico individualizado, a
            avaliação presencial do paciente nem os protocolos institucionais
            locais.
          </p>
        </div>
      </header>

      {/* Corpo editorial + indice lateral responsivo */}
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_220px] xl:items-start">
        <div className="min-w-0 space-y-8">
          {/* Indice recolhivel para telas menores que xl */}
          <ChapterTableOfContents entries={tocEntries} variant="mobile" />

          {chapter.sections.length === 0 ? (
            <section className="border-t border-[var(--color-border-subtle)] pt-6 text-sm text-[var(--color-text-secondary)]">
              Nenhuma seção clínica estruturada foi incluída nesta versão
              publicada.
            </section>
          ) : (
            <div className="space-y-8">
              {chapter.sections.map((section, idx) => (
                <section
                  key={section.id}
                  id={section.anchorId}
                  aria-labelledby={`${section.anchorId}-heading`}
                  className={`scroll-mt-20 space-y-3.5 ${
                    idx > 0
                      ? "border-t border-[var(--color-border-subtle)] pt-7"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
                        {String(idx + 1).padStart(2, "0")} ·{" "}
                        {DISEASE_SECTION_LABELS[section.sectionType]}
                      </p>
                      <h2
                        id={`${section.anchorId}-heading`}
                        className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]"
                      >
                        {section.title}
                      </h2>
                    </div>

                    <CopyBlockButton
                      textToCopy={buildCleanCopyTextForSection(section)}
                      label="Copiar seção"
                      ariaLabel={`Copiar conteúdo da seção ${section.title}`}
                    />
                  </div>

                  <div className="max-w-[70ch]">
                    <ChapterMarkdownContent markdown={section.contentMd} />
                  </div>

                  {/* Recomendacoes clinicas rastreaveis vinculadas diretamente a esta secao */}
                  {claims.filter((c) => c.sectionId === section.id).length >
                    0 && (
                    <div className="space-y-3 pt-2">
                      {claims
                        .filter((c) => c.sectionId === section.id)
                        .map((claim, claimIdx) => (
                          <ChapterClaimCard
                            key={claim.id}
                            claim={claim}
                            indexNumber={claimIdx + 1}
                          />
                        ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}

          {/* Linhas terapeuticas estruturadas */}
          <ChapterTherapeuticLines lines={chapter.therapeuticLines} />

          {/* Integracao explicita com Farmacologia Brasileira (principios ativos vinculados) */}
          {linkedMedications.length > 0 && (
            <section
              id="farmacologia-relacionada"
              aria-labelledby="farmacologia-relacionada-heading"
              className="scroll-mt-20 space-y-3 border-t border-[var(--color-border-subtle)] pt-7"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
                    Integração Farmacológica · RENAME / ANVISA
                  </p>
                  <h2
                    id="farmacologia-relacionada-heading"
                    className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]"
                  >
                    Medicamentos relacionados a este capítulo (
                    {linkedMedications.length})
                  </h2>
                </div>
                <Link
                  href="/medicamentos"
                  className="text-xs font-medium text-[var(--color-brand-accent)] hover:underline"
                >
                  Ver catálogo completo
                </Link>
              </div>

              <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
                {linkedMedications.map((med) => (
                  <div
                    key={med.activeIngredientId}
                    className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <Link
                          href={`/medicamentos/${med.slug}`}
                          className="text-sm font-semibold text-[var(--color-brand-primary)] hover:text-[var(--color-brand-accent)]"
                        >
                          {med.displayName}
                        </Link>
                        {med.sampleConcentrations.length > 0 && (
                          <span className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
                            {med.sampleConcentrations.join(" · ")}
                          </span>
                        )}
                      </div>
                      <p className="text-[var(--color-text-secondary)]">
                        {med.roleSummary}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {med.renameComponents.length > 0
                          ? `SUS/RENAME 2024: ${med.renameComponents.map((c) => SUS_COMPONENT_LABELS[c] ?? c).join(" / ")}`
                          : "RENAME 2024: não identificado"}
                        {med.sourceLocationNote
                          ? ` · Fonte: ${med.sourceLocationNote}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        href={`/medicamentos/${med.slug}`}
                        className="rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-brand-primary)] hover:border-[var(--color-brand-accent)]"
                      >
                        Ficha
                      </Link>
                      <Link
                        href={`/prescricoes?medicamento=${encodeURIComponent(med.slug)}`}
                        className="rounded border border-[var(--color-brand-accent)]/40 bg-[var(--color-brand-accent-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-brand-primary)] hover:border-[var(--color-brand-accent)]"
                      >
                        Prescrever
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Fontes, evidencias, aplicabilidade brasileira, algoritmos e referencias */}
          <ChapterEvidenceSection
            references={chapter.references}
            claims={claims}
            brazilianApplicability={brazilianApplicability}
            algorithms={algorithms}
            referencesLoadFailed={chapter.referencesLoadFailed}
            inlineSectionClaimsRendered
          />

          {/* Historico de versoes publicadas */}
          <ChapterVersionHistory
            currentVersion={chapter.versionNumber}
            publishedAt={chapter.publishedAt}
            lastReviewedAt={chapter.lastReviewedAt}
            history={chapter.versionHistory}
          />
        </div>

        {/* Indice lateral sticky em desktop */}
        <ChapterTableOfContents entries={tocEntries} variant="desktop" />
      </div>
    </div>
  );
}
