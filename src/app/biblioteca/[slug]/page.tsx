import React, { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Info } from "lucide-react";
import { MATURITY_LABELS } from "@/domain/navigation";
import { loadSpecialtyLibraryForCurrentActor } from "@/services/library";
import { DiseaseTreeList } from "@/components/library/DiseaseTreeList";
import { LibraryUnavailableState } from "@/components/library/LibraryUnavailableState";

export const dynamic = "force-dynamic";

const getCachedSpecialtyLibrary = cache(async (slug: string) => {
  return loadSpecialtyLibraryForCurrentActor(slug);
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await getCachedSpecialtyLibrary(slug);

  if (result.status !== "ok") {
    return {
      title: "Biblioteca Clínica · CLINBASE",
    };
  }

  return {
    title: `${result.specialty.name} · Biblioteca Clínica · CLINBASE`,
    description:
      result.specialty.description ??
      `Capítulos clínicos validados de ${result.specialty.name} na plataforma CLINBASE.`,
  };
}

function formatPublishedCount(count: number): string {
  if (count === 0) {
    return "Nenhum capítulo publicado";
  }
  if (count === 1) {
    return "1 capítulo publicado";
  }
  return `${count} capítulos publicados`;
}

export default async function SpecialtyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const result = await getCachedSpecialtyLibrary(slug);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "unavailable") {
    return (
      <LibraryUnavailableState
        heading="Biblioteca Clínica"
        backHref="/biblioteca"
        backLabel="Voltar para Biblioteca Clínica"
      />
    );
  }

  const { specialty, chapterTree, totalPublishedChapters, accessLevel } = result;
  const maturity = MATURITY_LABELS[specialty.maturity];
  const signInHref = `/entrar?next=${encodeURIComponent(`/biblioteca/${specialty.slug}`)}`;

  return (
    <div className="space-y-8 pb-4">
      <header className="space-y-3 border-b border-[var(--color-border-subtle)] pb-6">
        <Link
          href="/biblioteca"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Biblioteca Clínica
        </Link>

        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
            {specialty.name}
          </h1>
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                totalPublishedChapters > 0
                  ? "bg-[var(--color-brand-accent)]"
                  : "bg-[var(--color-border-strong)]"
              }`}
            />
            {maturity.label}
            {specialty.isPilot ? " · Frente inicial de validação" : ""}
          </span>
        </div>

        {specialty.description && (
          <p className="max-w-2xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {specialty.description}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-1 text-xs text-[var(--color-text-muted)]">
          <span className="tabular-clinical">
            {formatPublishedCount(totalPublishedChapters)}
          </span>

          {accessLevel === "anonymous" ? (
            <p className="text-xs text-[var(--color-text-secondary)]">
              Exibindo capítulos de acesso aberto.{" "}
              <Link
                href={signInHref}
                className="font-medium text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
              >
                Entrar gratuitamente
              </Link>{" "}
              para visualizar todos os conteúdos validados.
            </p>
          ) : (
            <p className="text-xs text-[var(--color-text-secondary)]">
              Sessão autenticada · Visualização completa dos capítulos publicados
            </p>
          )}
        </div>
      </header>

      {totalPublishedChapters === 0 ? (
        <section className="flex items-start gap-3 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-4">
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {accessLevel === "anonymous"
                ? "Nenhum capítulo de acesso aberto publicado nesta especialidade"
                : "Nenhum capítulo clínico publicado nesta especialidade ainda"}
            </h2>
            <p className="max-w-2xl text-xs leading-relaxed text-[var(--color-text-secondary)]">
              {maturity.description} Na política editorial do CLINBASE, nenhum
              conteúdo médico é exibido sem validação clínica — os capítulos são
              publicados somente após revisão humana qualificada e vinculação de
              fontes científicas e oficiais verificáveis.
            </p>
            {accessLevel === "anonymous" && (
              <p className="pt-1 text-xs text-[var(--color-text-secondary)]">
                Conteúdos exclusivos para usuários autenticados permanecem
                ocultos até o login.{" "}
                <Link
                  href={signInHref}
                  className="font-medium text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
                >
                  Entrar ou criar conta gratuita
                </Link>
              </p>
            )}
          </div>
        </section>
      ) : (
        <section aria-labelledby="capitulos-heading" className="space-y-4">
          <h2
            id="capitulos-heading"
            className="text-xs font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase"
          >
            Capítulos e condições publicados ({totalPublishedChapters})
          </h2>

          <DiseaseTreeList
            specialtySlug={specialty.slug}
            nodes={chapterTree}
          />
        </section>
      )}
    </div>
  );
}
