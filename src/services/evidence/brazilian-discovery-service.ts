import type { MonitoringNationalStage } from "./constants";
import {
  ExternalDiscoveryError,
  validateSafeExternalHttpUrl,
  type DiscoveredPublication,
  type DiscoveryFetchOptions,
} from "./discovery-service";
import {
  getAllBrazilianMedicalJournals,
  getSpecialtyMonitoringProfile,
} from "./specialty-taxonomy";

/**
 * Conectores oficiais e legitimamente acessiveis de Inteligencia Cientifica Brasileira:
 * 1. CONITEC (Portal oficial gov.br — JSON estruturado Volto/Plone de noticias/PCDT/consultas)
 * 2. Ministerio da Saude (Feed RSS 1.0/RDF oficial gov.br/saude — filtrado por relevancia clinica/SUS)
 * 3. ANVISA Dados Abertos (checagem HTTP HEAD leve de ETag/Last-Modified em registros, restricoes e VigiMed)
 * 4. Sociedades Medicas Brasileiras (OpenAlex country_code:BR filtrado por periodicos oficiais brasileiros)
 *
 * Limitacoes explicitas (respeitadas sem contorno):
 * - Portal HTML de alertas ANVISA (/notificacoes/alertas): protegido por desafio anti-bot (HTTP 403).
 * - BVS/LILACS e SciELO Search API direta: protegidos por WAF (HTTP 403); cobertos indiretamente via Europe PMC/OpenAlex BR.
 * - Diario Oficial da Uniao (DOU): sem API publica estruturada para portarias clinicas SAES/SECTICS.
 */

const PORTUGUESE_MONTHS = [
  "janeiro",
  "fevereiro",
  "marco",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

const CLINICAL_RELEVANCE_MS_REGEX =
  /\b(?:pcdt|protocolo clinico|diretriz|conitec|rename|anvisa|vacina|vacinacao|imunizacao|medicamento|incorporacao|incorpora|tratamento|terapia|rastreamento|oncologia|cancer|diabetes|hipertensao|insuficiencia cardiaca|dpoc|asma|pneumonia|sepse|tuberculose|hiv|dengue|mpox|influenza|vsr|farmacia popular|ceaf|arbovirose|vigilancia epidemiologica|linha de cuidado|nota tecnica)\b/i;

const NON_CLINICAL_MS_EXCLUSION_REGEX =
  /\b(?:hackathon|pet-saude|educacao pelo trabalho|feminicidio|pacto brasil|premio|concurso|licitacao|inaugura|visita tecnica|orcamento|repasse financeiro|seminario administrativo|comemora|homenagem)\b/i;

const PHARMACOLOGY_SIGNAL_REGEX =
  /\b(?:medicamento|farmaco|bula|farmacovigilancia|vigimed|restricao|anvisa|interacao medicamentosa|contraindicacao|posologia|rename|dispensacao|cmed|suspensao de lote|recolhimento|registro sanitario)\b/i;

function stripHtmlTags(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function toIsoDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/**
 * Classifica o estagio brasileiro oficial de uma publicacao CONITEC/MS/ANVISA/Sociedade,
 * distinguindo explicitamente consulta publica / relatorio preliminar de decisao final
 * e registro ANVISA de incorporacao ao SUS.
 */
export function classifyBrazilianNationalStage(
  title: string,
  sourceHint: "conitec" | "ms" | "anvisa" | "society",
): MonitoringNationalStage {
  const lower = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (sourceHint === "anvisa") {
    if (/vigimed|farmacovigilancia|reacao adversa|evento adverso|alerta/.test(lower)) {
      return "anvisa_pharmacovigilance";
    }
    if (/restricao|suspens|cancelament|proibic|controle especial/.test(lower)) {
      return "anvisa_restriction";
    }
    if (/bula|indicacao|posologia/.test(lower)) {
      return "anvisa_indication_label_change";
    }
    return "anvisa_registration";
  }

  if (sourceHint === "society") {
    return "brazilian_society_guideline";
  }

  if (/consulta publica|chamada publica/.test(lower)) {
    return "public_consultation";
  }
  if (/relatorio preliminar|recomendacao preliminar/.test(lower)) {
    return "preliminary_report";
  }
  if (/nao incorporacao|nao incorpora/.test(lower)) {
    return "non_incorporation_decision";
  }
  if (/decisao de incorporacao|incorporado ao sus|incorpora .* ao sus|portaria .* incorpora/.test(lower)) {
    return "incorporation_decision";
  }
  if (/recomendacao de incorporacao|recomenda a incorporacao/.test(lower)) {
    return "incorporation_recommendation";
  }
  if (/relatorio final/.test(lower)) {
    return "final_report";
  }
  if (/criterio(?:s)? de acesso|dispensacao|ceaf|rename/.test(lower)) {
    return "access_criteria_change";
  }
  if (/atualizacao de pcdt|atualizacao .* protocolo|atualiza .* pcdt/.test(lower)) {
    return "pcdt_update";
  }
  if (/novo pcdt|pcdt|protocolo clinico e diretrizes terapeuticas/.test(lower)) {
    return "new_pcdt";
  }

  return "ms_official_communication";
}

async function fetchTextWithGuard(
  url: string,
  options: DiscoveryFetchOptions = {},
): Promise<{ status: number; text: string; headers: Headers }> {
  const safeUrl = validateSafeExternalHttpUrl(url);
  if (!safeUrl) {
    throw new ExternalDiscoveryError(
      "NETWORK_ERROR",
      "URL nacional bloqueada por política SSRF.",
    );
  }

  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 9000, 500), 15000);
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(safeUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "CLINBASE-Scientific-Monitor/1.0 (mailto:contato@clinbase.med.br)",
        Accept: "application/xml, application/rss+xml, text/html, application/json;q=0.9",
      },
    });
    if (res.status === 429) {
      throw new ExternalDiscoveryError(
        "RATE_LIMITED",
        "Limite de taxa atingido no portal público.",
        429,
      );
    }
    if (!res.ok) {
      throw new ExternalDiscoveryError(
        "HTTP_ERROR",
        `Portal nacional respondeu HTTP ${res.status}.`,
        res.status,
      );
    }
    const text = await res.text();
    return { status: res.status, text, headers: res.headers };
  } catch (err) {
    if (err instanceof ExternalDiscoveryError) throw err;
    const isAbort =
      err instanceof Error &&
      (err.name === "AbortError" || /abort|timeout/i.test(err.message));
    throw new ExternalDiscoveryError(
      isAbort ? "TIMEOUT" : "NETWORK_ERROR",
      isAbort
        ? `Timeout (${timeoutMs} ms) ao consultar fonte nacional.`
        : err instanceof Error
          ? err.message
          : "Erro de rede ao consultar fonte nacional.",
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 1. Conector oficial CONITEC (Portal gov.br — JSON estruturado Volto/Plone de ultimas noticias/PCDTs).
 */
export async function fetchConitecUpdates(
  limit = 8,
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const endpoint =
    "https://www.gov.br/conitec/pt-br/assuntos/noticias/ultimas-noticias";
  const { text } = await fetchTextWithGuard(endpoint, options);

  const match = text.match(/window\.__data\s*=\s*(\{[\s\S]*?\});\s*<\/script>/);
  if (!match) {
    throw new ExternalDiscoveryError(
      "MALFORMED_RESPONSE",
      "Estrutura JSON oficial da CONITEC (window.__data) não localizada na resposta.",
    );
  }

  let parsed: {
    querystringsearch?: {
      subrequests?: Record<
        string,
        {
          items?: Array<{
            title?: string;
            description?: string;
            "@id"?: string;
            effective?: string;
            modified?: string;
          }>;
        }
      >;
    };
  };

  try {
    const sanitizedJson = match[1]!.replace(/:\s*undefined\b/g, ":null");
    parsed = JSON.parse(sanitizedJson) as typeof parsed;
  } catch {
    throw new ExternalDiscoveryError(
      "MALFORMED_RESPONSE",
      "Falha ao interpretar metadados estruturados do portal CONITEC.",
    );
  }

  const rawItems = Object.values(
    parsed.querystringsearch?.subrequests ?? {},
  ).flatMap((sub) => sub?.items ?? []);

  const results: DiscoveredPublication[] = [];
  for (const item of rawItems) {
    const title = stripHtmlTags(item.title ?? "").slice(0, 300);
    if (!title) continue;
    // Filtra itens clinicos/regulatorios relevantes (ignora chamadas genericas administrativas sem tema clinico)
    if (
      !/pcdt|protocolo|diretriz|consulta publica|incorporacao|incorpora|medicamento|tratamento|cancer|doenca|terapia|relatorio|sus|conitec/i.test(
        `${title} ${item.description ?? ""}`,
      )
    ) {
      continue;
    }

    const rawId = item["@id"] ?? "";
    const fullUrl = rawId.startsWith("http")
      ? rawId
      : rawId.startsWith("/pt-br/")
        ? `https://www.gov.br/conitec${rawId}`
        : rawId.startsWith("/")
          ? `https://www.gov.br${rawId}`
          : endpoint;

    const safeUrl = validateSafeExternalHttpUrl(fullUrl);
    const pubDate = toIsoDate(item.effective ?? item.modified);
    const updDate = toIsoDate(item.modified);
    const pubYear = pubDate ? Number(pubDate.slice(0, 4)) : null;
    const nationalStage = classifyBrazilianNationalStage(title, "conitec");

    results.push({
      provider: "conitec_portal",
      title,
      authors: null,
      journalOrInstitution: "CONITEC / Ministério da Saúde",
      publicationYear: pubYear,
      publishedDate: pubDate,
      updatedDate: updDate,
      versionLabel: null,
      volume: null,
      issue: null,
      pages: null,
      doi: null,
      pmid: null,
      pmcid: null,
      nctId: null,
      issn: null,
      url: safeUrl,
      publicationTypes: ["official_clinical_protocol", "conitec"],
      hasFullTextAvailable: true,
      officialDocumentId: rawId || null,
      nationalStageHint: nationalStage,
      pharmacologySignal: PHARMACOLOGY_SIGNAL_REGEX.test(title),
      stage: "bibliographic_discovery",
    });

    if (results.length >= Math.min(Math.max(limit, 1), 10)) break;
  }

  return results;
}

/**
 * 2. Conector oficial Ministerio da Saude (Feed RSS 1.0/RDF oficial gov.br/saude).
 * Consulta o mes corrente e, se vazio (ex.: dia 1 do mes), o mes imediatamente anterior.
 */
export async function fetchMinisterioSaudeRss(
  limit = 6,
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const now = new Date();
  const candidates: string[] = [];
  for (let offset = 0; offset <= 1; offset++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const year = d.getUTCFullYear();
    const monthName = PORTUGUESE_MONTHS[d.getUTCMonth()];
    candidates.push(
      `https://www.gov.br/saude/pt-br/assuntos/noticias/${year}/${monthName}/RSS`,
    );
  }

  const collected: DiscoveredPublication[] = [];
  const seenLinks = new Set<string>();

  for (const feedUrl of candidates) {
    try {
      const { text } = await fetchTextWithGuard(feedUrl, options);
      const itemMatches = [...text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)];

      for (const m of itemMatches) {
        const block = m[1] ?? "";
        const rawTitle = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
        const rawLink = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? "";
        const rawDesc =
          block.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ?? "";
        const rawDate =
          block.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/i)?.[1] ?? "";

        const title = stripHtmlTags(rawTitle).slice(0, 300);
        const desc = stripHtmlTags(rawDesc);
        if (!title) continue;

        // Filtra estritamente por relevancia clinica/terapeutica/SUS (rejeita notas cerimoniais e administrativas)
        const combinedText = `${title} ${desc}`;
        if (
          NON_CLINICAL_MS_EXCLUSION_REGEX.test(combinedText) ||
          !CLINICAL_RELEVANCE_MS_REGEX.test(combinedText)
        ) {
          continue;
        }

        const safeUrl = validateSafeExternalHttpUrl(stripHtmlTags(rawLink));
        if (safeUrl && seenLinks.has(safeUrl)) continue;
        if (safeUrl) seenLinks.add(safeUrl);
        const pubDate = toIsoDate(rawDate);
        const pubYear = pubDate ? Number(pubDate.slice(0, 4)) : null;
        const nationalStage = classifyBrazilianNationalStage(title, "ms");

        collected.push({
          provider: "ms_rss",
          title,
          authors: null,
          journalOrInstitution: "Ministério da Saúde (Brasil)",
          publicationYear: pubYear,
          publishedDate: pubDate,
          updatedDate: null,
          versionLabel: null,
          volume: null,
          issue: null,
          pages: null,
          doi: null,
          pmid: null,
          pmcid: null,
          nctId: null,
          issn: null,
          url: safeUrl,
          publicationTypes: ["government_protocol", "ms_rss"],
          hasFullTextAvailable: true,
          officialDocumentId: safeUrl,
          nationalStageHint: nationalStage,
          pharmacologySignal: PHARMACOLOGY_SIGNAL_REGEX.test(`${title} ${desc}`),
          stage: "bibliographic_discovery",
        });

        if (collected.length >= Math.min(Math.max(limit, 1), 10)) {
          return collected;
        }
      }
    } catch {
      // Tenta o mes anterior caso o feed do mes corrente ainda nao tenha sido publicado
      continue;
    }
  }

  return collected;
}

const ANVISA_OPEN_DATASETS: readonly {
  readonly code: string;
  readonly filename: string;
  readonly label: string;
  readonly nationalStage: MonitoringNationalStage;
  readonly url: string;
}[] = [
  {
    code: "anvisa_medicamentos_registro",
    filename: "DADOS_ABERTOS_MEDICAMENTOS.csv",
    label: "ANVISA — Base Oficial de Registros de Medicamentos (Dados Abertos)",
    nationalStage: "anvisa_registration",
    url: "https://dados.anvisa.gov.br/dados/DADOS_ABERTOS_MEDICAMENTOS.csv",
  },
  {
    code: "anvisa_restricao_medicamento",
    filename: "TA_RESTRICAO_MEDICAMENTO.csv",
    label: "ANVISA — Base Oficial de Restrições de Uso e Prescrição de Medicamentos",
    nationalStage: "anvisa_restriction",
    url: "https://dados.anvisa.gov.br/dados/TA_RESTRICAO_MEDICAMENTO.csv",
  },
  {
    code: "anvisa_vigimed_notificacoes",
    filename: "VigiMed_Notificacoes.csv",
    label: "ANVISA — Base Oficial VigiMed de Farmacovigilância (Notificações)",
    nationalStage: "anvisa_pharmacovigilance",
    url: "https://dados.anvisa.gov.br/dados/VigiMed_Notificacoes.csv",
  },
];

/**
 * 3. Conector leve e legitimo ANVISA Dados Abertos (HTTP HEAD — ETag / Last-Modified).
 * Detecta atualizacoes oficiais de registro sanitario, restricoes de prescricao e VigiMed
 * sem baixar dezenas/centenas de MB e sem contornar desafios anti-bot.
 */
export async function fetchAnvisaOpenDataChanges(
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 8000, 500), 15000);
  const results: DiscoveredPublication[] = [];

  for (const ds of ANVISA_OPEN_DATASETS) {
    const safeUrl = validateSafeExternalHttpUrl(ds.url);
    if (!safeUrl) continue;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(safeUrl, {
        method: "HEAD",
        signal: controller.signal,
        headers: {
          "User-Agent": "CLINBASE-Scientific-Monitor/1.0 (mailto:contato@clinbase.med.br)",
        },
      });
      if (!res.ok) continue;

      const lastModRaw = res.headers.get("last-modified");
      const etag = res.headers.get("etag")?.replace(/"/g, "") ?? null;
      const contentLengthRaw = res.headers.get("content-length");
      const sizeBytes = contentLengthRaw ? Number(contentLengthRaw) : NaN;
      const sizeMbLabel =
        Number.isFinite(sizeBytes) && sizeBytes > 0
          ? `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`
          : null;
      const parsedDate = lastModRaw ? new Date(lastModRaw) : null;
      const isoDate =
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate.toISOString().slice(0, 10)
          : null;
      const pubYear = isoDate ? Number(isoDate.slice(0, 4)) : null;
      const versionStamp = isoDate ?? etag ?? "latest";
      const metadataStampParts = [
        isoDate,
        sizeMbLabel,
        etag ? `ETag ${etag}` : null,
      ].filter(Boolean);

      results.push({
        provider: "anvisa_dados_abertos",
        title: `${ds.label} — atualização de arquivo ${versionStamp}`,
        authors: null,
        journalOrInstitution: "ANVISA — Agência Nacional de Vigilância Sanitária",
        publicationYear: pubYear,
        publishedDate: isoDate,
        updatedDate: isoDate,
        versionLabel: metadataStampParts.join(" · ") || versionStamp,
        volume: null,
        issue: null,
        pages: null,
        doi: null,
        pmid: null,
        pmcid: null,
        nctId: null,
        issn: null,
        url: safeUrl,
        publicationTypes: [
          "regulatory_document",
          "anvisa_open_data",
          "dataset_metadata_signal",
        ],
        hasFullTextAvailable: false,
        officialDocumentId: `${ds.code}:${etag ?? versionStamp}`,
        nationalStageHint: ds.nationalStage,
        pharmacologySignal: true,
        stage: "bibliographic_discovery",
      });
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
  }

  return results;
}

/**
 * 4. Conector de Sociedades Medicas Brasileiras via OpenAlex filtrado por pais BR
 * e periodicos oficiais das sociedades das 29 especialidades.
 */
export async function searchBrazilianMedicalSocieties(
  specialtySlug: string | null,
  customQuery: string | null,
  limit = 5,
  options: DiscoveryFetchOptions = {},
): Promise<readonly DiscoveredPublication[]> {
  const profile = specialtySlug
    ? getSpecialtyMonitoringProfile(specialtySlug)
    : null;
  const maxYear = new Date().getUTCFullYear() + 1;
  const minYear = options.minPublicationYear ?? 2025;

  // OpenAlex /works?search= NAO suporta operadores booleanos "OR" — usar termo limpo da especialidade ou periodico BR
  const primaryJournal = profile?.brazilianJournals[0]?.trim() ?? "";
  const baseQuery =
    customQuery?.trim() ||
    (primaryJournal
      ? primaryJournal
      : "diretriz brasileira");

  const url = `https://api.openalex.org/works?search=${encodeURIComponent(baseQuery)}&filter=primary_location.source.country_code:BR,from_publication_date:${minYear}-01-01,to_publication_date:${maxYear}-12-31&sort=publication_date:desc&per-page=${Math.min(Math.max(limit * 2, 5), 15)}`;

  const safeUrl = validateSafeExternalHttpUrl(url);
  if (!safeUrl) return [];

  const timeoutMs = Math.min(Math.max(options.timeoutMs ?? 9000, 500), 15000);
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let payload: {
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
    }>;
  };

  try {
    const res = await fetchImpl(safeUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent": "CLINBASE-Scientific-Monitor/1.0 (mailto:contato@clinbase.med.br)",
        Accept: "application/json",
      },
    });
    if (res.status === 429) {
      throw new ExternalDiscoveryError("RATE_LIMITED", "Rate limit OpenAlex BR.", 429);
    }
    if (!res.ok) {
      throw new ExternalDiscoveryError("HTTP_ERROR", `OpenAlex BR HTTP ${res.status}`, res.status);
    }
    payload = (await res.json()) as typeof payload;
  } finally {
    clearTimeout(timer);
  }

  const allowedJournals = (
    profile ? profile.brazilianJournals : getAllBrazilianMedicalJournals()
  ).map((j) =>
    j
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase(),
  );

  const results: DiscoveredPublication[] = [];
  for (const w of payload.results ?? []) {
    const title = stripHtmlTags(w.title ?? "").slice(0, 320);
    if (!title) continue;
    const journal = stripHtmlTags(
      w.primary_location?.source?.display_name ?? "",
    );
    const normJournal = journal
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    // Exige periodico medico brasileiro reconhecido OU titulo clinico de diretriz/consenso medico brasileiro
    // (evita captar revistas de odontologia/sociologia como observado na sonda inicial!)
    const isMedicalBrJournal = allowedJournals.some(
      (j) => j.length >= 4 && normJournal.includes(j),
    );
    const isNonMedicalExclusion =
      /\b(?:odontolog|dentinar|fluoretacao|metropole|urbanismo|veterinar|agronom|pedagog)\b/i.test(
        `${title} ${journal}`,
      );
    if (isNonMedicalExclusion) continue;
    if (!isMedicalBrJournal && !/\b(?:diretriz|guideline|consenso|protocolo clinico|pcdt)\b/i.test(title)) {
      continue;
    }

    const cleanDoi = w.doi
      ? w.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
      : null;
    const cleanPmid = w.ids?.pmid
      ? w.ids.pmid
          .replace(/^https?:\/\/pubmed\.ncbi\.nlm\.nih\.gov\//i, "")
          .replace(/\/$/, "")
      : null;
    const rawUrl = w.primary_location?.landing_page_url ?? w.doi ?? null;

    results.push({
      provider: "br_societies_openalex",
      title,
      authors:
        w.authorships
          ?.slice(0, 8)
          .map((a) => a.author?.display_name)
          .filter(Boolean)
          .join("; ") || null,
      journalOrInstitution: journal || "Periódico Médico Brasileiro",
      publicationYear: w.publication_year ?? null,
      publishedDate: toIsoDate(w.publication_date),
      updatedDate: toIsoDate(w.updated_date),
      versionLabel: null,
      volume: null,
      issue: null,
      pages: null,
      doi: cleanDoi,
      pmid: cleanPmid,
      pmcid: w.ids?.pmcid ?? null,
      nctId: null,
      issn: w.primary_location?.source?.issn_l ?? null,
      url: rawUrl ? validateSafeExternalHttpUrl(rawUrl) : null,
      publicationTypes: [w.type ?? "journal-article", "brazilian_medical_journal"],
      isRetractedFlag: Boolean(w.is_retracted),
      hasFullTextAvailable: Boolean(w.open_access?.is_oa),
      officialDocumentId: cleanDoi ?? rawUrl,
      nationalStageHint: /\b(?:diretriz|guideline|consenso)\b/i.test(title)
        ? "brazilian_society_guideline"
        : null,
      pharmacologySignal: PHARMACOLOGY_SIGNAL_REGEX.test(title),
      stage: "bibliographic_discovery",
    });

    if (results.length >= Math.min(Math.max(limit, 1), 10)) break;
  }

  return results;
}
