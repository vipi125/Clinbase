import type { LocationPrecision } from "./constants";

export interface CitationMetadataInput {
  readonly title: string;
  readonly institution: string;
  readonly authors?: string | null;
  readonly journalOrPublisher?: string | null;
  readonly volume?: string | null;
  readonly issue?: string | null;
  readonly pages?: string | null;
  readonly publicationYear: number;
  readonly publishedDate?: string | null;
  readonly versionLabel?: string | null;
  readonly doi?: string | null;
  readonly pmid?: string | null;
  readonly pmcid?: string | null;
  readonly nctId?: string | null;
  readonly url?: string | null;
  readonly accessedAt?: string | null;
}

export interface SourceLocationFields {
  readonly precision: LocationPrecision;
  readonly documentPage?: string | null;
  readonly viewerPage?: string | null;
  readonly sectionLabel?: string | null;
  readonly subsectionLabel?: string | null;
  readonly paragraphLabel?: string | null;
  readonly recommendationNumber?: string | null;
  readonly tableLabel?: string | null;
  readonly figureLabel?: string | null;
  readonly supplementLabel?: string | null;
  readonly lineReference?: string | null;
  readonly locatorInstructions?: string | null;
}

const ABNT_MONTHS = [
  "jan.",
  "fev.",
  "mar.",
  "abr.",
  "maio",
  "jun.",
  "jul.",
  "ago.",
  "set.",
  "out.",
  "nov.",
  "dez.",
] as const;

const VANCOUVER_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function cleanText(raw: string | null | undefined): string {
  return (raw ?? "").trim().replace(/\s+/g, " ");
}

function formatAbntAccessDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const day = dt.getUTCDate();
  const month = ABNT_MONTHS[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

function formatVancouverAccessDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  const day = dt.getUTCDate();
  const month = VANCOUVER_MONTHS[dt.getUTCMonth()];
  const year = dt.getUTCFullYear();
  return `${year} ${month} ${day}`;
}

function formatSingleAbntAuthor(rawAuthor: string): string {
  const cleaned = cleanText(rawAuthor);
  if (!cleaned) return "";
  // Ja esta no formato "SOBRENOME, Nome"
  if (cleaned.includes(",")) {
    const [surname, ...rest] = cleaned.split(",");
    return `${cleanText(surname).toUpperCase()}, ${cleanText(rest.join(","))}`;
  }
  const tokens = cleaned.split(" ");
  if (tokens.length === 1) {
    return tokens[0]!.toUpperCase();
  }
  const surname = tokens[tokens.length - 1]!.toUpperCase();
  const given = tokens.slice(0, -1).join(" ");
  return `${surname}, ${given}`;
}

function formatAbntAuthorsOrEntity(
  authors: string | null | undefined,
  institution: string,
): string {
  const cleanedAuthors = cleanText(authors);
  if (!cleanedAuthors) {
    return `${cleanText(institution).toUpperCase()}.`;
  }

  const list = cleanedAuthors
    .split(/\s*;\s*/)
    .map((a) => cleanText(a))
    .filter(Boolean);

  if (list.length === 0) {
    return `${cleanText(institution).toUpperCase()}.`;
  }

  if (list.length > 3) {
    return `${formatSingleAbntAuthor(list[0]!)} et al.`;
  }

  const formatted = list.map(formatSingleAbntAuthor).join("; ");
  return formatted.endsWith(".") ? formatted : `${formatted}.`;
}

function formatVancouverAuthorsOrEntity(
  authors: string | null | undefined,
  institution: string,
): string {
  const cleanedAuthors = cleanText(authors);
  if (!cleanedAuthors) {
    return `${cleanText(institution)}.`;
  }

  const list = cleanedAuthors
    .split(/\s*;\s*/)
    .map((a) => cleanText(a))
    .filter(Boolean);

  if (list.length === 0) {
    return `${cleanText(institution)}.`;
  }

  const toVancouverName = (author: string) => {
    if (author.includes(",")) {
      const [surname, rest] = author.split(",");
      const initials = cleanText(rest)
        .split(/\s+/)
        .filter(Boolean)
        .map((p) => p[0]!.toUpperCase())
        .join("");
      return `${cleanText(surname)} ${initials}`.trim();
    }
    const parts = author.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0]!;
    const surname = parts[parts.length - 1]!;
    const initials = parts
      .slice(0, -1)
      .map((p) => p[0]!.toUpperCase())
      .join("");
    return `${surname} ${initials}`.trim();
  };

  if (list.length > 6) {
    return `${list.slice(0, 6).map(toVancouverName).join(", ")}, et al.`;
  }

  return `${list.map(toVancouverName).join(", ")}.`;
}

/**
 * Formata referencia bibliografica segundo a NBR 6023 (ABNT vigente).
 * Nao inventa campos ausentes: inclui apenas os metadados efetivamente registrados.
 */
export function formatAbntCitation(input: CitationMetadataInput): string {
  const authorPart = formatAbntAuthorsOrEntity(input.authors, input.institution);
  const title = cleanText(input.title).replace(/\.$/, "");
  const container = cleanText(input.journalOrPublisher || input.institution);
  const version = cleanText(input.versionLabel);
  const volume = cleanText(input.volume);
  const issue = cleanText(input.issue);
  const pages = cleanText(input.pages);
  const doi = cleanText(input.doi);
  const url = cleanText(input.url);
  const accessDate = formatAbntAccessDate(input.accessedAt);

  const segments: string[] = [authorPart, `${title}.`];

  const pubDetails: string[] = [];
  if (container) {
    pubDetails.push(container);
  }
  if (version) {
    pubDetails.push(version);
  }
  if (volume) {
    pubDetails.push(`v. ${volume}`);
  }
  if (issue) {
    pubDetails.push(`n. ${issue}`);
  }
  if (pages) {
    pubDetails.push(`p. ${pages}`);
  }
  pubDetails.push(String(input.publicationYear));
  segments.push(`${pubDetails.join(", ")}.`);

  if (doi) {
    segments.push(`DOI: ${doi}.`);
  }

  if (url) {
    segments.push(`Disponível em: <${url}>.`);
    if (accessDate) {
      segments.push(`Acesso em: ${accessDate}.`);
    }
  }

  return segments.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Formata referencia bibliografica no estilo Vancouver (ICMJE).
 */
export function formatVancouverCitation(input: CitationMetadataInput): string {
  const authorPart = formatVancouverAuthorsOrEntity(
    input.authors,
    input.institution,
  );
  const title = cleanText(input.title).replace(/\.$/, "");
  const container = cleanText(input.journalOrPublisher || input.institution);
  const volume = cleanText(input.volume);
  const issue = cleanText(input.issue);
  const pages = cleanText(input.pages);
  const doi = cleanText(input.doi);
  const pmid = cleanText(input.pmid);
  const url = cleanText(input.url);
  const accessDate = formatVancouverAccessDate(input.accessedAt);

  const segments: string[] = [authorPart, `${title}.`];

  let pubSegment = `${container}. ${input.publicationYear}`;
  if (volume) {
    pubSegment += `;${volume}`;
    if (issue) pubSegment += `(${issue})`;
    if (pages) pubSegment += `:${pages}`;
  } else if (pages) {
    pubSegment += `:${pages}`;
  }
  pubSegment += ".";
  segments.push(pubSegment);

  if (doi) {
    segments.push(`doi:${doi}.`);
  }
  if (pmid) {
    segments.push(`PMID: ${pmid}.`);
  }
  if (url) {
    segments.push(
      accessDate
        ? `Available from: ${url} [cited ${accessDate}].`
        : `Available from: ${url}.`,
    );
  }

  return segments.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Resume de forma precisa e honesta a localizacao exata da passagem na fonte original,
 * jamais inventando pagina, paragrafo ou linha ausente.
 */
export function formatSourceLocationSummary(loc: SourceLocationFields): string {
  const parts: string[] = [];

  if (loc.recommendationNumber) {
    parts.push(`Recomendação ${cleanText(loc.recommendationNumber)}`);
  }
  if (loc.sectionLabel) {
    parts.push(`Seção: ${cleanText(loc.sectionLabel)}`);
  }
  if (loc.subsectionLabel) {
    parts.push(`Subseção: ${cleanText(loc.subsectionLabel)}`);
  }
  if (loc.paragraphLabel) {
    parts.push(`Parágrafo: ${cleanText(loc.paragraphLabel)}`);
  }
  if (loc.documentPage) {
    const viewer = loc.viewerPage
      ? ` (PDF p. ${cleanText(loc.viewerPage)})`
      : "";
    parts.push(`p. ${cleanText(loc.documentPage)}${viewer}`);
  } else if (loc.viewerPage) {
    parts.push(`PDF p. ${cleanText(loc.viewerPage)}`);
  }
  if (loc.tableLabel) {
    parts.push(`Tabela ${cleanText(loc.tableLabel)}`);
  }
  if (loc.figureLabel) {
    parts.push(`Figura ${cleanText(loc.figureLabel)}`);
  }
  if (loc.supplementLabel) {
    parts.push(`Suplemento: ${cleanText(loc.supplementLabel)}`);
  }
  if (loc.lineReference) {
    parts.push(`Linhas: ${cleanText(loc.lineReference)}`);
  }

  if (parts.length === 0) {
    if (loc.locatorInstructions) {
      return cleanText(loc.locatorInstructions);
    }
    return loc.precision === "unverified"
      ? "Localização exata ainda não verificada no documento original."
      : "Localização parcial — consulte o documento original para conferência integral.";
  }

  return parts.join(" · ");
}
