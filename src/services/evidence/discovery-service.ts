import type { SourceVerificationStatus } from "./constants";

export type DiscoveryProvider =
  | "crossref"
  | "pubmed"
  | "europepmc"
  | "clinicaltrials"
  | "openalex";

export interface DiscoveredPublication {
  readonly provider: DiscoveryProvider;
  readonly title: string;
  readonly authors: string | null;
  readonly journalOrInstitution: string | null;
  readonly publicationYear: number | null;
  readonly publishedDate: string | null;
  readonly volume: string | null;
  readonly issue: string | null;
  readonly pages: string | null;
  readonly doi: string | null;
  readonly pmid: string | null;
  readonly pmcid: string | null;
  readonly nctId: string | null;
  readonly issn: string | null;
  readonly url: string | null;
  readonly isRetractedFlag?: boolean;
  /**
   * Diferenciacao obrigatoria: descoberta bibliografica NAO equivale a verificacao
   * documental completa nem a revisao clinica.
   */
  readonly stage: "bibliographic_discovery";
}

export interface UrlVerificationResult {
  readonly url: string;
  readonly status: SourceVerificationStatus;
  readonly httpStatusCode: number | null;
  readonly checkedAt: string;
  readonly notes: string;
}

const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\./,
  /^::1$/,
  /^\[::1\]$/,
  /\.local$/i,
  /\.internal$/i,
];

export function validateSafeExternalHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (PRIVATE_HOST_PATTERNS.some((rx) => rx.test(parsed.hostname))) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = 8000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "CLINBASE-Scientific-Discovery/1.0 (mailto:contato@clinbase.med.br)",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Verificacao documental real de URL oficial (com bloqueio SSRF).
 * Nunca promove revisao clinica; registra apenas acessibilidade documental e HTTP status real.
 */
export async function verifyExternalDocumentUrl(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<UrlVerificationResult> {
  const checkedAt = new Date().toISOString();
  const safeUrl = validateSafeExternalHttpUrl(rawUrl);

  if (!safeUrl) {
    return {
      url: rawUrl,
      status: "verification_failed",
      httpStatusCode: null,
      checkedAt,
      notes: "URL inválida ou bloqueada por política de segurança (apenas HTTP/HTTPS público).",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    let response = await fetchImpl(safeUrl, {
      method: "HEAD",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent": "CLINBASE-Scientific-Verifier/1.0",
      },
    });

    if (response.status === 405 || response.status === 400) {
      response = await fetchImpl(safeUrl, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "CLINBASE-Scientific-Verifier/1.0",
        },
      });
    }

    if (response.status >= 200 && response.status < 400) {
      return {
        url: safeUrl,
        status: "verified",
        httpStatusCode: response.status,
        checkedAt,
        notes: `Documento acessível na verificação documental (HTTP ${response.status}).`,
      };
    }

    if (response.status === 403 || response.status === 429) {
      return {
        url: safeUrl,
        status: "in_review",
        httpStatusCode: response.status,
        checkedAt,
        notes: `Portal respondeu HTTP ${response.status} (restrição automatizada); requer conferência manual no navegador.`,
      };
    }

    return {
      url: safeUrl,
      status: "verification_failed",
      httpStatusCode: response.status,
      checkedAt,
      notes: `Falha ao verificar URL oficial (HTTP ${response.status}).`,
    };
  } catch (err) {
    return {
      url: safeUrl,
      status: "verification_failed",
      httpStatusCode: null,
      checkedAt,
      notes: `Erro de rede/timeout na verificação: ${err instanceof Error ? err.message : "indisponível"}.`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupCrossrefByDoi(
  rawDoi: string,
): Promise<DiscoveredPublication | null> {
  const doi = rawDoi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  if (!doi || !/^10\.\d{4,9}\/\S+$/.test(doi)) {
    return null;
  }

  const payload = await fetchJsonWithTimeout<{
    message?: {
      title?: string[];
      author?: Array<{ family?: string; given?: string; name?: string }>;
      "container-title"?: string[];
      publisher?: string;
      volume?: string;
      issue?: string;
      page?: string;
      DOI?: string;
      ISSN?: string[];
      URL?: string;
      issued?: { "date-parts"?: number[][] };
      "update-to"?: Array<{ type?: string }>;
    };
  }>(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);

  const msg = payload.message;
  if (!msg?.title?.[0]) return null;

  const dateParts = msg.issued?.["date-parts"]?.[0] ?? [];
  const year = typeof dateParts[0] === "number" ? dateParts[0] : null;
  const publishedDate =
    dateParts.length >= 3
      ? `${dateParts[0]}-${String(dateParts[1]).padStart(2, "0")}-${String(dateParts[2]).padStart(2, "0")}`
      : null;

  const authors =
    msg.author
      ?.map((a) =>
        a.name
          ? a.name
          : [a.family, a.given].filter(Boolean).join(", "),
      )
      .filter(Boolean)
      .join("; ") || null;

  const isRetractedFlag = Boolean(
    msg["update-to"]?.some((u) => /retract/i.test(u.type ?? "")),
  );

  return {
    provider: "crossref",
    title: msg.title[0],
    authors,
    journalOrInstitution: msg["container-title"]?.[0] ?? msg.publisher ?? null,
    publicationYear: year,
    publishedDate,
    volume: msg.volume ?? null,
    issue: msg.issue ?? null,
    pages: msg.page ?? null,
    doi: msg.DOI ?? doi,
    pmid: null,
    pmcid: null,
    nctId: null,
    issn: msg.ISSN?.[0] ?? null,
    url: msg.URL ?? `https://doi.org/${doi}`,
    isRetractedFlag,
    stage: "bibliographic_discovery",
  };
}

export async function searchEuropePmc(
  query: string,
  limit = 8,
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q)}&format=json&pageSize=${Math.min(Math.max(limit, 1), 15)}`;

  const payload = await fetchJsonWithTimeout<{
    resultList?: {
      result?: Array<{
        title?: string;
        authorString?: string;
        journalTitle?: string;
        pubYear?: string;
        journalVolume?: string;
        issue?: string;
        pageInfo?: string;
        doi?: string;
        pmid?: string;
        pmcid?: string;
        journalIssn?: string;
      }>;
    };
  }>(url);

  return (payload.resultList?.result ?? [])
    .filter((item) => Boolean(item.title))
    .map((item): DiscoveredPublication => ({
      provider: "europepmc",
      title: item.title!,
      authors: item.authorString ?? null,
      journalOrInstitution: item.journalTitle ?? null,
      publicationYear: item.pubYear ? Number(item.pubYear) || null : null,
      publishedDate: null,
      volume: item.journalVolume ?? null,
      issue: item.issue ?? null,
      pages: item.pageInfo ?? null,
      doi: item.doi ?? null,
      pmid: item.pmid ?? null,
      pmcid: item.pmcid ?? null,
      nctId: null,
      issn: item.journalIssn?.split(";")[0]?.trim() ?? null,
      url: item.doi
        ? `https://doi.org/${item.doi}`
        : item.pmid
          ? `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/`
          : null,
      stage: "bibliographic_discovery",
    }));
}

export async function searchPubMed(
  query: string,
  limit = 8,
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];

  const searchRes = await fetchJsonWithTimeout<{
    esearchresult?: { idlist?: string[] };
  }>(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=${Math.min(Math.max(limit, 1), 15)}&term=${encodeURIComponent(q)}`,
  );

  const ids = searchRes.esearchresult?.idlist ?? [];
  if (ids.length === 0) return [];

  const summaryRes = await fetchJsonWithTimeout<{
    result?: Record<
      string,
      {
        uid?: string;
        title?: string;
        authors?: Array<{ name?: string }>;
        fulljournalname?: string;
        source?: string;
        pubdate?: string;
        volume?: string;
        issue?: string;
        pages?: string;
        issn?: string;
        articleids?: Array<{ idtype?: string; value?: string }>;
      }
    >;
  }>(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`,
  );

  const resultMap = summaryRes.result ?? {};
  const publications: DiscoveredPublication[] = [];

  for (const id of ids) {
    const rec = resultMap[id];
    if (!rec?.title) continue;
    const doi =
      rec.articleids?.find((a) => a.idtype === "doi")?.value ?? null;
    const pmcid =
      rec.articleids?.find((a) => a.idtype === "pmc")?.value ?? null;
    const yearMatch = rec.pubdate?.match(/\b(19|20)\d{2}\b/);

    publications.push({
      provider: "pubmed",
      title: rec.title.replace(/\.$/, ""),
      authors:
        rec.authors
          ?.map((a) => a.name)
          .filter(Boolean)
          .join("; ") || null,
      journalOrInstitution: rec.fulljournalname ?? rec.source ?? null,
      publicationYear: yearMatch ? Number(yearMatch[0]) : null,
      publishedDate: null,
      volume: rec.volume || null,
      issue: rec.issue || null,
      pages: rec.pages || null,
      doi,
      pmid: id,
      pmcid,
      nctId: null,
      issn: rec.issn || null,
      url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      stage: "bibliographic_discovery",
    });
  }

  return publications;
}

export async function searchClinicalTrials(
  query: string,
  limit = 6,
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://clinicaltrials.gov/api/v2/studies?query.term=${encodeURIComponent(q)}&pageSize=${Math.min(Math.max(limit, 1), 10)}`;

  const payload = await fetchJsonWithTimeout<{
    studies?: Array<{
      protocolSection?: {
        identificationModule?: {
          nctId?: string;
          briefTitle?: string;
          officialTitle?: string;
          organization?: { fullName?: string };
        };
        statusModule?: {
          startDateStruct?: { date?: string };
        };
      };
    }>;
  }>(url);

  return (payload.studies ?? [])
    .map((s) => s.protocolSection)
    .filter((p): p is NonNullable<typeof p> => Boolean(p?.identificationModule?.nctId))
    .map((p): DiscoveredPublication => {
      const nctId = p.identificationModule!.nctId!;
      const startDate = p.statusModule?.startDateStruct?.date ?? null;
      const yearMatch = startDate?.match(/^(19|20)\d{2}/);
      return {
        provider: "clinicaltrials",
        title:
          p.identificationModule!.officialTitle ||
          p.identificationModule!.briefTitle ||
          nctId,
        authors: null,
        journalOrInstitution:
          p.identificationModule!.organization?.fullName ?? "ClinicalTrials.gov",
        publicationYear: yearMatch ? Number(yearMatch[0]) : null,
        publishedDate: null,
        volume: null,
        issue: null,
        pages: null,
        doi: null,
        pmid: null,
        pmcid: null,
        nctId,
        issn: null,
        url: `https://clinicaltrials.gov/study/${nctId}`,
        stage: "bibliographic_discovery",
      };
    });
}

export async function searchOpenAlex(
  query: string,
  limit = 8,
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(q)}&per-page=${Math.min(Math.max(limit, 1), 15)}`;

  const payload = await fetchJsonWithTimeout<{
    results?: Array<{
      title?: string;
      publication_year?: number;
      publication_date?: string;
      doi?: string;
      is_retracted?: boolean;
      ids?: { pmid?: string; pmcid?: string };
      primary_location?: {
        landing_page_url?: string;
        source?: { display_name?: string; issn_l?: string };
      };
      authorships?: Array<{ author?: { display_name?: string } }>;
      biblio?: {
        volume?: string;
        issue?: string;
        first_page?: string;
        last_page?: string;
      };
    }>;
  }>(url);

  return (payload.results ?? [])
    .filter((w) => Boolean(w.title))
    .map((w): DiscoveredPublication => {
      const cleanDoi = w.doi
        ? w.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
        : null;
      const cleanPmid = w.ids?.pmid
        ? w.ids.pmid.replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//i, "").replace(/\/$/, "")
        : null;
      const pages =
        w.biblio?.first_page && w.biblio?.last_page
          ? `${w.biblio.first_page}-${w.biblio.last_page}`
          : w.biblio?.first_page ?? null;

      return {
        provider: "openalex",
        title: w.title!,
        authors:
          w.authorships
            ?.slice(0, 8)
            .map((a) => a.author?.display_name)
            .filter(Boolean)
            .join("; ") || null,
        journalOrInstitution:
          w.primary_location?.source?.display_name ?? null,
        publicationYear: w.publication_year ?? null,
        publishedDate: w.publication_date ?? null,
        volume: w.biblio?.volume ?? null,
        issue: w.biblio?.issue ?? null,
        pages,
        doi: cleanDoi,
        pmid: cleanPmid,
        pmcid: w.ids?.pmcid ?? null,
        nctId: null,
        issn: w.primary_location?.source?.issn_l ?? null,
        url: w.primary_location?.landing_page_url ?? w.doi ?? null,
        isRetractedFlag: Boolean(w.is_retracted),
        stage: "bibliographic_discovery",
      };
    });
}
