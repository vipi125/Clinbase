import React, { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ExternalLink,
  FileText,
  Info,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { LibraryUnavailableState } from "@/components/library/LibraryUnavailableState";
import { MonographSections } from "@/components/pharmacology/MonographSections";
import { SUS_COMPONENT_LABELS } from "@/services/evidence/constants";
import {
  classifyStripeDispensingGuidance,
  CLINICAL_REVIEW_STATUS_LABELS,
  formatCentsBrl,
  loadPharmacologyDetailForCurrentActor,
  PHARMACOLOGY_IDENTITY_CLASSIFICATION_LABELS,
  PHARMACOLOGY_MATCH_CONFIDENCE_LABELS,
} from "@/services/pharmacology";

export const dynamic = "force-dynamic";

const getCachedDetail = cache(async (slug: string) =>
  loadPharmacologyDetailForCurrentActor(slug),
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const res = await getCachedDetail(slug);
  if (res.status !== "ok") {
    return { title: "Farmacologia · CLINBASE" };
  }
  return {
    title: `${res.detail.displayName} · Farmacologia Brasileira · CLINBASE`,
    description: `Ficha regulatória e farmacológica de ${res.detail.displayName} com registros ANVISA, restrições de dispensação, RENAME/SUS e tetos regulatórios CMED.`,
  };
}

export default async function MedicamentoDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const res = await getCachedDetail(slug);

  if (res.status === "not_found") {
    notFound();
  }

  if (res.status === "unavailable") {
    return (
      <LibraryUnavailableState
        heading="Ficha Farmacológica"
        backHref="/medicamentos"
        backLabel="Voltar para Farmacologia"
      />
    );
  }

  const { detail } = res;
  const distinctCommercialNames = Array.from(
    new Set(detail.products.map((p) => p.commercialName)),
  );
  const distinctConcentrations = Array.from(
    new Set(
      detail.products
        .map((p) => p.concentrationText)
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const distinctForms = Array.from(
    new Set(
      detail.products
        .map((p) => p.pharmaceuticalForm)
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const distinctRoutes = Array.from(
    new Set(
      detail.products
        .map((p) => p.routeHint)
        .filter((v): v is string => Boolean(v)),
    ),
  );
  const primaryDispensing = classifyStripeDispensingGuidance(
    detail.products[0]?.stripeClassification,
    detail.products.find((p) => p.dispensingRestriction)?.dispensingRestriction,
    detail.products.some((p) => p.hospitalRestricted),
  );

  return (
    <div className="space-y-9 pb-12">
      {/* Cabecalho editorial */}
      <header className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/medicamentos"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-brand-accent)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Catálogo Farmacológico Brasileiro
          </Link>

          <Link
            href={`/prescricoes?medicamento=${encodeURIComponent(detail.slug)}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-brand-accent)] bg-[var(--color-brand-accent-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-brand-primary)] transition-colors hover:opacity-90"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Estruturar prescrição
          </Link>
        </div>

        <div className="space-y-1.5">
          <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
            {PHARMACOLOGY_IDENTITY_CLASSIFICATION_LABELS[
              detail.identityClassification
            ] ?? "Princípio ativo (ANVISA/CMED)"}
            {detail.dcbCode ? ` · DCB ${detail.dcbCode}` : ""}
          </p>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-[-0.02em] text-[var(--color-brand-primary)] sm:text-3xl">
            {detail.displayName}
          </h1>
          {detail.therapeuticClasses.length > 0 && (
            <p className="text-sm text-[var(--color-text-secondary)]">
              {detail.therapeuticClasses.join(" · ")}
            </p>
          )}
        </div>

        {/* Resumo rapido estruturado */}
        <dl className="grid gap-x-6 gap-y-3 border-t border-[var(--color-border-subtle)] pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Concentrações encontradas
            </dt>
            <dd className="tabular-clinical mt-0.5 text-[var(--color-text-primary)]">
              {distinctConcentrations.length > 0
                ? distinctConcentrations.join(" · ")
                : "Consulte a tabela de apresentações"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Formas farmacêuticas
            </dt>
            <dd className="mt-0.5 text-[var(--color-text-primary)]">
              {distinctForms.length > 0
                ? distinctForms.join(", ")
                : "Ver descrição oficial CMED"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Vias identificadas
            </dt>
            <dd className="mt-0.5 text-[var(--color-text-primary)]">
              {distinctRoutes.length > 0
                ? distinctRoutes.join(", ")
                : "Não inferida automaticamente"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-[var(--color-text-muted)]">
              Nomes comerciais confirmados
            </dt>
            <dd className="mt-0.5 text-[var(--color-text-primary)]">
              {distinctCommercialNames.slice(0, 6).join(", ")}
              {distinctCommercialNames.length > 6
                ? ` (+${distinctCommercialNames.length - 6})`
                : ""}
            </dd>
          </div>
        </dl>

        {/* Aviso de alta vigilancia quando aplicavel */}
        {detail.isHighRiskMedication && (
          <div
            role="status"
            className="flex items-start gap-2.5 border-l-2 border-amber-600 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100"
          >
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Medicamento de atenção clínica reforçada:{" "}
                {detail.highRiskCategory}
              </p>
              <p className="mt-0.5">
                Verifique rigorosamente dose individualizada, função renal/hepática,
                interações, contraindicações e normas de dispensação na bula oficial
                e protocolos vigentes antes de prescrever.
              </p>
            </div>
          </div>
        )}

        {/* Selo honesto de estado de revisao */}
        <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-brand-accent)] bg-[var(--color-surface-card)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brand-accent)]"
            aria-hidden="true"
          />
          <p>
            <strong>Status de revisão:</strong>{" "}
            {CLINICAL_REVIEW_STATUS_LABELS[detail.clinicalReviewStatus] ??
              detail.clinicalReviewStatus}
            . Identidade:{" "}
            <span className="font-medium text-[var(--color-text-primary)]">
              {PHARMACOLOGY_IDENTITY_CLASSIFICATION_LABELS[
                detail.identityClassification
              ] ?? detail.identityClassification}
            </span>
            {detail.identitySourceVersion
              ? ` (${detail.identitySourceVersion})`
              : ""}
            . Reconciliação:{" "}
            <span className="font-medium text-[var(--color-text-primary)]">
              {PHARMACOLOGY_MATCH_CONFIDENCE_LABELS[detail.matchConfidence] ??
                detail.matchConfidence}
            </span>
            .
          </p>
        </div>
      </header>

      {/* 1. Restricoes de dispensacao e enquadramento regulatorio */}
      <section aria-labelledby="dispensing-heading" className="space-y-3">
        <h2
          id="dispensing-heading"
          className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
        >
          Restrições de prescrição e dispensação (ANVISA)
        </h2>
        <div
          className={`border-l-2 px-4 py-3 text-xs leading-relaxed ${
            primaryDispensing.severity === "high"
              ? "border-red-600 bg-red-50/70 text-red-950 dark:border-red-400 dark:bg-red-950/30 dark:text-red-100"
              : primaryDispensing.severity === "moderate"
                ? "border-amber-600 bg-amber-50/70 text-amber-950 dark:border-amber-400 dark:bg-amber-950/30 dark:text-amber-100"
                : "border-[var(--color-border-strong)] bg-[var(--color-surface-card)] text-[var(--color-text-secondary)]"
          }`}
        >
          <p className="font-semibold text-[var(--color-text-primary)]">
            {primaryDispensing.label}
          </p>
          <p className="mt-1">{primaryDispensing.guidance}</p>
        </div>
      </section>

      {/* 2. Apresentacoes confirmadas, registros ANVISA e tetos CMED (PF/PMC/PMVG) */}
      <section aria-labelledby="presentations-heading" className="space-y-3">
        <div className="space-y-1">
          <h2
            id="presentations-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
          >
            Apresentações registradas (ANVISA) e Tetos Regulatórios CMED (
            {detail.products.length})
          </h2>
          <p className="text-xs text-[var(--color-text-secondary)]">
            <strong>PF</strong> (Preço Fábrica), <strong>PMC</strong> (Preço
            Máximo ao Consumidor) e <strong>PMVG</strong> (Preço Máximo de Venda
            ao Governo) são <strong>tetos regulatórios oficiais da CMED</strong>{" "}
            — não representam preço comercial praticado em balcão.
            {(() => {
              const competences = Array.from(
                new Set(
                  detail.products
                    .map((p) => p.cmedCompetence?.trim())
                    .filter((v): v is string => Boolean(v)),
                ),
              );
              if (competences.length === 0) return null;
              return (
                <>
                  {" "}
                  Competência CMED registrada:{" "}
                  <strong className="tabular-clinical font-mono text-[var(--color-text-primary)]">
                    {competences.join(", ")}
                  </strong>
                  .
                </>
              );
            })()}
          </p>
        </div>

        <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
          <table className="w-full min-w-[900px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] text-[11px] font-semibold text-[var(--color-text-muted)] uppercase">
                <th className="px-3 py-2.5">Nome comercial / Titular</th>
                <th className="px-3 py-2.5">Apresentação oficial</th>
                <th className="px-3 py-2.5">Registro ANVISA</th>
                <th className="px-3 py-2.5">Tarja / Restrição</th>
                <th className="px-3 py-2.5 text-right">PF 18%</th>
                <th className="px-3 py-2.5 text-right">PMC 18%</th>
                <th className="px-3 py-2.5 text-right">PMVG 18%</th>
                <th className="px-3 py-2.5 text-right">Competência CMED</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {detail.products.map((prod) => (
                <tr
                  key={prod.id}
                  className="align-top hover:bg-[var(--color-surface-card)]/50"
                >
                  <td className="px-3 py-3">
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {prod.commercialName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {prod.holderName}
                    </p>
                    {prod.productType && (
                      <p className="mt-0.5 font-mono text-[10px] text-[var(--color-text-muted)]">
                        {prod.productType}
                        {prod.priceRegime ? ` · ${prod.priceRegime}` : ""}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-[var(--color-text-primary)]">
                      {prod.presentationRaw}
                    </p>
                    {(prod.concentrationText || prod.pharmaceuticalForm) && (
                      <p className="tabular-clinical mt-0.5 text-[11px] text-[var(--color-text-muted)]">
                        {[prod.concentrationText, prod.pharmaceuticalForm, prod.routeHint]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </td>
                  <td className="tabular-clinical px-3 py-3 font-mono text-[11px]">
                    <p className="text-[var(--color-text-primary)]">
                      {prod.anvisaRegistration13 ?? prod.anvisaRegistration9 ?? "—"}
                    </p>
                    <p className="mt-0.5 font-sans text-[10px] text-[var(--color-text-muted)]">
                      Situação: {prod.registrationStatus ?? "Não informada"}
                    </p>
                    {prod.ean1 && (
                      <p className="text-[10px] text-[var(--color-text-muted)]">
                        EAN: {prod.ean1}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <p className="text-[var(--color-text-primary)]">
                      {prod.stripeClassification ?? "—"}
                    </p>
                    {prod.dispensingRestriction && (
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                        {prod.dispensingRestriction}
                      </p>
                    )}
                    {prod.hospitalRestricted && (
                      <p className="mt-0.5 font-semibold text-red-700 dark:text-red-300">
                        Restrição hospitalar
                      </p>
                    )}
                    {prod.useRestriction && (
                      <p className="mt-0.5 text-[10px] text-[var(--color-text-muted)]">
                        Uso: {prod.useRestriction}
                      </p>
                    )}
                  </td>
                  <td className="tabular-clinical px-3 py-3 text-right font-mono text-[var(--color-text-primary)]">
                    {formatCentsBrl(prod.pf18Cents)}
                  </td>
                  <td className="tabular-clinical px-3 py-3 text-right font-mono font-medium text-[var(--color-brand-primary)]">
                    {formatCentsBrl(prod.pmc18Cents)}
                  </td>
                  <td className="tabular-clinical px-3 py-3 text-right font-mono text-[var(--color-text-secondary)]">
                    {formatCentsBrl(prod.pmvg18Cents)}
                  </td>
                  <td className="tabular-clinical px-3 py-3 text-right font-mono text-[11px] text-[var(--color-text-muted)]">
                    {prod.cmedCompetence ?? "Não informada"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Acesso no SUS e RENAME 2024 */}
      <section aria-labelledby="sus-rename-heading" className="space-y-3">
        <h2
          id="sus-rename-heading"
          className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
        >
          Acesso no SUS — RENAME 2024 (2ª edição)
        </h2>

        {detail.renameEntries.length === 0 ? (
          <div className="flex items-start gap-2.5 border-l-2 border-[var(--color-border-strong)] bg-[var(--color-surface-card)] px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Nenhuma apresentação deste princípio ativo foi reconciliada na
              extração oficial da RENAME 2024 (2ª edição). Isso não impede
              incorporação posterior via CONITEC ou padronização em listas
              estaduais/municipais (RESME/REMUME).
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto border-y border-[var(--color-border-subtle)]">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-card)] text-[11px] font-semibold text-[var(--color-text-muted)] uppercase">
                    <th className="px-3 py-2">Denominação RENAME (DCB)</th>
                    <th className="px-3 py-2">Concentração / Forma</th>
                    <th className="px-3 py-2">Componente SUS</th>
                    <th className="px-3 py-2">ATC</th>
                    <th className="px-3 py-2">Localização oficial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {detail.renameEntries.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3 py-2.5 font-medium text-[var(--color-text-primary)]">
                        {r.activeIngredient}
                      </td>
                      <td className="tabular-clinical px-3 py-2.5 text-[var(--color-text-secondary)]">
                        {r.concentration ?? "—"} · {r.pharmaceuticalForm}
                      </td>
                      <td className="px-3 py-2.5 text-[var(--color-brand-primary)]">
                        {SUS_COMPONENT_LABELS[r.financingComponent] ??
                          r.financingComponent}
                      </td>
                      <td className="tabular-clinical px-3 py-2.5 font-mono text-[11px] text-[var(--color-text-muted)]">
                        {r.classificationCode ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-[var(--color-text-muted)]">
                        {r.documentLocator ?? r.renameVersion}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <strong>O que esta informação garante e não garante:</strong> a
              presença na RENAME comprova inclusão no elenco nacional de
              referência do SUS para aquela concentração e forma específica.{" "}
              <strong>Não garante</strong> que todas as apresentações comerciais
              listadas acima estejam disponíveis no SUS nem garante estoque
              imediato na unidade municipal (consulte a REMUME/RESME local e
              eventual PCDT aplicável no caso do CEAF).
            </p>
          </div>
        )}
      </section>

      {/* 4. Monografia clinica, esquemas posologicos, interacoes e bula oficial */}
      {detail.monograph ? (
        <MonographSections
          monograph={detail.monograph}
          dosages={detail.dosages}
          interactions={detail.interactions}
          susAccess={detail.susAccess}
        />
      ) : (
        <section aria-labelledby="posology-heading" className="space-y-3">
          <h2
            id="posology-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
          >
            Informações posológicas, interações e bula oficial
          </h2>
          <div className="flex items-start gap-2.5 border-l-2 border-amber-600 bg-amber-50/50 px-4 py-3 text-xs leading-relaxed text-[var(--color-text-secondary)] dark:border-amber-400 dark:bg-amber-950/20">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              <p className="font-semibold text-[var(--color-text-primary)]">
                Esquemas posológicos, ajustes renal/hepático e interações ainda
                não revisados clinicamente pela CLINBASE
              </p>
              <p>
                Por política de segurança clínica, a CLINBASE{" "}
                <strong>não infere nem gera doses automaticamente</strong> a
                partir de concentração ou apresentação regulatória, nem expõe
                monografias em rascunho antes da validação clínica humana. Para
                posologia detalhada, contraindicações e interações, consulte a
                bula oficial aprovada pela ANVISA ou diretriz clínica vigente.
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                <strong>Sobre o Bulário Eletrônico:</strong>{" "}
                {detail.bularioAccessNote}{" "}
                <a
                  href="https://consultas.anvisa.gov.br/#/bulario/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 font-medium text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
                >
                  Portal oficial ANVISA Bulário
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 5. Capitulos clinicos relacionados (somente publicados e visiveis pelo RLS) */}
      {detail.relatedChapters.length > 0 && (
        <section aria-labelledby="chapters-heading" className="space-y-3">
          <h2
            id="chapters-heading"
            className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--color-brand-primary)]"
          >
            Capítulos clínicos publicados relacionados
          </h2>
          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {detail.relatedChapters.map((ch) => (
              <div
                key={ch.diseaseId}
                className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs"
              >
                <div className="space-y-1">
                  <Link
                    href={`/biblioteca/${ch.specialtySlug}/${ch.diseaseSlug}`}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-brand-primary)] hover:text-[var(--color-brand-accent)]"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    {ch.diseaseName}
                  </Link>
                  <p className="text-[var(--color-text-secondary)]">
                    <strong>Papel terapêutico:</strong> {ch.roleSummary}
                  </p>
                  {ch.indicationContext && (
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      Contexto: {ch.indicationContext}
                      {ch.sourceLocationNote ? ` · Fonte: ${ch.sourceLocationNote}` : ""}
                    </p>
                  )}
                </div>
                <Link
                  href={`/biblioteca/${ch.specialtySlug}/${ch.diseaseSlug}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-brand-accent)] hover:underline"
                >
                  Abrir capítulo
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 6. Proveniencia documental */}
      {detail.sourceProvenance && (
        <section
          aria-labelledby="provenance-heading"
          className="space-y-2 border-t border-[var(--color-border-subtle)] pt-5 text-xs text-[var(--color-text-muted)]"
        >
          <h2
            id="provenance-heading"
            className="font-mono text-[11px] font-semibold tracking-[0.12em] uppercase"
          >
            Proveniência e histórico de coleta oficial
          </h2>
          <p>
            <strong>Fonte:</strong> {detail.sourceProvenance.sourceName} ·{" "}
            <strong>Competência:</strong>{" "}
            {detail.sourceProvenance.competenceOrVersion ?? "Não informada"} ·{" "}
            <strong>Coleta:</strong>{" "}
            {new Date(detail.sourceProvenance.collectedAt).toLocaleDateString(
              "pt-BR",
            )}
          </p>
          {detail.sourceProvenance.fileSha256 && (
            <p className="font-mono text-[11px]">
              SHA-256 origem: {detail.sourceProvenance.fileSha256.slice(0, 24)}…
            </p>
          )}
        </section>
      )}
    </div>
  );
}
