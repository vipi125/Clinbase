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
import { ChapterClaimCard } from "./ChapterClaimCard";
import { ChapterReferencesList } from "./ChapterReferencesList";

export interface ChapterEvidenceSectionProps {
  readonly references: readonly ChapterReferenceItem[];
  readonly claims: readonly ChapterClaimEvidenceItem[];
  readonly brazilianApplicability: readonly ChapterBrazilianApplicabilityItem[];
  readonly algorithms: readonly ChapterAlgorithmItem[];
  readonly referencesLoadFailed: boolean;
  /** Quando true, oculta claims com `sectionId` porque já foram exibidas inline na respectiva seção. */
  readonly inlineSectionClaimsRendered?: boolean;
}

export function ChapterEvidenceSection({
  references,
  claims,
  brazilianApplicability,
  algorithms,
  referencesLoadFailed,
  inlineSectionClaimsRendered = false,
}: ChapterEvidenceSectionProps) {
  const chapterLevelClaims = inlineSectionClaimsRendered
    ? claims.filter((c) => !c.sectionId)
    : claims;

  const chapterLevelApplicability = brazilianApplicability.filter(
    (a) => !a.claimId,
  );

  return (
    <div id="fontes-evidencias" className="scroll-mt-20 space-y-8">
      {/* 1. Aplicabilidade Brasileira Geral do Capitulo */}
      {chapterLevelApplicability.length > 0 && (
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
            {chapterLevelApplicability.map((item) => (
              <BrazilianApplicabilityBanner key={item.id} assessment={item} />
            ))}
          </div>
        </section>
      )}

      {/* 2. Afirmacoes Clinicas Gerais do Capitulo (sem secao especifica) */}
      {chapterLevelClaims.length > 0 && (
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

          <div className="space-y-4">
            {chapterLevelClaims.map((claim, idx) => (
              <ChapterClaimCard
                key={claim.id}
                claim={claim}
                indexNumber={idx + 1}
              />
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
