"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Search } from "lucide-react";
import type { DiscoveredPublication } from "@/services/evidence/discovery-service";

export function ScientificDiscoveryPanel() {
  const router = useRouter();
  const [provider, setProvider] = useState<
    "pubmed" | "europepmc" | "crossref" | "clinicaltrials" | "openalex"
  >("pubmed");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<readonly DiscoveredPublication[]>([]);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  async function handleDiscover(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setError(null);
    setSavedMsg(null);
    try {
      const res = await fetch(
        `/api/admin/sources/discover?provider=${encodeURIComponent(provider)}&q=${encodeURIComponent(query.trim())}`,
      );
      const data = (await res.json().catch(() => null)) as {
        results?: DiscoveredPublication[];
        message?: string;
      } | null;
      if (!res.ok) {
        setError(data?.message ?? "Falha na consulta bibliográfica externa.");
        setResults([]);
        return;
      }
      setResults(data?.results ?? []);
    } catch {
      setError("Erro de comunicação ao consultar base bibliográfica.");
    } finally {
      setLoading(false);
    }
  }

  async function handleImportDraftSource(pub: DiscoveredPublication) {
    setError(null);
    setSavedMsg(null);
    try {
      const createRes = await fetch("/api/admin/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: pub.title,
          institution: pub.journalOrInstitution || pub.provider.toUpperCase(),
          authors: pub.authors,
          doi: pub.doi,
          sourceType: "scientific_article",
          publicationYear: pub.publicationYear ?? new Date().getUTCFullYear(),
          url: pub.url,
          accessedAt: new Date().toISOString(),
        }),
      });
      const created = (await createRes.json().catch(() => null)) as {
        id?: string;
        message?: string;
      } | null;
      if (!createRes.ok || !created?.id) {
        setError(created?.message ?? "Não foi possível importar metadados.");
        return;
      }

      // Enriquecer com PMID/PMCID/NCT/volume/issue/pages/ISSN
      await fetch(`/api/admin/sources/${created.id}/metadata`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          journalOrPublisher: pub.journalOrInstitution,
          volume: pub.volume,
          issue: pub.issue,
          pages: pub.pages,
          pmid: pub.pmid,
          pmcid: pub.pmcid,
          nctId: pub.nctId,
          issn: pub.issn,
        }),
      });

      setSavedMsg(
        `Metadados de "${pub.title.slice(0, 60)}" importados como pendentes de verificação documental.`,
      );
      router.refresh();
    } catch {
      setError("Falha ao importar publicação para a biblioteca de fontes.");
    }
  }

  return (
    <section className="space-y-4 border-b border-[var(--color-border-subtle)] pb-6">
      <div className="space-y-1">
        <p className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[var(--color-text-muted)] uppercase">
          Descoberta bibliográfica em bases oficiais
        </p>
        <h2 className="text-sm font-semibold text-[var(--color-brand-primary)]">
          Consultar PubMed, Europe PMC, Crossref (DOI), ClinicalTrials.gov ou
          OpenAlex
        </h2>
        <p className="text-[11px] text-[var(--color-text-muted)]">
          Etapa estritamente de descoberta bibliográfica — nenhum registro
          importado é marcado automaticamente como verificado nem publicado sem
          conferência humana.
        </p>
      </div>

      <form onSubmit={handleDiscover} className="grid gap-2.5 sm:grid-cols-4">
        <select
          value={provider}
          onChange={(e) =>
            setProvider(
              e.target.value as
                | "pubmed"
                | "europepmc"
                | "crossref"
                | "clinicaltrials"
                | "openalex",
            )
          }
          aria-label="Base bibliográfica"
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-2.5 text-xs"
        >
          <option value="pubmed">PubMed / MEDLINE</option>
          <option value="europepmc">Europe PMC</option>
          <option value="crossref">Crossref (por DOI)</option>
          <option value="clinicaltrials">ClinicalTrials.gov (NCT)</option>
          <option value="openalex">OpenAlex</option>
        </select>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            provider === "crossref"
              ? "Digite o DOI exato (ex.: 10.1056/...)"
              : "Termo clínico, título, PMID ou NCT..."
          }
          className="h-9 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] px-3 text-xs sm:col-span-2"
        />

        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[var(--color-brand-primary)] px-3.5 text-xs font-medium text-[var(--color-brand-primary-foreground)] disabled:opacity-60"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
          {loading ? "Consultando..." : "Buscar na base"}
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      {savedMsg && (
        <p role="status" className="text-xs text-[var(--color-brand-accent-foreground)]">
          {savedMsg}
        </p>
      )}

      {results.length > 0 && (
        <ul className="divide-y divide-[var(--color-border-subtle)] border-y border-[var(--color-border-subtle)]">
          {results.map((pub, idx) => (
            <li
              key={`${pub.provider}-${pub.doi ?? pub.pmid ?? pub.nctId ?? idx}`}
              className="flex flex-wrap items-start justify-between gap-3 py-3 text-xs"
            >
              <div className="max-w-2xl space-y-1">
                <p className="font-semibold text-[var(--color-text-primary)]">
                  {pub.title}
                </p>
                <p className="text-[var(--color-text-secondary)]">
                  {[pub.authors, pub.journalOrInstitution, pub.publicationYear]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--color-text-muted)]">
                  {pub.doi && <span>DOI: {pub.doi}</span>}
                  {pub.pmid && <span>PMID: {pub.pmid}</span>}
                  {pub.pmcid && <span>PMCID: {pub.pmcid}</span>}
                  {pub.nctId && <span>NCT: {pub.nctId}</span>}
                  {pub.isRetractedFlag && (
                    <span className="font-sans font-semibold text-red-700 dark:text-red-300">
                      ALERTA: possível retratação na base
                    </span>
                  )}
                  {pub.url && (
                    <a
                      href={pub.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-sans font-medium text-[var(--color-brand-accent-foreground)] underline-offset-4 hover:underline"
                    >
                      Original <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleImportDraftSource(pub)}
                className="inline-flex h-8 shrink-0 items-center rounded border border-[var(--color-border-strong)] px-2.5 text-xs font-medium hover:bg-[var(--color-surface-subtle)]"
              >
                Importar metadados
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
