import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { LibraryDiseaseTreeNode } from "@/services/library";

export interface DiseaseTreeListProps {
  readonly specialtySlug: string;
  readonly nodes: readonly LibraryDiseaseTreeNode[];
}

function formatReviewDate(date: Date | null): string | null {
  if (!date) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return null;
  }
}

function DiseaseTreeBranch({
  specialtySlug,
  nodes,
  isRoot,
}: {
  readonly specialtySlug: string;
  readonly nodes: readonly LibraryDiseaseTreeNode[];
  readonly isRoot: boolean;
}) {
  return (
    <ol
      className={
        isRoot
          ? "divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]"
          : "mt-3 ml-3 space-y-2 border-l border-[var(--color-border-subtle)] pl-4 sm:ml-4 sm:pl-5"
      }
    >
      {nodes.map((node, index) => {
        const reviewedLabel = formatReviewDate(node.lastReviewedAt);
        const chapterHref = `/biblioteca/${specialtySlug}/${node.slug}`;

        return (
          <li
            key={node.id}
            className={isRoot ? "py-4" : "py-2"}
          >
            <div className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <div className="flex min-w-0 items-baseline gap-2.5">
                  {isRoot && (
                    <span className="tabular-clinical font-mono text-xs text-[var(--color-text-muted)]">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  )}
                  <Link
                    href={chapterHref}
                    className={`group inline-flex items-baseline gap-1.5 font-semibold text-[var(--color-brand-primary)] transition-colors hover:text-[var(--color-brand-accent)] ${
                      isRoot ? "text-base" : "text-sm"
                    }`}
                  >
                    <span>{node.name}</span>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 translate-y-0.5 text-[var(--color-text-muted)] transition-colors group-hover:text-[var(--color-brand-accent)]"
                      aria-hidden="true"
                    />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--color-text-muted)]">
                  {node.icd10Codes.length > 0 && (
                    <span className="tabular-clinical font-mono text-[var(--color-text-secondary)]">
                      CID-10: {node.icd10Codes.join(", ")}
                    </span>
                  )}
                  <span>
                    {node.visibility === "public_selected"
                      ? "Acesso aberto"
                      : "Conta autenticada"}
                  </span>
                  {node.currentVersion > 0 && (
                    <span className="tabular-clinical font-mono">
                      v{node.currentVersion}
                    </span>
                  )}
                  {reviewedLabel && (
                    <span className="tabular-clinical">
                      Revisado em {reviewedLabel}
                    </span>
                  )}
                </div>
              </div>

              {node.summary && (
                <p
                  className={`max-w-3xl text-xs leading-relaxed text-[var(--color-text-secondary)] ${
                    isRoot ? "pl-6" : ""
                  }`}
                >
                  {node.summary}
                </p>
              )}

              {node.children.length > 0 && (
                <div className={isRoot ? "pl-3" : ""}>
                  <DiseaseTreeBranch
                    specialtySlug={specialtySlug}
                    nodes={node.children}
                    isRoot={false}
                  />
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function DiseaseTreeList({
  specialtySlug,
  nodes,
}: DiseaseTreeListProps) {
  if (nodes.length === 0) {
    return null;
  }

  return (
    <DiseaseTreeBranch
      specialtySlug={specialtySlug}
      nodes={nodes}
      isRoot={true}
    />
  );
}
