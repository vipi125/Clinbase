import type { SourceVerificationStatus } from "./constants";

export type DiscoveryProvider =
  | "crossref"
  | "pubmed"
  | "europepmc"
  | "clinicaltrials"
  | "openalex"
  | "conitec_portal"
  | "ms_rss"
  | "anvisa_dados_abertos"
  | "br_societies_openalex";

export interface DiscoveredPublication {
  readonly provider: DiscoveryProvider;
  readonly title: string;
  readonly authors: string | null;
  readonly journalOrInstitution: string | null;
  readonly publicationYear: number | null;
  readonly publishedDate: string | null;
  readonly updatedDate?: string | null;
  readonly versionLabel?: string | null;
  readonly volume: string | null;
  readonly issue: string | null;
  readonly pages: string | null;
  readonly doi: string | null;
  readonly pmid: string | null;
  readonly pmcid: string | null;
  readonly nctId: string | null;
  readonly issn: string | null;
  readonly url: string | null;
  readonly publicationTypes?: readonly string[];
  readonly isRetractedFlag?: boolean;
  readonly isCorrectionFlag?: boolean;
  readonly isExpressionOfConcernFlag?: boolean;
  readonly isPreprintFlag?: boolean;
  readonly hasFullTextAvailable?: boolean;
  /** Identificador de dataset/documento oficial nacional (ex.: ETag ANVISA, slug CONITEC). */
  readonly officialDocumentId?: string | null;
  /** Estagio nacional pre-classificado por conector brasileiro oficial (CONITEC/ANVISA/MS/Sociedade). */
  readonly nationalStageHint?: string | null;
  /** Indica se a descoberta afeta diretamente farmacologia / seguranca medicamentosa. */
  readonly pharmacologySignal?: boolean;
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

export interface DiscoveryFetchOptions {
  readonly timeoutMs?: number;
  readonly maxRetries?: number;
  readonly fetchImpl?: typeof fetch;
  /** Filtro opcional de ano minimo de publicacao para descoberta de atualizacoes recentes. */
  readonly minPublicationYear?: number;
}

export class ExternalDiscoveryError extends Error {
  readonly code: "HTTP_ERROR" | "RATE_LIMITED" | "TIMEOUT" | "MALFORMED_RESPONSE" | "NETWORK_ERROR";
  readonly statusCode: number | null;

  constructor(
    code: ExternalDiscoveryError["code"],
    message: string,
    statusCode: number | null = null,
  ) {
    super(message);
    this.name = "ExternalDiscoveryError";
    this.code = code;
    this.statusCode = statusCode;
  }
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

function sanitizeExternalText(raw: string | null | undefined, maxLen = 400): string | null {
  if (!raw || typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return null;
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen).trim() : cleaned;
}

function toIsoDate(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const full = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (full) return `${full[1]}-${full[2]}-${full[3]}`;
  return null;
}

function extractVersionLabelFromTitle(title: string): string | null {
  const match = title.match(
    /\b(v\d+(?:\.\d+)?|version\s+\d+(?:\.\d+)?|update\s+20\d{2}|20\d{2}\s+update|20\d{2}\s+report|20\d{2}\s+guideline(?:s)?)\b/i,
  );
  return match ? match[0] : null;
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithTimeout<T>(
  url: string,
  options: DiscoveryFetchOptions = {},
): Promise<T> {
  const safeUrl = validateSafeExternalHttpUrl(url);
  if (!safeUrl) {
    throw new ExternalDiscoveryError(
      "NETWORK_ERROR",
      "URL externa bloqueada por política SSRF.",
    );
  }

  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 8000, 500), 15000);
  const maxRetries = Math.min(Math.max(options.maxRetries ?? 1, 0), 2);
  const fetchImpl = options.fetchImpl ?? fetch;

  let lastError: ExternalDiscoveryError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(safeUrl, {
        signal: controller.signal,
        headers: {
          "User-Agent": "CLINBASE-Scientific-Discovery/1.0 (mailto:contato@clinbase.med.br)",
          Accept: "application/json",
        },
      });

      if (res.status === 429) {
        lastError = new ExternalDiscoveryError(
          "RATE_LIMITED",
          "Limite de taxa (HTTP 429) atingido no provedor externo.",
          429,
        );
        if (attempt < maxRetries) {
          const retryAfterRaw = res.headers?.get?.("retry-after");
          const retrySec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
          const waitMs = Number.isFinite(retrySec)
            ? Math.min(Math.max(retrySec * 1000, 200), 1500)
            : 400 * (attempt + 1);
          await sleepMs(waitMs);
          continue;
        }
        throw lastError;
      }

      if (res.status >= 500 && res.status < 600) {
        lastError = new ExternalDiscoveryError(
          "HTTP_ERROR",
          `Provedor externo indisponível (HTTP ${res.status}).`,
          res.status,
        );
        if (attempt < maxRetries) {
          await sleepMs(350 * (attempt + 1));
          continue;
        }
        throw lastError;
      }

      if (!res.ok) {
        throw new ExternalDiscoveryError(
          "HTTP_ERROR",
          `HTTP ${res.status}`,
          res.status,
        );
      }

      let parsed: unknown;
      try {
        parsed = await res.json();
      } catch {
        throw new ExternalDiscoveryError(
          "MALFORMED_RESPONSE",
          "Resposta JSON malformada recebida de API externa.",
          res.status,
        );
      }

      if (parsed === null || typeof parsed !== "object") {
        throw new ExternalDiscoveryError(
          "MALFORMED_RESPONSE",
          "Payload externo inválido (objeto JSON esperado).",
          res.status,
        );
      }

      return parsed as T;
    } catch (err) {
      if (err instanceof ExternalDiscoveryError) {
        throw err;
      }
      const isAbort =
        err instanceof Error &&
        (err.name === "AbortError" || /abort|timeout/i.test(err.message));
      lastError = new ExternalDiscoveryError(
        isAbort ? "TIMEOUT" : "NETWORK_ERROR",
        isAbort
          ? `Timeout (${timeoutMs} ms) ao consultar provedor externo.`
          : err instanceof Error
            ? err.message
            : "Erro de rede ao consultar provedor externo.",
      );
      if (attempt < maxRetries && !isAbort) {
        await sleepMs(300 * (attempt + 1));
        continue;
      }
      throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new ExternalDiscoveryError("NETWORK_ERROR", "Falha inesperada na consulta externa.");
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

interface CrossrefWorkMessage {
  title?: string[];
  author?: Array<{ family?: string; given?: string; name?: string }>;
  "container-title"?: string[];
  publisher?: string;
  type?: string;
  volume?: string;
  issue?: string;
  page?: string;
  DOI?: string;
  ISSN?: string[];
  URL?: string;
  issued?: { "date-parts"?: number[][] };
  deposited?: { "date-time"?: string; "date-parts"?: number[][] };
  "update-to"?: Array<{ type?: string; DOI?: string; label?: string }>;
  relation?: Record<string, Array<{ id?: string; "id-type"?: string }>>;
}

function mapCrossrefWork(
  msg: CrossrefWorkMessage,
  fallbackDoi?: string,
): DiscoveredPublication | null {
  const title = sanitizeExternalText(msg.title?.[0], 320);
  if (!title) return null;

  const dateParts = msg.issued?.["date-parts"]?.[0] ?? [];
  const year = typeof dateParts[0] === "number" ? dateParts[0] : null;
  const publishedDate =
    dateParts.length >= 3
      ? `${dateParts[0]}-${String(dateParts[1]).padStart(2, "0")}-${String(dateParts[2]).padStart(2, "0")}`
      : null;

  const updatedDate = toIsoDate(msg.deposited?.["date-time"] ?? null);

  const authors =
    msg.author
      ?.slice(0, 10)
      .map((a) =>
        a.name ? a.name : [a.family, a.given].filter(Boolean).join(", "),
      )
      .map((a) => sanitizeExternalText(a, 120))
      .filter(Boolean)
      .join("; ") || null;

  const updateTypes = (msg["update-to"] ?? []).map((u) => (u.type ?? "").toLowerCase());
  const isRetractedFlag =
    updateTypes.some((t) => /retract/.test(t)) ||
    /\bretract(?:ed|ion)\b/i.test(title);
  const isCorrectionFlag =
    updateTypes.some((t) => /correction|errat|corrigend/.test(t)) ||
    /\b(?:erratum|corrigendum|correction)\b/i.test(title);
  const isExpressionOfConcernFlag =
    updateTypes.some((t) => /concern/.test(t)) ||
    /\bexpression of concern\b/i.test(title);
  const isPreprintFlag =
    (msg.type ?? "").toLowerCase() === "posted-content" ||
    /medrxiv|biorxiv|preprint/i.test(msg.publisher ?? "");

  const cleanDoi = msg.DOI ?? fallbackDoi ?? null;
  const safeUrl = validateSafeExternalHttpUrl(
    msg.URL ?? (cleanDoi ? `https://doi.org/${cleanDoi}` : ""),
  );

  return {
    provider: "crossref",
    title,
    authors,
    journalOrInstitution:
      sanitizeExternalText(msg["container-title"]?.[0] ?? msg.publisher, 200) ??
      null,
    publicationYear: year,
    publishedDate,
    updatedDate,
    versionLabel: extractVersionLabelFromTitle(title),
    volume: sanitizeExternalText(msg.volume, 30),
    issue: sanitizeExternalText(msg.issue, 30),
    pages: sanitizeExternalText(msg.page, 50),
    doi: cleanDoi,
    pmid: null,
    pmcid: null,
    nctId: null,
    issn: sanitizeExternalText(msg.ISSN?.[0], 24),
    url: safeUrl,
    publicationTypes: msg.type ? [msg.type] : [],
    isRetractedFlag,
    isCorrectionFlag,
    isExpressionOfConcernFlag,
    isPreprintFlag,
    hasFullTextAvailable: false,
    stage: "bibliographic_discovery",
  };
}

export async function lookupCrossrefByDoi(
  rawDoi: string,
  options: DiscoveryFetchOptions = {},
): Promise<DiscoveredPublication | null> {
  const doi = rawDoi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  if (!doi || !/^10\.\d{4,9}\/\S+$/.test(doi)) {
    return null;
  }

  const payload = await fetchJsonWithTimeout<{
    message?: CrossrefWorkMessage;
  }>(`https://api.crossref.org/works/${encodeURIComponent(doi)}`, options);

  if (!payload.message) return null;
  return mapCrossrefWork(payload.message, doi);
}

function isPlausiblePublicationYear(year: number | null): boolean {
  if (year === null) return true;
  const maxYear = new Date().getUTCFullYear() + 1;
  return year >= 1980 && year <= maxYear;
}

export async function searchCrossref(
  query: string,
  limit = 6,
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];
  const rows = Math.min(Math.max(limit, 1), 10);
  const maxYear = new Date().getUTCFullYear() + 1;
  const filterParts: string[] = [`until-pub-date:${maxYear}-12-31`];
  if (options.minPublicationYear) {
    filterParts.unshift(`from-pub-date:${options.minPublicationYear}-01-01`);
  }
  const url = `https://api.crossref.org/works?query=${encodeURIComponent(q)}&rows=${rows}&filter=${filterParts.join(",")}&sort=relevance&order=desc`;

  const payload = await fetchJsonWithTimeout<{
    message?: { items?: CrossrefWorkMessage[] };
  }>(url, options);

  return (payload.message?.items ?? [])
    .map((item) => mapCrossrefWork(item))
    .filter(
      (item): item is DiscoveredPublication =>
        item !== null && isPlausiblePublicationYear(item.publicationYear),
    );
}

export async function searchEuropePmc(
  query: string,
  limit = 8,
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];
  const effectiveQuery = options.minPublicationYear
    ? `(${q}) AND FIRST_PDATE:[${options.minPublicationYear}-01-01 TO 2030-12-31]`
    : q;
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(effectiveQuery)}&format=json&resultType=lite&sort=P_PDATE_D%20desc&pageSize=${Math.min(Math.max(limit, 1), 15)}`;

  const payload = await fetchJsonWithTimeout<{
    resultList?: {
      result?: Array<{
        title?: string;
        authorString?: string;
        journalTitle?: string;
        pubYear?: string;
        firstPublicationDate?: string;
        journalVolume?: string;
        issue?: string;
        pageInfo?: string;
        doi?: string;
        pmid?: string;
        pmcid?: string;
        journalIssn?: string;
        pubType?: string;
        isOpenAccess?: string;
        inEPMC?: string;
        source?: string;
      }>;
    };
  }>(url, options);

  return (payload.resultList?.result ?? [])
    .map((item): DiscoveredPublication | null => {
      const title = sanitizeExternalText(item.title, 320);
      if (!title) return null;
      const pubTypes = (item.pubType ?? "")
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const isRetractedFlag =
        pubTypes.some((t) => /retract/i.test(t)) ||
        /\bretract(?:ed|ion)\b/i.test(title);
      const isCorrectionFlag =
        pubTypes.some((t) => /errat|correct/i.test(t)) ||
        /\b(?:erratum|corrigendum|correction)\b/i.test(title);
      const isExpressionOfConcernFlag =
        /\bexpression of concern\b/i.test(title);
      const isPreprintFlag =
        item.source === "PPR" || pubTypes.some((t) => /preprint/i.test(t));
      const hasFullTextAvailable =
        item.isOpenAccess === "Y" || Boolean(item.pmcid && item.inEPMC === "Y");

      const rawUrl = item.doi
        ? `https://doi.org/${item.doi}`
        : item.pmid
          ? `https://pubmed.ncbi.nlm.nih.gov/${item.pmid}/`
          : null;

      return {
        provider: "europepmc",
        title,
        authors: sanitizeExternalText(item.authorString, 300),
        journalOrInstitution: sanitizeExternalText(item.journalTitle, 200),
        publicationYear: item.pubYear ? Number(item.pubYear) || null : null,
        publishedDate: toIsoDate(item.firstPublicationDate),
        updatedDate: null,
        versionLabel: extractVersionLabelFromTitle(title),
        volume: sanitizeExternalText(item.journalVolume, 30),
        issue: sanitizeExternalText(item.issue, 30),
        pages: sanitizeExternalText(item.pageInfo, 50),
        doi: sanitizeExternalText(item.doi, 120),
        pmid: sanitizeExternalText(item.pmid, 32),
        pmcid: sanitizeExternalText(item.pmcid, 32),
        nctId: null,
        issn: sanitizeExternalText(item.journalIssn?.split(";")[0], 24),
        url: rawUrl ? validateSafeExternalHttpUrl(rawUrl) : null,
        publicationTypes: pubTypes,
        isRetractedFlag,
        isCorrectionFlag,
        isExpressionOfConcernFlag,
        isPreprintFlag,
        hasFullTextAvailable,
        stage: "bibliographic_discovery",
      };
    })
    .filter((item): item is DiscoveredPublication => item !== null);
}

export async function searchPubMed(
  query: string,
  limit = 8,
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];
  const dateClause = options.minPublicationYear
    ? ` AND ("${options.minPublicationYear}/01/01"[Date - Publication] : "2030/12/31"[Date - Publication])`
    : "";

  const searchRes = await fetchJsonWithTimeout<{
    esearchresult?: { idlist?: string[] };
  }>(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&sort=pub_date&retmax=${Math.min(Math.max(limit, 1), 15)}&term=${encodeURIComponent(`${q}${dateClause}`)}`,
    options,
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
        epubdate?: string;
        volume?: string;
        issue?: string;
        pages?: string;
        issn?: string;
        pubtype?: string[];
        articleids?: Array<{ idtype?: string; value?: string }>;
      }
    >;
  }>(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(",")}`,
    options,
  );

  const resultMap = summaryRes.result ?? {};
  const publications: DiscoveredPublication[] = [];

  for (const id of ids) {
    const rec = resultMap[id];
    if (!rec) continue;
    const title = sanitizeExternalText(rec.title?.replace(/\.$/, ""), 320);
    if (!title) continue;
    const doi =
      sanitizeExternalText(
        rec.articleids?.find((a) => a.idtype === "doi")?.value,
        120,
      ) ?? null;
    const pmcid =
      sanitizeExternalText(
        rec.articleids?.find((a) => a.idtype === "pmc")?.value,
        32,
      ) ?? null;
    const yearMatch = rec.pubdate?.match(/\b(19|20)\d{2}\b/);
    const pubTypes = Array.isArray(rec.pubtype) ? rec.pubtype : [];
    const isRetractedFlag =
      pubTypes.some((t) => /retract/i.test(t)) ||
      /\bretract(?:ed|ion)\b/i.test(title);
    const isCorrectionFlag =
      pubTypes.some((t) => /errat|correct/i.test(t)) ||
      /\b(?:erratum|corrigendum|correction)\b/i.test(title);
    const isExpressionOfConcernFlag =
      pubTypes.some((t) => /expression of concern/i.test(t)) ||
      /\bexpression of concern\b/i.test(title);
    const isPreprintFlag = pubTypes.some((t) => /preprint/i.test(t));

    publications.push({
      provider: "pubmed",
      title,
      authors:
        rec.authors
          ?.slice(0, 10)
          .map((a) => sanitizeExternalText(a.name, 80))
          .filter(Boolean)
          .join("; ") || null,
      journalOrInstitution: sanitizeExternalText(
        rec.fulljournalname ?? rec.source,
        200,
      ),
      publicationYear: yearMatch ? Number(yearMatch[0]) : null,
      publishedDate: null,
      updatedDate: null,
      versionLabel: extractVersionLabelFromTitle(title),
      volume: sanitizeExternalText(rec.volume, 30),
      issue: sanitizeExternalText(rec.issue, 30),
      pages: sanitizeExternalText(rec.pages, 50),
      doi,
      pmid: id,
      pmcid,
      nctId: null,
      issn: sanitizeExternalText(rec.issn, 24),
      url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
      publicationTypes: pubTypes,
      isRetractedFlag,
      isCorrectionFlag,
      isExpressionOfConcernFlag,
      isPreprintFlag,
      hasFullTextAvailable: Boolean(pmcid),
      stage: "bibliographic_discovery",
    });
  }

  return publications;
}

export async function searchClinicalTrials(
  query: string,
  limit = 6,
  options: DiscoveryFetchOptions = {},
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
          lastUpdatePostDateStruct?: { date?: string };
        };
      };
    }>;
  }>(url, options);

  return (payload.studies ?? [])
    .map((s) => s.protocolSection)
    .filter((p): p is NonNullable<typeof p> => Boolean(p?.identificationModule?.nctId))
    .map((p): DiscoveredPublication => {
      const nctId = p.identificationModule!.nctId!;
      const startDate = p.statusModule?.startDateStruct?.date ?? null;
      const lastUpdate = p.statusModule?.lastUpdatePostDateStruct?.date ?? null;
      const yearMatch = startDate?.match(/^(19|20)\d{2}/);
      return {
        provider: "clinicaltrials",
        title:
          sanitizeExternalText(
            p.identificationModule!.officialTitle ||
              p.identificationModule!.briefTitle,
            320,
          ) ?? nctId,
        authors: null,
        journalOrInstitution:
          sanitizeExternalText(
            p.identificationModule!.organization?.fullName,
            200,
          ) ?? "ClinicalTrials.gov",
        publicationYear: yearMatch ? Number(yearMatch[0]) : null,
        publishedDate: toIsoDate(startDate),
        updatedDate: toIsoDate(lastUpdate),
        versionLabel: null,
        volume: null,
        issue: null,
        pages: null,
        doi: null,
        pmid: null,
        pmcid: null,
        nctId,
        issn: null,
        url: `https://clinicaltrials.gov/study/${nctId}`,
        publicationTypes: ["clinical_trial"],
        isRetractedFlag: false,
        isCorrectionFlag: false,
        isExpressionOfConcernFlag: false,
        isPreprintFlag: false,
        hasFullTextAvailable: false,
        stage: "bibliographic_discovery",
      };
    });
}

export async function searchOpenAlex(
  query: string,
  limit = 8,
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const q = query.trim();
  if (!q) return [];
  const yearFilter = options.minPublicationYear
    ? `&filter=from_publication_date:${options.minPublicationYear}-01-01`
    : "";
  const url = `https://api.openalex.org/works?search=${encodeURIComponent(q)}${yearFilter}&sort=publication_date:desc&per-page=${Math.min(Math.max(limit, 1), 15)}`;

  const payload = await fetchJsonWithTimeout<{
    results?: Array<{
      title?: string;
      type?: string;
      publication_year?: number;
      publication_date?: string;
      updated_date?: string;
      doi?: string;
      is_retracted?: boolean;
      open_access?: { is_oa?: boolean };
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
  }>(url, options);

  return (payload.results ?? [])
    .map((w): DiscoveredPublication | null => {
      const title = sanitizeExternalText(w.title, 320);
      if (!title) return null;
      const cleanDoi = w.doi
        ? w.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
        : null;
      const cleanPmid = w.ids?.pmid
        ? w.ids.pmid
            .replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//i, "")
            .replace(/\/$/, "")
        : null;
      const pages =
        w.biblio?.first_page && w.biblio?.last_page
          ? `${w.biblio.first_page}-${w.biblio.last_page}`
          : w.biblio?.first_page ?? null;
      const isPreprintFlag =
        (w.type ?? "").toLowerCase() === "preprint" ||
        /medrxiv|biorxiv|preprint/i.test(
          w.primary_location?.source?.display_name ?? "",
        );
      const rawUrl = w.primary_location?.landing_page_url ?? w.doi ?? null;

      return {
        provider: "openalex",
        title,
        authors:
          w.authorships
            ?.slice(0, 8)
            .map((a) => sanitizeExternalText(a.author?.display_name, 80))
            .filter(Boolean)
            .join("; ") || null,
        journalOrInstitution: sanitizeExternalText(
          w.primary_location?.source?.display_name,
          200,
        ),
        publicationYear: w.publication_year ?? null,
        publishedDate: toIsoDate(w.publication_date),
        updatedDate: toIsoDate(w.updated_date),
        versionLabel: extractVersionLabelFromTitle(title),
        volume: sanitizeExternalText(w.biblio?.volume, 30),
        issue: sanitizeExternalText(w.biblio?.issue, 30),
        pages: sanitizeExternalText(pages, 50),
        doi: cleanDoi,
        pmid: cleanPmid,
        pmcid: sanitizeExternalText(w.ids?.pmcid, 32),
        nctId: null,
        issn: sanitizeExternalText(w.primary_location?.source?.issn_l, 24),
        url: rawUrl ? validateSafeExternalHttpUrl(rawUrl) : null,
        publicationTypes: w.type ? [w.type] : [],
        isRetractedFlag: Boolean(w.is_retracted),
        isCorrectionFlag: /\b(?:erratum|corrigendum|correction)\b/i.test(title),
        isExpressionOfConcernFlag: /\bexpression of concern\b/i.test(title),
        isPreprintFlag,
        hasFullTextAvailable: Boolean(w.open_access?.is_oa),
        stage: "bibliographic_discovery",
      };
    })
    .filter((item): item is DiscoveredPublication => item !== null);
}
