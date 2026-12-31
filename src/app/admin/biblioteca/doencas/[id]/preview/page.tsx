import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, Eye, ShieldCheck } from "lucide-react";
import {
  buildDiseaseDraftPreview,
  EDITORIAL_ROLES,
  requireAdminPageActor,
} from "@/services/admin";
import {
  buildCleanCopyTextForSection,
  DISEASE_SECTION_LABELS,
} from "@/services/library";
import { AdminAccessDenied } from "@/components/admin/AdminAccessDenied";
import { AdminStatusBadge } from "@/components/admin/AdminStatusBadge";
import { ChapterClaimCard } from "@/components/library/chapter/ChapterClaimCard";
import { ChapterEvidenceSection } from "@/components/library/chapter/ChapterEvidenceSection";
import { ChapterMarkdownContent } from "@/components/library/chapter/ChapterMarkdownContent";
import {
  ChapterTableOfContents,
  type TocEntry,
} from "@/components/library/chapter/ChapterTableOfContents";
import { ChapterTherapeuticLines } from "@/components/library/chapter/ChapterTherapeuticLines";
import { ChapterVersionHistory } from "@/components/library/chapter/ChapterVersionHistory";
import { CopyBlockButton } from "@/components/library/chapter/CopyBlockButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pré-visualização Editorial · CLINBASE",
  robots: { index: false, follow: false },
};

export default async function DiseaseDraftPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const access = await requireAdminPageActor(
    `/admin/biblioteca/doencas/${id}/preview`,
    EDITORIAL_ROLES,
  );
  if (!access.ok) {
    return <AdminAccessDenied />;
  }

  const preview = await buildDiseaseDraftPreview(access.actor, id);
  if (!preview) {
    notFound();
  }

  const { chapter, editorialStatus, reviewDecision } = preview;

  const claims = chapter.claims ?? [];
  const brazilianApplicability = chapter.brazilianApplicability ?? [];
  const algorithms = chapter.algorithms ?? [];

  const tocEntries: TocEntry[] = [
    ...chapter.sections.map((section) => ({
      id: section.anchorId,
      label: section.title,
    })),
    ...(chapter.therapeuticLines.length > 0
      ? [{ id: "linhas-terapeuticas", label: "Linhas terapêuticas" }]
      : []),
    ...(brazilianApplicability.length > 0
      ? [{ id: "aplicabilidade-brasileira", label: "Aplicabilidade brasileira" }]
      : []),
    ...(claims.length > 0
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
      {/* Faixa inequivoca de pre-visualizacao privada */}
      <div
        role="status"
        className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-[var(--color-brand-primary)] bg-[var(--color-surface-card)] px-4 py-3 text-xs"
      >
        <div className="flex items-center gap-2.5">
          <Eye
            className="h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold text-[var(--color-text-primary)]">
              Pré-visualização editorial privada (conteúdo de trabalho não
              publicado)
            </p>
            <p className="text-[11px] text-[var(--color-text-secondary)]">
              Esta visualização não é indexada, não altera a rota pública{" "}
              <code className="font-mono">
                /biblioteca/{chapter.specialty.slug}/{chapter.slug}
              </code>{" "}
              e não cria snapshot publicado.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <AdminStatusBadge
            editorialStatus={editorialStatus}
            reviewDecision={reviewDecision}
          />
          <Link
            href={`/admin/biblioteca/doencas/${id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border-strong)] px-3 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-surface-subtle)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Voltar ao editor
          </Link>
        </div>
      </div>

      {/* Renderizacao fiel ao leitor publico do Bloco B */}
      <header className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6">
        <nav
          aria-label="Navegação estrutural da pré-visualização"
          className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-text-secondary)]"
        >
          <span>Biblioteca Clínica</span>
          <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
          <span>{chapter.specialty.name}</span>
          {chapter.parentChapter && (
            <>
              <ChevronRight
                className="h-3.5 w-3.5 opacity-50"
                aria-hidden="true"
              />
              <span>{chapter.parentChapter.name}</span>
            </>
          )}
          <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden="true" />
          <span className="font-medium text-[var(--color-text-primary)]">
            {chapter.name}
          </span>
        </nav>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
              {chapter.name}
            </h1>
            <span className="tabular-clinical font-mono text-xs font-semibold text-[var(--color-text-muted)]">
              {chapter.versionNumber > 0
                ? `Baseado em v${chapter.versionNumber} (prévia)`
                : "Prévia v0 (não publicada)"}
            </span>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {chapter.summary}
          </p>
        </div>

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
        </dl>

        {chapter.synonyms.length > 0 && (
          <p className="text-xs text-[var(--color-text-muted)]">
            <span className="font-medium text-[var(--color-text-secondary)]">
              Sinônimos e termos relacionados:
            </span>{" "}
            {chapter.synonyms.join(", ")}
          </p>
        )}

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

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_220px] xl:items-start">
        <div className="min-w-0 space-y-8">
          <ChapterTableOfContents entries={tocEntries} variant="mobile" />

          {chapter.sections.length === 0 ? (
            <section className="border-t border-[var(--color-border-subtle)] pt-6 text-sm text-[var(--color-text-secondary)]">
              Nenhuma seção clínica adicionada a este rascunho ainda.
            </section>
          ) : (
            <div className="space-y-8">
              {chapter.sections.map((section, idx) => (
                <section
                  key={section.id}
                  id={section.anchorId}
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
                      <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]">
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

          <ChapterTherapeuticLines lines={chapter.therapeuticLines} />
          <ChapterEvidenceSection
            references={chapter.references}
            claims={claims}
            brazilianApplicability={brazilianApplicability}
            algorithms={algorithms}
            referencesLoadFailed={false}
            inlineSectionClaimsRendered
          />
          <ChapterVersionHistory
            currentVersion={chapter.versionNumber}
            publishedAt={chapter.publishedAt}
            lastReviewedAt={chapter.lastReviewedAt}
            history={chapter.versionHistory}
          />
        </div>

        <ChapterTableOfContents entries={tocEntries} variant="desktop" />
      </div>
    </div>
  );
}
