import React from "react";
import { BookMarked, GitBranch, Globe2 } from "lucide-react";
import type {
  ChapterAlgorithmItem,
  ChapterBrazilianApplicabilityItem,
  ChapterClaimEvidenceItem,
  ChapterReferenceItem,
} from "@/services/library/snapshot";
import { AlgorithmViewer } from "@/components/evidence/AlgorithmViewer";
import { BrazilianApplicabilityBanner } from "@/components/evidence/BrazilianApplicabilityBanner";
import { EvidenceReferencePanel } from "@/components/evidence/EvidenceReferencePanel";
import { ChapterReferencesList } from "./ChapterReferencesList";

export interface ChapterEvidenceSectionProps {
  readonly references: readonly ChapterReferenceItem[];
  readonly claims: readonly ChapterClaimEvidenceItem[];
  readonly brazilianApplicability: readonly ChapterBrazilianApplicabilityItem[];
  readonly algorithms: readonly ChapterAlgorithmItem[];
  readonly referencesLoadFailed: boolean;
}

export function ChapterEvidenceSection({
  references,
  claims,
  brazilianApplicability,
  algorithms,
  referencesLoadFailed,
}: ChapterEvidenceSectionProps) {
  return (
    <div id="fontes-evidencias" className="scroll-mt-20 space-y-8">
      {/* 1. Aplicabilidade Brasileira e Integracao SUS */}
      {brazilianApplicability.length > 0 && (
        <section
          id="aplicabilidade-brasileira"
          aria-labelledby="aplicabilidade-brasileira-heading"
          className="scroll-mt-20 space-y-4 border-t border-[var(--color-border-subtle)] pt-7"
        >
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              Contexto regulatório e SUS
            </p>
            <h2
              id="aplicabilidade-brasileira-heading"
              className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]"
            >
              Aplicabilidade brasileira
            </h2>
          </div>

          <div className="space-y-4">
            {brazilianApplicability.map((item) => (
              <BrazilianApplicabilityBanner key={item.id} assessment={item} />
            ))}
          </div>
        </section>
      )}

      {/* 2. Rastreabilidade de Afirmacoes Clinicas na Fonte */}
      {claims.length > 0 && (
        <section
          id="rastreabilidade-afirmacoes"
          aria-labelledby="rastreabilidade-afirmacoes-heading"
          className="scroll-mt-20 space-y-4 border-t border-[var(--color-border-subtle)] pt-7"
        >
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
              Fundamentação por passagem
            </p>
            <h2
              id="rastreabilidade-afirmacoes-heading"
              className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]"
            >
              Afirmações clínicas e localização exata nas fontes
            </h2>
          </div>

          <div className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
            {claims.map((claim, idx) => (
              <article key={claim.id} className="space-y-3 py-4 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="tabular-clinical font-mono text-[11px] text-[var(--color-text-muted)]">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {claim.statementText}
                    </p>
                  </div>

                  {claim.recommendationSummary && (
                    <p className="pl-6 text-[var(--color-text-secondary)]">
                      {claim.recommendationSummary}
                    </p>
                  )}

                  {(claim.originalScaleLabel ||
                    claim.evidenceQualityLabel ||
                    claim.strengthLabel) && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-6 text-[11px] text-[var(--color-text-muted)]">
                      {claim.originalScaleLabel && (
                        <span>
                          Escala original:{" "}
                          <strong className="font-medium text-[var(--color-text-secondary)]">
                            {claim.originalScaleLabel}
                          </strong>
                        </span>
                      )}
                      {claim.evidenceQualityLabel && (
                        <span>
                          Qualidade da evidência:{" "}
                          <strong className="font-medium text-[var(--color-text-secondary)]">
                            {claim.evidenceQualityLabel}
                          </strong>
                        </span>
                      )}
                      {claim.strengthLabel && (
                        <span>
                          Força da recomendação:{" "}
                          <strong className="font-medium text-[var(--color-text-secondary)]">
                            {claim.strengthLabel}
                          </strong>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {claim.links.length > 0 && (
                  <div className="space-y-3 pl-6">
                    {claim.links.map((link) => (
                      <div
                        key={link.linkId}
                        className="border-l-2 border-[var(--color-border-subtle)] pl-3"
                      >
                        <EvidenceReferencePanel
                          reference={{
                            id: link.sourceId,
                            title: link.sourceTitle,
                            institution: link.sourceInstitution,
                            author: null,
                            publicationYear: null,
                            sourceType: null,
                            versionLabel: null,
                            doi: link.doi,
                            pmid: link.pmid,
                            url: link.sourceUrl,
                            verificationStatus: link.verificationStatus,
                            lastVerifiedAt: link.lastVerifiedAt,
                            locationSummary: link.locationSummary,
                            locationPrecision: link.precision,
                            deepLinkUrl: link.deepLinkUrl,
                            locatorInstructions: link.locatorInstructions,
                            abntCitation: link.abntCitation,
                            vancouverCitation: link.vancouverCitation,
                          }}
                        />
                        {link.excerptNote && (
                          <p className="mt-1 text-[11px] text-[var(--color-text-muted)] italic">
                            Nota editorial sobre o trecho: {link.excerptNote}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 3. Algoritmos e Fluxogramas */}
      {algorithms.length > 0 && (
        <section
          id="algoritmos-fluxogramas"
          aria-labelledby="algoritmos-fluxogramas-heading"
          className="scroll-mt-20 space-y-4 border-t border-[var(--color-border-subtle)] pt-7"
        >
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              Suporte visual revisado
            </p>
            <h2
              id="algoritmos-fluxogramas-heading"
              className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--color-brand-primary)]"
            >
              Algoritmos e fluxogramas
            </h2>
          </div>

          <AlgorithmViewer algorithms={algorithms} />
        </section>
      )}

      {/* 4. Referencias bibliograficas completas com ABNT e Vancouver */}
      <ChapterReferencesList
        references={references}
        loadFailed={referencesLoadFailed}
      />
    </div>
  );
}
