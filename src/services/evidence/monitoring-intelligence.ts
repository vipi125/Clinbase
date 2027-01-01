import type {
  MonitoringBrazilianContext,
  MonitoringMatchDetails,
  MonitoringMatchedChapter,
  MonitoringMatchedClaim,
  MonitoringVersionComparison,
} from "@/db/schema/scientific";
import { classifyBrazilianNationalStage } from "./brazilian-discovery-service";
import type {
  ComparisonAvailability,
  MonitoringDocumentType,
  MonitoringEvidenceTier,
  MonitoringImpactLevel,
  MonitoringMatchConfidence,
  MonitoringNationalStage,
  SourceScope,
  SourceVerificationStatus,
} from "./constants";
import type { DiscoveredPublication } from "./discovery-service";
import {
  CLINICAL_TAXONOMY_CLUSTERS,
  type ClinicalTaxonomyCluster,
} from "./specialty-taxonomy";

export interface CatalogOrganizationSnapshot {
  readonly id: string;
  readonly slug: string;
  readonly acronym: string | null;
  readonly name: string;
  readonly kind: string;
  readonly scope: SourceScope;
  readonly officialUrl: string | null;
  readonly specialtyIds: readonly string[];
}

export interface CatalogSpecialtySnapshot {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
}

export interface CatalogSourceSnapshot {
  readonly id: string;
  readonly organizationId: string | null;
  readonly title: string;
  readonly institution: string;
  readonly scope: SourceScope;
  readonly sourceType: string;
  readonly evidenceCategory: string | null;
  readonly publicationYear: number;
  readonly publishedDate: string | null;
  readonly lastUpdatedDate: string | null;
  readonly versionLabel: string | null;
  readonly doi: string | null;
  readonly pmid: string | null;
  readonly nctId: string | null;
  readonly url: string | null;
  readonly verificationStatus: SourceVerificationStatus;
  readonly supersededBySourceId: string | null;
  readonly isActive: boolean;
  readonly linkedDiseaseIds: readonly string[];
  readonly linkedClaimIds: readonly string[];
}

export interface CatalogDiseaseSnapshot {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly specialtyId: string;
  readonly specialtySlug: string;
  readonly specialtyName: string;
  readonly editorialStatus: string;
  readonly hasPublishedSnapshot: boolean;
}

export interface CatalogClaimSnapshot {
  readonly id: string;
  readonly diseaseId: string;
  readonly diseaseName: string;
  readonly specialtyId: string;
  readonly statementText: string;
  readonly recommendationSummary: string | null;
  readonly linkedSourceIds: readonly string[];
}

export interface CatalogBrazilianAssessmentSnapshot {
  readonly id: string;
  readonly diseaseId: string | null;
  readonly claimId: string | null;
  readonly alignmentStatus: string;
  readonly internationalEvidenceNote: string | null;
  readonly internationalRecommendationNote: string | null;
  readonly brazilianSocietyNote: string | null;
  readonly msProtocolNote: string | null;
  readonly anvisaRegulatoryStatus: string | null;
  readonly susIncorporationStatus: string | null;
  readonly susAvailabilityNote: string | null;
  readonly divergenceSummary: string | null;
  readonly nationalSourceId: string | null;
}

export interface MonitoringCatalogSnapshot {
  readonly organizations: readonly CatalogOrganizationSnapshot[];
  readonly specialties: readonly CatalogSpecialtySnapshot[];
  readonly sources: readonly CatalogSourceSnapshot[];
  readonly diseases: readonly CatalogDiseaseSnapshot[];
  readonly claims: readonly CatalogClaimSnapshot[];
  readonly brazilianAssessments: readonly CatalogBrazilianAssessmentSnapshot[];
  readonly activeMedicationNames?: readonly string[];
}

export interface MonitoringAnalysisCandidate {
  readonly publication: DiscoveredPublication;
  readonly dedupKey: string;
  readonly alreadyRegisteredSourceId: string | null;
  readonly documentType: MonitoringDocumentType;
  readonly evidenceTier: MonitoringEvidenceTier;
  readonly matchConfidence: MonitoringMatchConfidence;
  readonly nationalStage: MonitoringNationalStage | null;
  readonly pharmacologyImpact: boolean;
  readonly eventType: string;
  readonly impactLevel: MonitoringImpactLevel;
  readonly organizationId: string | null;
  readonly specialtyId: string | null;
  readonly previousSourceId: string | null;
  readonly impactedDiseaseIds: readonly string[];
  readonly impactedClaimIds: readonly string[];
  readonly comparisonAvailability: ComparisonAvailability;
  readonly alertTitle: string;
  readonly alertSummary: string;
  readonly matchDetails: MonitoringMatchDetails;
  readonly shouldCreateAlert: boolean;
  readonly skipReason?: string;
}

export interface DetectedTaxonomyHit {
  readonly cluster: ClinicalTaxonomyCluster;
  readonly matchedCoreTerm: string;
  readonly matchedInterventions: readonly string[];
}

const STOPWORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "into", "over", "after",
  "under", "about", "among", "between", "their", "using", "based", "clinical",
  "practice", "medical", "medicine", "health", "care", "disease", "diseases",
  "patient", "patients", "management", "treatment", "therapy", "diagnosis",
  "adult", "adults", "study", "trial", "review", "report", "guideline",
  "guidelines", "update", "consensus", "statement", "recommendation",
  "recommendations", "protocol", "brazilian", "brasil", "brasileira",
  "diretriz", "diretrizes", "tratamento", "manejo", "diagnostico", "clinica",
  "clinico", "paciente", "pacientes", "adulto", "adultos", "doenca", "doencas",
  "para", "com", "sem", "uma", "por", "dos", "das", "nos", "nas", "sobre",
  "pelo", "pela", "mais", "entre", "apos", "como", "uso", "terapia", "agudo",
  "aguda", "cronico", "cronica", "grave", "inicial", "novo", "nova", "atualizacao",
  "society", "association", "college", "american", "european", "international",
  "global", "national", "world", "ministry", "ministerio", "saude", "sociedade",
  "hospital", "primary", "acute", "chronic", "severe", "risk", "outcomes",
]);

const PHARMACOLOGY_SAFETY_REGEX =
  /\b(?:bula|farmacovigilancia|vigimed|anvisa|contraindicac|contraindication|box warning|black box|drug interaction|interacao medicamentosa|adverse drug|reacao adversa|posologia|dosage|dosing|restricao de uso|suspensao de medicamento|recolhimento|drug safety|deprescribing|beers criteria|rename)\b/i;

export function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "")
    .replace(/\/+$/, "");
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizePmid(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length > 0 ? digits : null;
}

export function normalizeUrlForDedup(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${host}${pathname}`.toLowerCase();
  } catch {
    return null;
  }
}

export function normalizeTitleForDedup(raw: string): string {
  return stripAccents(raw)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeSignificantWords(raw: string): Set<string> {
  const norm = normalizeTitleForDedup(raw);
  const words = norm.split(" ").filter((w) => w.length >= 4 && !STOPWORDS.has(w));
  return new Set(words);
}

function containsTermWithBoundaries(normalizedText: string, term: string): boolean {
  const cleanTerm = stripAccents(term).toLowerCase().trim();
  if (!cleanTerm) return false;
  const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rx = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
  return rx.test(normalizedText);
}

/**
 * Detecta clusters clinicos da taxonomia das 29 especialidades aplicando
 * rigorosamente os termos de exclusao/desambiguacao de cada cluster.
 */
export function detectTaxonomyClusters(text: string): readonly DetectedTaxonomyHit[] {
  const normalized = ` ${stripAccents(text).toLowerCase()} `;
  const hits: DetectedTaxonomyHit[] = [];

  for (const cluster of CLINICAL_TAXONOMY_CLUSTERS) {
    // 1. Termos de exclusao bloqueiam falsos positivos (ex.: "respiratory depression" != depressao maior)
    const excluded = cluster.excludeTerms.some((ex) =>
      containsTermWithBoundaries(normalized, ex),
    );
    if (excluded) continue;

    let matchedCoreTerm: string | null = null;
    for (const term of cluster.coreTerms) {
      if (containsTermWithBoundaries(normalized, term)) {
        matchedCoreTerm = term;
        break;
      }
    }
    if (!matchedCoreTerm) continue;

    const matchedInterventions = cluster.interventionDrugTerms.filter((t) =>
      containsTermWithBoundaries(normalized, t),
    );

    hits.push({
      cluster,
      matchedCoreTerm,
      matchedInterventions,
    });
  }

  return hits;
}

export function buildMonitoringDedupKey(pub: DiscoveredPublication): string {
  if (pub.officialDocumentId && pub.provider === "anvisa_dados_abertos") {
    return `disc:anvisa:${pub.officialDocumentId.slice(0, 140)}`;
  }
  const doi = normalizeDoi(pub.doi);
  if (doi) return `disc:doi:${doi}`;
  const pmid = normalizePmid(pub.pmid);
  if (pmid) return `disc:pmid:${pmid}`;
  if (pub.nctId) return `disc:nct:${pub.nctId.trim().toUpperCase()}`;
  const normUrl = normalizeUrlForDedup(pub.url);
  if (normUrl) return `disc:url:${normUrl.slice(0, 140)}`;
  const normTitle = normalizeTitleForDedup(pub.title).slice(0, 110);
  const yearSuffix = pub.publicationYear ? `:${pub.publicationYear}` : "";
  return `disc:title:${normTitle}${yearSuffix}`;
}

export function deduplicateDiscoveredPublications(
  publications: readonly DiscoveredPublication[],
): {
  readonly unique: readonly DiscoveredPublication[];
  readonly duplicateCount: number;
} {
  const seenKeys = new Set<string>();
  const seenDois = new Set<string>();
  const seenPmids = new Set<string>();
  const seenUrls = new Set<string>();
  const seenTitleYears = new Set<string>();
  const unique: DiscoveredPublication[] = [];
  let duplicateCount = 0;

  for (const pub of publications) {
    const key = buildMonitoringDedupKey(pub);
    const doi = normalizeDoi(pub.doi);
    const pmid = normalizePmid(pub.pmid);
    const url =
      pub.provider === "anvisa_dados_abertos"
        ? null
        : normalizeUrlForDedup(pub.url);
    const titleYear = `${normalizeTitleForDedup(pub.title)}::${pub.publicationYear ?? ""}`;

    const isDup =
      seenKeys.has(key) ||
      (doi !== null && seenDois.has(doi)) ||
      (pmid !== null && seenPmids.has(pmid)) ||
      (url !== null && seenUrls.has(url)) ||
      seenTitleYears.has(titleYear);

    if (isDup) {
      duplicateCount += 1;
      continue;
    }

    seenKeys.add(key);
    if (doi) seenDois.add(doi);
    if (pmid) seenPmids.add(pmid);
    if (url) seenUrls.add(url);
    seenTitleYears.add(titleYear);
    unique.push(pub);
  }

  return { unique, duplicateCount };
}

export function findExactExistingSource(
  pub: DiscoveredPublication,
  existingSources: readonly CatalogSourceSnapshot[],
): CatalogSourceSnapshot | null {
  const pubDoi = normalizeDoi(pub.doi);
  const pubPmid = normalizePmid(pub.pmid);
  const pubUrl = normalizeUrlForDedup(pub.url);
  const pubTitle = normalizeTitleForDedup(pub.title);

  for (const src of existingSources) {
    if (pubDoi && normalizeDoi(src.doi) === pubDoi) return src;
    if (pubPmid && normalizePmid(src.pmid) === pubPmid) return src;
    if (pub.nctId && src.nctId && src.nctId.toUpperCase() === pub.nctId.toUpperCase()) {
      return src;
    }
    if (
      pub.provider !== "anvisa_dados_abertos" &&
      pubUrl &&
      normalizeUrlForDedup(src.url) === pubUrl
    ) {
      return src;
    }
    if (
      pubTitle.length >= 20 &&
      normalizeTitleForDedup(src.title) === pubTitle &&
      (!pub.publicationYear || pub.publicationYear === src.publicationYear)
    ) {
      return src;
    }
  }
  return null;
}

export function classifyDiscoveredDocumentType(
  pub: DiscoveredPublication,
  hasPreviousSource: boolean,
): {
  readonly documentType: MonitoringDocumentType;
  readonly evidenceTier: MonitoringEvidenceTier;
  readonly eventType: string;
} {
  const titleLower = stripAccents(pub.title).toLowerCase();
  const typesLower = (pub.publicationTypes ?? []).map((t) => t.toLowerCase()).join(" ");
  const journalLower = stripAccents(pub.journalOrInstitution ?? "").toLowerCase();
  const combined = `${titleLower} ${typesLower} ${journalLower}`;

  if (pub.isRetractedFlag || /\bretract(?:ed|ion)\b/.test(combined)) {
    return {
      documentType: "retraction",
      evidenceTier: "official_protocol_regulatory",
      eventType: "retraction",
    };
  }
  if (pub.isExpressionOfConcernFlag || /\bexpression of concern\b/.test(combined)) {
    return {
      documentType: "expression_of_concern",
      evidenceTier: "official_protocol_regulatory",
      eventType: "expression_of_concern",
    };
  }
  if (pub.isCorrectionFlag || /\b(?:erratum|corrigendum|correction)\b/.test(combined)) {
    return {
      documentType: "erratum",
      evidenceTier: "official_protocol_regulatory",
      eventType: "erratum",
    };
  }
  if (
    pub.provider === "anvisa_dados_abertos" ||
    /\b(?:anvisa|fda safety|ema safety|black box|box warning|alerta sanitario|farmacovigilancia|vigimed|safety communication|recalled)\b/.test(
      combined,
    )
  ) {
    return {
      documentType: "regulatory_change",
      evidenceTier: "official_protocol_regulatory",
      eventType: "anvisa_safety_alert",
    };
  }
  if (
    pub.provider === "conitec_portal" ||
    pub.provider === "ms_rss" ||
    /\b(?:pcdt|protocolo clinico e diretrizes terapeuticas|conitec|ministerio da saude|rename)\b/.test(
      combined,
    )
  ) {
    return {
      documentType: "brazilian_protocol_update",
      evidenceTier: "official_protocol_regulatory",
      eventType: pub.provider === "conitec_portal" ? "conitec_decision" : "new_pcdt",
    };
  }
  if (/\b(?:superseded|withdrawn|archived guideline|descontinuad)\b/.test(combined)) {
    return {
      documentType: "superseded_document",
      evidenceTier: "official_protocol_regulatory",
      eventType: "source_superseded",
    };
  }

  // Preprint NUNCA e classificado como diretriz ou atualizacao clinica consolidada
  if (pub.isPreprintFlag) {
    return {
      documentType: "other",
      evidenceTier: "preliminary_preprint",
      eventType: "preprint_detected",
    };
  }

  // Estudos observacionais, diagnosticos, epidemiologicos, revisoes, comentarios ou estudos
  // que apenas CITAM/COMPARAM/COMENTAM diretrizes NAO devem ser promovidos a 'new_guideline'/'guideline_update'
  const isNonGuidelineStudyOrCommentary =
    /\b(?:retrospective|cohort study|single-cent(?:re|er)|multicent(?:re|er) .* study|cross-sectional|case report|case series|bibliometric|adherence|compliance with .* guideline|guideline concordance|concordance with .* guideline|across guideline definitions|prediction|machine learning|large language models?|comparative evaluation|nationwide cohort|real-world|according to (?:the )?(?:[a-z0-9\-/]+\s+){0,5}guideline|guideline-based|guideline-directed|guideline-concordant|guideline-recommended|guideline highlights|guideline perspectives|comparison of .* (?:guidelines?|protocols?)|comparative analysis of .* (?:guidelines?|protocols?)|differences between .* guidelines?|life cycle of guideline|guideline development|guideline implementation|guideline appraisal|quality of .* guidelines?|after the .* guideline|impact (?:and implications )?of .* guideline|following .* guideline|response to request for modification|letter to the editor|commentary on|methodological limitations|improving awareness|critical review|revisiting the|what is new in|reframing the|from evidence to action|diagnostic accuracy|sensitivity and specificity|roc curve|diagnostic performance|prevalence of|incidence of|epidemiology of|burden of disease|mortality trends|population-based)\b/.test(
      titleLower,
    );

  if (/\b(?:meta-analysis|meta analysis|metanalise)\b/.test(combined)) {
    return {
      documentType: "meta_analysis",
      evidenceTier: "systematic_review_meta",
      eventType: "meta_analysis",
    };
  }
  if (/\b(?:systematic review|revisao sistematica|cochrane)\b/.test(combined)) {
    return {
      documentType: "systematic_review",
      evidenceTier: "systematic_review_meta",
      eventType: "systematic_review",
    };
  }

  // Para periodicos brasileiros indexados (br_societies_openalex), exigir indicador formal no TITULO
  // para distinguir artigo comum de periodico vs. diretriz/consenso oficial de sociedade
  const guidelineMatchTarget =
    pub.provider === "br_societies_openalex" ? titleLower : combined;

  const isGuidelineLike =
    !isNonGuidelineStudyOrCommentary &&
    /\b(?:practice guideline|clinical practice guideline|guideline|guidelines|diretriz|diretrizes|consensus|consenso|posicionamento oficial|position statement|standards of care|global strategy|focused update|official .* statement|preferred practice pattern)\b/.test(
      guidelineMatchTarget,
    );

  if (isGuidelineLike) {
    if (
      hasPreviousSource ||
      /\b(?:update|updated|atualizacao|revision|revised|edition|report 20\d{2})\b/.test(
        titleLower,
      )
    ) {
      return {
        documentType: "guideline_update",
        evidenceTier: "guideline_consensus",
        eventType: "guideline_update",
      };
    }
    return {
      documentType: "new_guideline",
      evidenceTier: "guideline_consensus",
      eventType: "new_guideline",
    };
  }

  if (hasPreviousSource && /\b(?:version|versao|edition|edicao|v\d)\b/.test(titleLower)) {
    return {
      documentType: "new_version",
      evidenceTier: "guideline_consensus",
      eventType: "new_version",
    };
  }

  if (
    pub.provider === "clinicaltrials" ||
    /\b(?:randomized controlled trial|randomised controlled trial|clinical trial|phase 3|phase iii|ensaio clinico)\b/.test(
      combined,
    )
  ) {
    return {
      documentType: "clinical_trial",
      evidenceTier: "randomized_trial",
      eventType: "clinical_trial",
    };
  }

  if (isNonGuidelineStudyOrCommentary) {
    return {
      documentType: "other",
      evidenceTier: "observational_study",
      eventType: "literature_signal",
    };
  }

  return {
    documentType: "other",
    evidenceTier: "other",
    eventType: "literature_signal",
  };
}

function matchOrganization(
  pub: DiscoveredPublication,
  organizations: readonly CatalogOrganizationSnapshot[],
): { readonly org: CatalogOrganizationSnapshot; readonly reason: string } | null {
  const haystack = stripAccents(
    `${pub.title} ${pub.journalOrInstitution ?? ""}`,
  ).toLowerCase();
  const pubHost = normalizeUrlForDedup(pub.url)?.split("/")[0] ?? null;

  let best: { org: CatalogOrganizationSnapshot; reason: string; score: number } | null = null;

  for (const org of organizations) {
    // Indexadores bibliograficos nao sao organizacoes emissoras de diretrizes
    if (org.kind === "database_index") continue;
    let score = 0;
    let reason = "";

    const orgHost = normalizeUrlForDedup(org.officialUrl)?.split("/")[0] ?? null;
    if (pubHost && orgHost && pubHost === orgHost) {
      // Evita que www.gov.br iguale qualquer orgao federal; checa tambem slug/sigla para gov.br
      if (pubHost !== "gov.br" || haystack.includes(stripAccents(org.acronym ?? org.name).toLowerCase())) {
        score = 100;
        reason = `Domínio oficial correspondente (${orgHost}).`;
      }
    }

    const normName = stripAccents(org.name).toLowerCase();
    if (score < 90 && normName.length >= 8 && haystack.includes(normName)) {
      score = 90;
      reason = `Nome oficial da organização identificado nos metadados (${org.name}).`;
    }

    if (score < 80 && org.acronym && org.acronym.trim().length >= 3) {
      const cleanAcr = stripAccents(org.acronym.trim()).toLowerCase();
      if (cleanAcr === "cap" && /\bpneumonia\b/i.test(pub.title)) {
        continue;
      }
      if (cleanAcr === "ms" && pub.provider !== "ms_rss" && pub.provider !== "conitec_portal") {
        continue;
      }
      const inTitle = containsTermWithBoundaries(
        stripAccents(pub.title).toLowerCase(),
        cleanAcr,
      );
      const inJournal = containsTermWithBoundaries(
        stripAccents(pub.journalOrInstitution ?? "").toLowerCase(),
        cleanAcr,
      );
      if (inTitle || inJournal) {
        score = inTitle ? 82 : 74;
        reason = `Sigla oficial (${org.acronym}) identificada em ${inTitle ? "título" : "periódico/instituição"}.`;
      }
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { org, reason, score };
    }
  }

  return best ? { org: best.org, reason: best.reason } : null;
}

/**
 * Relaciona fonte anterior SOMENTE quando o documento descoberto e efetivamente
 * diretriz, protocolo oficial, nova versao, retratacao, errata ou expressao de preocupacao —
 * nunca tratando estudo observacional isolado como "nova versao de diretriz".
 */
function findPreviousSourceCandidate(
  pub: DiscoveredPublication,
  prelimDocType: MonitoringDocumentType,
  matchedOrg: CatalogOrganizationSnapshot | null,
  pubHits: readonly DetectedTaxonomyHit[],
  existingSources: readonly CatalogSourceSnapshot[],
  exactExisting: CatalogSourceSnapshot | null,
): { readonly source: CatalogSourceSnapshot; readonly reason: string; readonly isDirect: boolean } | null {
  if (exactExisting) {
    if (pub.isRetractedFlag || pub.isCorrectionFlag || pub.isExpressionOfConcernFlag) {
      return {
        source: exactExisting,
        reason: "Correspondência exata por identificador (DOI/PMID/URL) com fonte já cadastrada.",
        isDirect: true,
      };
    }
    return null;
  }

  const eligibleForSupersession =
    prelimDocType === "guideline_update" ||
    prelimDocType === "new_guideline" ||
    prelimDocType === "new_version" ||
    prelimDocType === "brazilian_protocol_update" ||
    prelimDocType === "superseded_document" ||
    prelimDocType === "retraction" ||
    prelimDocType === "erratum" ||
    prelimDocType === "expression_of_concern";

  if (!eligibleForSupersession) {
    return null;
  }

  const pubTokens = tokenizeSignificantWords(pub.title);
  const pubClusterIds = new Set(pubHits.map((h) => h.cluster.id));

  let best: {
    source: CatalogSourceSnapshot;
    reason: string;
    score: number;
    isDirect: boolean;
  } | null = null;

  for (const src of existingSources) {
    if (src.verificationStatus === "superseded" && src.supersededBySourceId) {
      continue;
    }

    const sameOrg =
      (matchedOrg && src.organizationId === matchedOrg.id) ||
      (matchedOrg?.acronym &&
        containsTermWithBoundaries(
          stripAccents(src.institution).toLowerCase(),
          matchedOrg.acronym,
        ));

    const srcHits = detectTaxonomyClusters(`${src.title} ${src.institution}`);
    const sharedClusters = srcHits.filter((h) => pubClusterIds.has(h.cluster.id));

    const srcTokens = tokenizeSignificantWords(src.title);
    let sharedWords = 0;
    for (const w of pubTokens) {
      if (srcTokens.has(w)) sharedWords += 1;
    }

    const isNewerYear =
      pub.publicationYear !== null && pub.publicationYear > src.publicationYear;

    // Se a fonte cadastrada pertence a algum cluster clinico, EXIGE compartilhamento de cluster
    // (impede que diretriz de Tuberculose da ATS/IDSA ou Prostata da ASCO cruzem com PAC ou Mama!)
    const clusterCompatible =
      srcHits.length > 0 ? sharedClusters.length > 0 : sharedWords >= 3;

    if (sameOrg && clusterCompatible) {
      const score = 70 + sharedClusters.length * 20 + sharedWords * 5 + (isNewerYear ? 15 : 0);
      const reason = `Mesma organização (${src.institution}) e tema clínico compatível${isNewerYear ? ` (${src.publicationYear} → ${pub.publicationYear})` : ""}.`;
      if (!best || score > best.score) {
        best = { source: src, reason, score, isDirect: true };
      }
    } else if (sharedClusters.length > 0 && sharedWords >= 3 && isNewerYear) {
      const score = 50 + sharedClusters.length * 15 + sharedWords * 4;
      const reason = `Sobreposição temática forte (${sharedClusters.map((c) => c.cluster.label).join(", ")}) com edição mais recente (${src.publicationYear} → ${pub.publicationYear}).`;
      if (!best || score > best.score) {
        best = { source: src, reason, score, isDirect: false };
      }
    }
  }

  return best
    ? { source: best.source, reason: best.reason, isDirect: best.isDirect }
    : null;
}

export function buildVersionComparison(
  pub: DiscoveredPublication,
  previousSource: CatalogSourceSnapshot | null,
): MonitoringVersionComparison {
  const availability: ComparisonAvailability = pub.hasFullTextAvailable
    ? "full_text_available"
    : pub.url || pub.doi || pub.pmid
      ? "metadata_only"
      : "inaccessible";

  const metadataDiffs: { field: string; previous: string | null; current: string | null }[] = [];

  if (previousSource) {
    if (normalizeTitleForDedup(previousSource.title) !== normalizeTitleForDedup(pub.title)) {
      metadataDiffs.push({
        field: "Título",
        previous: previousSource.title,
        current: pub.title,
      });
    }
    if (pub.publicationYear && pub.publicationYear !== previousSource.publicationYear) {
      metadataDiffs.push({
        field: "Ano de publicação",
        previous: String(previousSource.publicationYear),
        current: String(pub.publicationYear),
      });
    }
    if (pub.versionLabel && pub.versionLabel !== previousSource.versionLabel) {
      metadataDiffs.push({
        field: "Versão",
        previous: previousSource.versionLabel ?? "Não especificada",
        current: pub.versionLabel,
      });
    }
    if (pub.publishedDate && pub.publishedDate !== previousSource.publishedDate) {
      metadataDiffs.push({
        field: "Data de publicação",
        previous: previousSource.publishedDate,
        current: pub.publishedDate,
      });
    }
    if (pub.updatedDate && pub.updatedDate !== previousSource.lastUpdatedDate) {
      metadataDiffs.push({
        field: "Data de atualização (registro externo)",
        previous: previousSource.lastUpdatedDate,
        current: pub.updatedDate,
      });
    }
    if (normalizeDoi(pub.doi) !== normalizeDoi(previousSource.doi) && pub.doi) {
      metadataDiffs.push({
        field: "DOI",
        previous: previousSource.doi,
        current: pub.doi,
      });
    }
    if (normalizePmid(pub.pmid) !== normalizePmid(previousSource.pmid) && pub.pmid) {
      metadataDiffs.push({
        field: "PMID",
        previous: previousSource.pmid,
        current: pub.pmid,
      });
    }
  }

  const limitationNote =
    availability === "full_text_available"
      ? "Metadados comparados automaticamente; texto integral aberto identificado na fonte externa — diferenças clínicas específicas exigem leitura e conferência humana."
      : availability === "metadata_only"
        ? "Apenas metadados bibliográficos disponíveis nesta coleta automática. Não é possível afirmar alteração de conduta clínica sem inspeção humana do documento integral."
        : "Documento sem URL ou identificador acessível para comparação documental automática.";

  const automatedInterpretation = previousSource
    ? metadataDiffs.length > 0
      ? `Foram identificadas ${metadataDiffs.length} diferença(s) de metadados em relação à fonte anterior "${previousSource.title}" (${previousSource.publicationYear}). Alteração de título ou ano não comprova mudança clínica sem revisão do texto.`
      : `Mesmos metadados bibliográficos principais em relação à fonte "${previousSource.title}".`
    : "Nenhuma versão anterior direta identificada no catálogo atual; requer triagem para definir se inaugura nova linha de referência.";

  return {
    availability,
    previousSourceId: previousSource?.id ?? null,
    previousSourceTitle: previousSource?.title ?? null,
    previousVersionLabel: previousSource?.versionLabel ?? null,
    previousPublicationYear: previousSource?.publicationYear ?? null,
    newVersionLabel: pub.versionLabel ?? null,
    newPublicationYear: pub.publicationYear ?? null,
    metadataDiffs,
    limitationNote,
    automatedInterpretation,
  };
}

export function buildBrazilianMonitoringContext(
  pub: DiscoveredPublication,
  matchedOrg: CatalogOrganizationSnapshot | null,
  documentType: MonitoringDocumentType,
  impactedDiseaseIds: readonly string[],
  impactedClaimIds: readonly string[],
  catalog: MonitoringCatalogSnapshot,
): MonitoringBrazilianContext {
  const isBrazilianProvider =
    pub.provider === "conitec_portal" ||
    pub.provider === "ms_rss" ||
    pub.provider === "anvisa_dados_abertos" ||
    pub.provider === "br_societies_openalex";

  const scope: MonitoringBrazilianContext["scope"] =
    isBrazilianProvider ||
    documentType === "brazilian_protocol_update" ||
    matchedOrg?.scope === "national_br" ||
    /\b(?:brasil|brazil|brazilian|sus|conitec|anvisa|pcdt|sbpt|sbc|sbd|febrasgo|amb|arq bras cardiol|j bras pneumol)\b/i.test(
      `${pub.title} ${pub.journalOrInstitution ?? ""}`,
    )
      ? "national_br"
      : matchedOrg?.scope === "global"
        ? "global"
        : "international";

  const diseaseSet = new Set(impactedDiseaseIds);
  const claimSet = new Set(impactedClaimIds);

  const relevantAssessments = catalog.brazilianAssessments.filter(
    (a) =>
      (a.claimId && claimSet.has(a.claimId)) ||
      (a.diseaseId && diseaseSet.has(a.diseaseId)),
  );

  const uniq = (items: (string | null | undefined)[]): string[] =>
    Array.from(
      new Set(
        items
          .map((s) => s?.trim())
          .filter((s): s is string => Boolean(s && s.length > 0)),
      ),
    ).slice(0, 5);

  const brazilianGuidelineNotes = uniq(
    relevantAssessments.map((a) => a.brazilianSocietyNote),
  );
  const pcdtNotes = uniq(relevantAssessments.map((a) => a.msProtocolNote));
  const anvisaNotes = uniq(
    relevantAssessments.map((a) => a.anvisaRegulatoryStatus),
  );
  const susIncorporationNotes = uniq(
    relevantAssessments.map((a) => a.susIncorporationStatus),
  );
  const susAvailabilityNotes = uniq(
    relevantAssessments.map((a) => a.susAvailabilityNote),
  );
  const conitecNotes = uniq(
    catalog.sources
      .filter(
        (s) =>
          s.scope === "national_br" &&
          s.isActive &&
          s.verificationStatus !== "superseded" &&
          s.linkedDiseaseIds.some((id) => diseaseSet.has(id)) &&
          /conitec|pcdt|ministério da saúde|ministerio da saude/i.test(
            `${s.institution} ${s.title}`,
          ),
      )
      .map((s) => `${s.institution}: ${s.title} (${s.publicationYear})`),
  );

  const hasDivergence = relevantAssessments.some(
    (a) => a.alignmentStatus === "divergent",
  );
  const hasRegulatoryPending = relevantAssessments.some(
    (a) => a.alignmentStatus === "regulatory_pending_verification",
  );
  const hasNationalPending = relevantAssessments.some(
    (a) =>
      a.alignmentStatus === "under_national_evaluation" ||
      a.alignmentStatus === "outdated_national_document" ||
      a.alignmentStatus === "sus_incorporation_unidentified",
  );

  let statusClassification: MonitoringBrazilianContext["statusClassification"] =
    "unassessed";

  if (scope === "national_br") {
    statusClassification = "national_document_updated";
  } else if (hasDivergence) {
    statusClassification = "national_divergence_identified";
  } else if (hasRegulatoryPending) {
    statusClassification = "regulatory_pending";
  } else if (hasNationalPending) {
    statusClassification = "national_evaluation_pending";
  } else if (pcdtNotes.length > 0 || conitecNotes.length > 0 || brazilianGuidelineNotes.length > 0) {
    statusClassification = "international_updated_national_active";
  }

  return {
    scope,
    internationalEvidenceNote:
      scope !== "national_br"
        ? `Publicação externa (${pub.provider.toUpperCase()}): ${pub.title}${pub.publicationYear ? ` (${pub.publicationYear})` : ""}.`
        : null,
    internationalGuidelineNote:
      scope !== "national_br" &&
      (documentType === "guideline_update" || documentType === "new_guideline")
        ? `Diretriz internacional identificada (${matchedOrg?.acronym ?? pub.journalOrInstitution ?? "organização externa"}). Não substitui automaticamente protocolos brasileiros.`
        : null,
    brazilianGuidelineNotes,
    pcdtNotes,
    conitecNotes,
    anvisaNotes,
    susIncorporationNotes,
    susAvailabilityNotes,
    statusClassification,
    separationDisclaimer:
      "Diretriz internacional atualizada não altera automaticamente PCDT/CONITEC nem avaliações brasileiras. Registro ANVISA não implica incorporação ao SUS, consulta pública/relatório preliminar não é decisão final, e incorporação formal não implica disponibilidade imediata local.",
  };
}

export function classifyMonitoringImpact(params: {
  readonly documentType: MonitoringDocumentType;
  readonly evidenceTier: MonitoringEvidenceTier;
  readonly matchConfidence: MonitoringMatchConfidence;
  readonly nationalStage: MonitoringNationalStage | null;
  readonly isPreprint: boolean;
  readonly isDatasetMetadataSignalOnly?: boolean;
  readonly hasPreviousSource: boolean;
  readonly matchedChapters: readonly MonitoringMatchedChapter[];
  readonly matchedClaims: readonly MonitoringMatchedClaim[];
}): { readonly level: MonitoringImpactLevel; readonly reasons: readonly string[] } {
  const {
    documentType,
    evidenceTier,
    matchConfidence,
    nationalStage,
    isPreprint,
    isDatasetMetadataSignalOnly = false,
    hasPreviousSource,
    matchedChapters,
    matchedClaims,
  } = params;
  const reasons: string[] = [];
  const hasPublishedTarget = matchedChapters.some((c) => c.hasPublishedSnapshot);

  if (documentType === "retraction") {
    reasons.push("Retratação bibliográfica identificada na fonte externa.");
    if (
      (matchConfidence === "direct_match" || matchConfidence === "strong_clinical_match") &&
      (matchedClaims.length > 0 || hasPreviousSource)
    ) {
      reasons.push(
        `Vínculo direto/forte com ${matchedChapters.length} capítulo(s) e ${matchedClaims.length} claim(s) cadastrada(s).`,
      );
      return { level: "critical", reasons };
    }
    reasons.push(
      "Retratação sem vínculo direto confirmado a recomendação vigente na CLINBASE (não invalida capítulo automaticamente).",
    );
    return { level: "moderate", reasons };
  }

  if (documentType === "expression_of_concern") {
    reasons.push("Expressão editorial de preocupação detectada.");
    return {
      level: matchedClaims.length > 0 && hasPreviousSource ? "critical" : "high",
      reasons,
    };
  }

  if (documentType === "regulatory_change") {
    if (isDatasetMetadataSignalOnly) {
      reasons.push(
        `Sinal de atualização de metadados HTTP (Last-Modified/ETag/Content-Length) no dataset aberto ANVISA (${nationalStage ?? "regulatório"}).`,
      );
      reasons.push(
        "Mudança de metadado de arquivo não comprova alteração clínica relevante sem diff estruturado ou verificação humana.",
      );
      return {
        level:
          (nationalStage === "anvisa_restriction" ||
            nationalStage === "anvisa_pharmacovigilance") &&
          matchedChapters.length > 0
            ? "moderate"
            : "low",
        reasons,
      };
    }
    reasons.push(
      `Alteração regulatória/farmacovigilância (${nationalStage ?? "regulatório"}).`,
    );
    if (
      nationalStage === "anvisa_restriction" ||
      nationalStage === "anvisa_pharmacovigilance"
    ) {
      return {
        level: matchedChapters.length > 0 ? "critical" : "high",
        reasons,
      };
    }
    return {
      level: matchedChapters.length > 0 ? "high" : "moderate",
      reasons,
    };
  }

  if (isPreprint || evidenceTier === "preliminary_preprint") {
    reasons.push(
      "Preprint (não revisado por pares); mantido em baixa prioridade informativa.",
    );
    return {
      level: matchedChapters.length > 0 ? "low" : "informative",
      reasons,
    };
  }

  // Consulta publica / relatorio preliminar CONITEC: moderado (nao e decisao final!)
  if (
    nationalStage === "public_consultation" ||
    nationalStage === "preliminary_report"
  ) {
    reasons.push(
      `Estágio nacional preliminar (${nationalStage}): acompanhar prazo, mas NÃO representa incorporação ou protocolo definitivo.`,
    );
    return { level: "moderate", reasons };
  }

  if (
    documentType === "guideline_update" ||
    documentType === "new_guideline" ||
    documentType === "brazilian_protocol_update" ||
    documentType === "superseded_document"
  ) {
    reasons.push(`Hierarquia '${evidenceTier}' (${documentType}).`);
    if (hasPreviousSource) {
      reasons.push("Relacionado diretamente a uma fonte já cadastrada na CLINBASE.");
    }
    if (
      matchedChapters.length > 0 &&
      (matchConfidence === "direct_match" ||
        matchConfidence === "strong_clinical_match" ||
        matchConfidence === "probable_clinical_match")
    ) {
      reasons.push(
        `Correspondência (${matchConfidence}) com ${matchedChapters.length} capítulo(s)${hasPublishedTarget ? " (incluindo capítulo publicado)" : ""} e ${matchedClaims.length} claim(s) específica(s).`,
      );
      return { level: "high", reasons };
    }
    return { level: "moderate", reasons };
  }

  if (documentType === "erratum" || documentType === "new_version") {
    reasons.push(`Documento classificado como '${documentType}'.`);
    if (hasPreviousSource || matchedClaims.length > 0) {
      reasons.push("Pode afetar detalhes de recomendações ou referências vinculadas.");
      return { level: "moderate", reasons };
    }
    return { level: "low", reasons };
  }

  if (
    documentType === "meta_analysis" ||
    documentType === "systematic_review" ||
    documentType === "clinical_trial"
  ) {
    reasons.push(
      `Evidência primária/síntese (${evidenceTier}); não equivale automaticamente a atualização de diretriz.`,
    );
    if (matchedChapters.length > 0 && matchedClaims.length > 0) {
      reasons.push(
        `Sobreposição específica com ${matchedClaims.length} claim(s) em ${matchedChapters.length} capítulo(s).`,
      );
      return { level: "moderate", reasons };
    }
    return { level: matchedChapters.length > 0 ? "low" : "informative", reasons };
  }

  reasons.push(
    `Publicação científica (${evidenceTier}) sem indício de substituição de diretriz.`,
  );
  return {
    level: matchedChapters.length > 0 ? "low" : "informative",
    reasons,
  };
}

function resolveNationalStage(
  pub: DiscoveredPublication,
  documentType: MonitoringDocumentType,
): MonitoringNationalStage | null {
  if (pub.nationalStageHint) {
    return pub.nationalStageHint as MonitoringNationalStage;
  }
  if (pub.provider === "conitec_portal") {
    return classifyBrazilianNationalStage(pub.title, "conitec");
  }
  if (pub.provider === "ms_rss") {
    return classifyBrazilianNationalStage(pub.title, "ms");
  }
  if (pub.provider === "anvisa_dados_abertos") {
    return classifyBrazilianNationalStage(pub.title, "anvisa");
  }
  if (
    pub.provider === "br_societies_openalex" &&
    (documentType === "new_guideline" || documentType === "guideline_update")
  ) {
    return "brazilian_society_guideline";
  }
  if (
    (documentType === "new_guideline" || documentType === "guideline_update") &&
    /\b(?:brazilian guideline|diretriz brasileira|consenso brasileiro|arq bras cardiol|j bras pneumol)\b/i.test(
      `${pub.title} ${pub.journalOrInstitution ?? ""}`,
    )
  ) {
    return "brazilian_society_guideline";
  }
  if (documentType === "brazilian_protocol_update") {
    return classifyBrazilianNationalStage(pub.title, "conitec");
  }
  return null;
}

/**
 * Motor deterministico de alta precisao da Etapa 7:
 * - Taxonomia operacional das 29 especialidades (68 clusters com termos de exclusao).
 * - 5 niveis explicaveis de confianca de correspondencia (direct -> uncertain).
 * - Associacao seletiva de claims (sem vincular todas as claims de um capitulo indiscriminadamente).
 * - Hierarquia de relevancia cientifica, estagio nacional brasileiro e sinal farmacologico.
 */
export function analyzeDiscoveredPublication(
  pub: DiscoveredPublication,
  catalog: MonitoringCatalogSnapshot,
  options: { readonly restrictToSpecialtyId?: string | null } = {},
): MonitoringAnalysisCandidate {
  const dedupKey = buildMonitoringDedupKey(pub);
  const currentYear = new Date().getUTCFullYear();

  // Rejeita metadados corrompidos com datas no futuro distante (ex.: Crossref 2088/2106/2121)
  if (pub.publicationYear !== null && pub.publicationYear > currentYear + 1) {
    return {
      publication: pub,
      dedupKey,
      alreadyRegisteredSourceId: null,
      documentType: "other",
      evidenceTier: "other",
      matchConfidence: "uncertain_match",
      nationalStage: null,
      pharmacologyImpact: false,
      eventType: "literature_signal",
      impactLevel: "informative",
      organizationId: null,
      specialtyId: null,
      previousSourceId: null,
      impactedDiseaseIds: [],
      impactedClaimIds: [],
      comparisonAvailability: "metadata_only",
      alertTitle: pub.title,
      alertSummary: `Publicação rejeitada por ano bibliográfico implausível (${pub.publicationYear}).`,
      matchDetails: {},
      shouldCreateAlert: false,
      skipReason: `Ano de publicação corrompido (${pub.publicationYear}).`,
    };
  }

  const exactExisting = findExactExistingSource(pub, catalog.sources);
  const orgMatch = matchOrganization(pub, catalog.organizations);
  const pubHits = detectTaxonomyClusters(
    `${pub.title} ${pub.journalOrInstitution ?? ""}`,
  );
  const pubTokens = tokenizeSignificantWords(pub.title);

  // Classificacao preliminar antes de buscar fonte anterior (evita vincular estudo observacional como nova versao)
  const prelimClass = classifyDiscoveredDocumentType(pub, false);

  const prevSourceMatch = findPreviousSourceCandidate(
    pub,
    prelimClass.documentType,
    orgMatch?.org ?? null,
    pubHits,
    catalog.sources,
    exactExisting,
  );

  const { documentType, evidenceTier, eventType } =
    classifyDiscoveredDocumentType(pub, Boolean(prevSourceMatch));
  const nationalStage = resolveNationalStage(pub, documentType);

  // Deduplicacao exata contra fontes ja cadastradas (exceto retratacao/errata/expressao de preocupacao)
  if (
    exactExisting &&
    documentType !== "retraction" &&
    documentType !== "erratum" &&
    documentType !== "expression_of_concern"
  ) {
    return {
      publication: pub,
      dedupKey,
      alreadyRegisteredSourceId: exactExisting.id,
      documentType,
      evidenceTier,
      matchConfidence: "direct_match",
      nationalStage,
      pharmacologyImpact: false,
      eventType,
      impactLevel: "informative",
      organizationId: orgMatch?.org.id ?? exactExisting.organizationId ?? null,
      specialtyId: null,
      previousSourceId: exactExisting.id,
      impactedDiseaseIds: [],
      impactedClaimIds: [],
      comparisonAvailability: "metadata_only",
      alertTitle: pub.title,
      alertSummary: "Fonte já cadastrada no catálogo da CLINBASE (deduplicada).",
      matchDetails: {},
      shouldCreateAlert: false,
      skipReason: `Fonte já cadastrada (${exactExisting.title}, ${exactExisting.publicationYear}).`,
    };
  }

  // 1. Correspondencia com capitulos (estrutural + taxonomia com exclusoes)
  const diseaseById = new Map(catalog.diseases.map((d) => [d.id, d]));
  const matchedChaptersMap = new Map<
    string,
    {
      disease: CatalogDiseaseSnapshot;
      score: number;
      reasons: string[];
      directViaPrevSource: boolean;
      matchedClusterIds: string[];
    }
  >();

  if (prevSourceMatch) {
    for (const dId of prevSourceMatch.source.linkedDiseaseIds) {
      const disease = diseaseById.get(dId);
      if (!disease) continue;
      matchedChaptersMap.set(dId, {
        disease,
        score: 95,
        reasons: [
          `Capítulo vinculado diretamente à fonte anterior "${prevSourceMatch.source.title}" (${prevSourceMatch.source.publicationYear}).`,
        ],
        directViaPrevSource: true,
        matchedClusterIds: [],
      });
    }
  }

  const pubClusterMap = new Map(pubHits.map((h) => [h.cluster.id, h]));
  for (const disease of catalog.diseases) {
    const diseaseHits = detectTaxonomyClusters(disease.name);
    const sharedHits = diseaseHits
      .map((dh) => pubClusterMap.get(dh.cluster.id))
      .filter((h): h is DetectedTaxonomyHit => Boolean(h));

    const diseaseTokens = tokenizeSignificantWords(disease.name);
    const sharedTokens: string[] = [];
    for (const t of diseaseTokens) {
      if (pubTokens.has(t)) sharedTokens.push(t);
    }

    const orgCoversSpecialty = Boolean(
      orgMatch?.org.specialtyIds.includes(disease.specialtyId),
    );

    // Exige cluster clinico valido (apos exclusoes) OU >= 2 termos especificos do titulo da doenca
    if (sharedHits.length === 0 && sharedTokens.length < 2) {
      continue;
    }

    let score =
      sharedHits.length * 48 +
      sharedHits.reduce((acc, h) => acc + Math.min(15, h.matchedInterventions.length * 6), 0) +
      sharedTokens.length * 14 +
      (orgCoversSpecialty ? 15 : 0);

    const reasons: string[] = [];
    for (const h of sharedHits) {
      reasons.push(
        `Cluster clínico [${h.cluster.id}]: ${h.cluster.label} (termo: "${h.matchedCoreTerm}").`,
      );
      if (h.matchedInterventions.length > 0) {
        reasons.push(
          `Intervenções/fármacos coincidentes: ${h.matchedInterventions.slice(0, 4).join(", ")}.`,
        );
      }
    }
    if (sharedTokens.length > 0) {
      reasons.push(
        `Termos específicos coincidentes no título do capítulo: ${sharedTokens.join(", ")}.`,
      );
    }
    if (orgCoversSpecialty && orgMatch) {
      reasons.push(
        `Organização ${orgMatch.org.acronym ?? orgMatch.org.name} cobre a especialidade ${disease.specialtyName}.`,
      );
    }

    const existing = matchedChaptersMap.get(disease.id);
    if (existing) {
      score = Math.min(100, existing.score + 5);
      existing.score = score;
      existing.reasons.push(...reasons);
      existing.matchedClusterIds.push(...sharedHits.map((h) => h.cluster.id));
    } else if (score >= 48) {
      matchedChaptersMap.set(disease.id, {
        disease,
        score: Math.min(100, score),
        reasons,
        directViaPrevSource: false,
        matchedClusterIds: sharedHits.map((h) => h.cluster.id),
      });
    }
  }

  let matchedChapters: MonitoringMatchedChapter[] = Array.from(
    matchedChaptersMap.values(),
  )
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ disease, score, reasons }) => ({
      diseaseId: disease.id,
      slug: disease.slug,
      name: disease.name,
      specialtyId: disease.specialtyId,
      specialtyName: disease.specialtyName,
      editorialStatus: disease.editorialStatus,
      hasPublishedSnapshot: disease.hasPublishedSnapshot,
      matchScore: score,
      reasons,
    }));

  if (options.restrictToSpecialtyId) {
    matchedChapters = matchedChapters.filter(
      (c) => c.specialtyId === options.restrictToSpecialtyId,
    );
  }

  // 2. Associacao SELETIVA de claims (Seção 5.2 — SEM associar todas as claims indiscriminadamente!)
  const matchedChapterIds = new Set(matchedChapters.map((c) => c.diseaseId));
  const brStatusByClaim = new Map<string, string>();
  for (const a of catalog.brazilianAssessments) {
    if (a.claimId && !brStatusByClaim.has(a.claimId)) {
      brStatusByClaim.set(a.claimId, a.alignmentStatus);
    }
  }

  const pubAllInterventions = new Set(
    pubHits.flatMap((h) => h.matchedInterventions.map((t) => stripAccents(t).toLowerCase())),
  );
  const pubNormFull = ` ${stripAccents(`${pub.title} ${pub.journalOrInstitution ?? ""}`).toLowerCase()} `;

  const matchedClaims: MonitoringMatchedClaim[] = [];
  for (const claim of catalog.claims) {
    const linkedToPrevSource = Boolean(
      prevSourceMatch && claim.linkedSourceIds.includes(prevSourceMatch.source.id),
    );
    const inMatchedChapter = matchedChapterIds.has(claim.diseaseId);
    if (!linkedToPrevSource && !inMatchedChapter) continue;

    const claimTextNorm = ` ${stripAccents(`${claim.statementText} ${claim.recommendationSummary ?? ""}`).toLowerCase()} `;
    const claimHits = detectTaxonomyClusters(claimTextNorm);

    // Verifica sobreposicao ESPECIFICA de intervencao/farmaco/escore entre a publicacao e esta claim
    // (inclui pareamento bilingue por radical >= 8 chars, ex.: dapagliflozin <-> dapagliflozina)
    const matchesInterventionInText = (textNorm: string, term: string): boolean => {
      if (containsTermWithBoundaries(textNorm, term)) return true;
      if (term.length >= 8) {
        const stem = term.slice(0, Math.min(term.length - 1, 9));
        const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(?:^|[^a-z0-9])${escaped}[a-z]{0,4}(?:$|[^a-z0-9])`, "i").test(
          textNorm,
        );
      }
      return false;
    };

    const sharedInterventions: string[] = [];
    for (const term of pubAllInterventions) {
      if (matchesInterventionInText(claimTextNorm, term)) {
        sharedInterventions.push(term);
      }
    }
    // Tambem verifica termos de intervencao presentes nos clusters da propria claim contra o titulo da publicacao
    for (const ch of claimHits) {
      for (const term of ch.cluster.interventionDrugTerms) {
        const clean = stripAccents(term).toLowerCase();
        if (
          !sharedInterventions.includes(clean) &&
          matchesInterventionInText(claimTextNorm, clean) &&
          matchesInterventionInText(pubNormFull, clean)
        ) {
          sharedInterventions.push(clean);
        }
      }
    }

    const claimTokens = tokenizeSignificantWords(claimTextNorm);
    const specificSharedWords: string[] = [];
    for (const t of pubTokens) {
      if (claimTokens.has(t) && t.length >= 6) specificSharedWords.push(t);
    }

    const reasons: string[] = [];
    let score = 0;

    if (linkedToPrevSource && prevSourceMatch) {
      score += 80;
      reasons.push(
        `Claim vinculada diretamente à fonte anterior "${prevSourceMatch.source.title}" (${prevSourceMatch.source.publicationYear}).`,
      );
    }
    if (sharedInterventions.length > 0) {
      score += 40 + Math.min(20, sharedInterventions.length * 10);
      reasons.push(
        `Intervenção/fármaco/critério específico coincidente na claim: ${sharedInterventions.slice(0, 4).join(", ")}.`,
      );
    }
    if (specificSharedWords.length >= 2) {
      score += Math.min(24, specificSharedWords.length * 8);
      reasons.push(
        `Termos clínicos específicos coincidentes na claim: ${specificSharedWords.slice(0, 4).join(", ")}.`,
      );
    }

    // Regra anti-associacao indiscriminada:
    // - Se vinculada a fonte anterior (em diretriz/protocolo/retratacao/errata): incluir.
    // - Se houver sobreposicao especifica de intervencao/farmaco OU >= 2 termos especificos: incluir.
    // - Se for diretriz/consenso oficial (guideline_consensus / official_protocol_regulatory) cobrindo
    //   o capitulo inteiro sem fonte anterior vinculada ainda, vincular ate 3 claims mais aderentes
    //   explicitando "revisao abrangente de diretriz"; para estudos observacionais/revisoes/ensaios sem
    //   sobreposicao especifica, NAO associar todas as claims!
    const isFullGuidelineOverChapter =
      inMatchedChapter &&
      (evidenceTier === "guideline_consensus" ||
        evidenceTier === "official_protocol_regulatory") &&
      (documentType === "new_guideline" ||
        documentType === "guideline_update" ||
        documentType === "brazilian_protocol_update");

    if (score >= 40) {
      matchedClaims.push({
        claimId: claim.id,
        diseaseId: claim.diseaseId,
        diseaseName: claim.diseaseName,
        statementExcerpt:
          claim.statementText.length > 180
            ? `${claim.statementText.slice(0, 177)}...`
            : claim.statementText,
        matchScore: Math.min(100, score),
        reasons,
        brazilianAlignmentStatus: brStatusByClaim.get(claim.id) ?? null,
      });
    } else if (isFullGuidelineOverChapter && !prevSourceMatch) {
      matchedClaims.push({
        claimId: claim.id,
        diseaseId: claim.diseaseId,
        diseaseName: claim.diseaseName,
        statementExcerpt:
          claim.statementText.length > 180
            ? `${claim.statementText.slice(0, 177)}...`
            : claim.statementText,
        matchScore: 35,
        reasons: [
          `Diretriz/protocolo abrangente do capítulo "${claim.diseaseName}" — verificar se esta recomendação foi revisada no documento integral.`,
        ],
        brazilianAlignmentStatus: brStatusByClaim.get(claim.id) ?? null,
      });
    }
  }

  matchedClaims.sort((a, b) => b.matchScore - a.matchScore);
  const topClaims = matchedClaims.slice(0, prevSourceMatch ? 10 : 5);

  // 3. Confianca explicavel da correspondencia (5 niveis da Secao 5.1)
  let matchConfidence: MonitoringMatchConfidence = "uncertain_match";
  if (prevSourceMatch?.isDirect || exactExisting) {
    matchConfidence = "direct_match";
  } else if (
    matchedChapters.some((c) => c.matchScore >= 70) ||
    (matchedChapters.length > 0 && topClaims.some((cl) => cl.matchScore >= 50))
  ) {
    matchConfidence = "strong_clinical_match";
  } else if (matchedChapters.length > 0) {
    matchConfidence = "probable_clinical_match";
  } else if (pubHits.length > 0 || orgMatch) {
    matchConfidence = "weak_thematic_match";
  } else {
    matchConfidence = "uncertain_match";
  }

  // 4. Especialidades relacionadas (via capitulos, clusters ou organizacao)
  const specialtyById = new Map(catalog.specialties.map((s) => [s.id, s]));
  const specialtyBySlug = new Map(catalog.specialties.map((s) => [s.slug, s]));
  const matchedSpecialtiesMap = new Map<
    string,
    { specialtyId: string; name: string; reason: string }
  >();

  for (const ch of matchedChapters) {
    matchedSpecialtiesMap.set(ch.specialtyId, {
      specialtyId: ch.specialtyId,
      name: ch.specialtyName,
      reason: `Especialidade do capítulo relacionado (${ch.name}).`,
    });
  }
  for (const hit of pubHits) {
    const sp = specialtyBySlug.get(hit.cluster.specialtySlug);
    if (sp && !matchedSpecialtiesMap.has(sp.id)) {
      matchedSpecialtiesMap.set(sp.id, {
        specialtyId: sp.id,
        name: sp.name,
        reason: `Cluster clínico [${hit.cluster.id}]: ${hit.cluster.label}.`,
      });
    }
  }
  if (matchedSpecialtiesMap.size === 0 && orgMatch) {
    for (const spId of orgMatch.org.specialtyIds.slice(0, 3)) {
      const sp = specialtyById.get(spId);
      if (sp) {
        matchedSpecialtiesMap.set(sp.id, {
          specialtyId: sp.id,
          name: sp.name,
          reason: `Especialidade vinculada à organização ${orgMatch.org.acronym ?? orgMatch.org.name}.`,
        });
      }
    }
  }

  const matchedSpecialties = Array.from(matchedSpecialtiesMap.values());
  const primarySpecialtyId =
    options.restrictToSpecialtyId ??
    matchedChapters[0]?.specialtyId ??
    matchedSpecialties[0]?.specialtyId ??
    null;

  // 5. Guarda temporal (nao abrir alerta de atualizacao para publicacao mais antiga que fonte vigente)
  const isSafetyOrIntegrityNotice =
    documentType === "retraction" ||
    documentType === "erratum" ||
    documentType === "expression_of_concern";
  if (!isSafetyOrIntegrityNotice && pub.publicationYear !== null && matchedChapters.length > 0) {
    const matchedIds = new Set(matchedChapters.map((c) => c.diseaseId));
    let newestActiveSourceYear = 0;
    for (const src of catalog.sources) {
      if (
        src.isActive &&
        src.verificationStatus !== "superseded" &&
        src.linkedDiseaseIds.some((dId) => matchedIds.has(dId))
      ) {
        if (src.publicationYear > newestActiveSourceYear) {
          newestActiveSourceYear = src.publicationYear;
        }
      }
    }
    if (newestActiveSourceYear > 0 && pub.publicationYear < newestActiveSourceYear - 1) {
      return {
        publication: pub,
        dedupKey,
        alreadyRegisteredSourceId: null,
        documentType,
        evidenceTier,
        matchConfidence,
        nationalStage,
        pharmacologyImpact: false,
        eventType,
        impactLevel: "informative",
        organizationId: orgMatch?.org.id ?? null,
        specialtyId: primarySpecialtyId,
        previousSourceId: null,
        impactedDiseaseIds: [],
        impactedClaimIds: [],
        comparisonAvailability: "metadata_only",
        alertTitle: pub.title,
        alertSummary: `Publicação anterior (${pub.publicationYear}) às fontes vigentes já cadastradas (${newestActiveSourceYear}).`,
        matchDetails: {},
        shouldCreateAlert: false,
        skipReason: `Publicação de ${pub.publicationYear} anterior à referência vigente (${newestActiveSourceYear}).`,
      };
    }
  }

  // 6. Filtro anti-ruido: rejeita estudos 'other' / observacionais sem nenhum capitulo,
  // sem organizacao de diretriz e sem sinal nacional/regulatorio/retratacao
  const isNationalOfficialProvider =
    pub.provider === "conitec_portal" ||
    pub.provider === "ms_rss" ||
    pub.provider === "anvisa_dados_abertos" ||
    pub.provider === "br_societies_openalex";

  if (
    !isNationalOfficialProvider &&
    !isSafetyOrIntegrityNotice &&
    matchedChapters.length === 0 &&
    evidenceTier !== "guideline_consensus" &&
    evidenceTier !== "official_protocol_regulatory"
  ) {
    return {
      publication: pub,
      dedupKey,
      alreadyRegisteredSourceId: null,
      documentType,
      evidenceTier,
      matchConfidence,
      nationalStage,
      pharmacologyImpact: false,
      eventType,
      impactLevel: "informative",
      organizationId: orgMatch?.org.id ?? null,
      specialtyId: primarySpecialtyId,
      previousSourceId: null,
      impactedDiseaseIds: [],
      impactedClaimIds: [],
      comparisonAvailability: "metadata_only",
      alertTitle: pub.title,
      alertSummary: "Publicação sem correspondência clínica segura nem hierarquia de diretriz (filtrada como ruído).",
      matchDetails: {},
      shouldCreateAlert: false,
      skipReason: "Sem correspondência clínica segura nem relevância de diretriz/protocolo.",
    };
  }

  // Restricao de especialidade explicita
  if (
    options.restrictToSpecialtyId &&
    matchedChapters.length === 0 &&
    !matchedSpecialties.some((s) => s.specialtyId === options.restrictToSpecialtyId)
  ) {
    return {
      publication: pub,
      dedupKey,
      alreadyRegisteredSourceId: null,
      documentType,
      evidenceTier,
      matchConfidence: "uncertain_match",
      nationalStage,
      pharmacologyImpact: false,
      eventType,
      impactLevel: "informative",
      organizationId: orgMatch?.org.id ?? null,
      specialtyId: null,
      previousSourceId: null,
      impactedDiseaseIds: [],
      impactedClaimIds: [],
      comparisonAvailability: "metadata_only",
      alertTitle: pub.title,
      alertSummary: "Publicação fora da especialidade filtrada (sem afinidade clínica).",
      matchDetails: {},
      shouldCreateAlert: false,
      skipReason: "Fora do escopo da especialidade selecionada.",
    };
  }

  // 7. Ponte de farmacologia e seguranca medicamentosa (Secao 9 — sem inventar medicamentos)
  const matchesRegisteredMedication = Boolean(
    catalog.activeMedicationNames?.some(
      (med) => med.length >= 4 && containsTermWithBoundaries(pubNormFull, med),
    ),
  );
  const pharmacologyImpact =
    Boolean(pub.pharmacologySignal) ||
    pub.provider === "anvisa_dados_abertos" ||
    documentType === "regulatory_change" ||
    PHARMACOLOGY_SAFETY_REGEX.test(pubNormFull) ||
    matchesRegisteredMedication ||
    pubAllInterventions.size > 0;

  // 8. Comparacao de versoes, Contexto Brasil e Classificacao de Impacto
  const versionComparison = buildVersionComparison(
    pub,
    prevSourceMatch?.source ?? null,
  );
  const impactedDiseaseIds = matchedChapters.map((c) => c.diseaseId);
  const impactedClaimIds = topClaims.map((c) => c.claimId);

  const brazilianContext = buildBrazilianMonitoringContext(
    pub,
    orgMatch?.org ?? null,
    documentType,
    impactedDiseaseIds,
    impactedClaimIds,
    catalog,
  );

  const isDatasetMetadataSignalOnly =
    pub.provider === "anvisa_dados_abertos" &&
    (pub.publicationTypes?.includes("dataset_metadata_signal") ?? true);

  const impact = classifyMonitoringImpact({
    documentType,
    evidenceTier,
    matchConfidence,
    nationalStage,
    isPreprint: Boolean(pub.isPreprintFlag),
    isDatasetMetadataSignalOnly,
    hasPreviousSource: Boolean(prevSourceMatch),
    matchedChapters,
    matchedClaims: topClaims,
  });

  const orgPrefix = orgMatch?.org.acronym
    ? `[${orgMatch.org.acronym}] `
    : pub.journalOrInstitution
      ? `[${pub.journalOrInstitution.slice(0, 32)}] `
      : "";
  const alertTitle = `${orgPrefix}${pub.title}`.slice(0, 290);

  const summaryParts: string[] = [
    `Descoberto via ${pub.provider.toUpperCase()}${pub.publicationYear ? ` (${pub.publicationYear})` : ""}.`,
  ];
  if (nationalStage) {
    summaryParts.push(`Estágio nacional: ${nationalStage}.`);
  }
  if (prevSourceMatch) {
    summaryParts.push(
      `Relacionado à fonte anterior "${prevSourceMatch.source.title}" (${prevSourceMatch.source.publicationYear}).`,
    );
  }
  if (matchedChapters.length > 0) {
    summaryParts.push(
      `Confiança '${matchConfidence}': ${matchedChapters.length} capítulo(s) (${matchedChapters.map((c) => c.name).join(", ")}) e ${topClaims.length} claim(s) específica(s).`,
    );
  } else {
    summaryParts.push(
      `Confiança '${matchConfidence}': registro monitorado para triagem editorial sem afirmação de impacto em claim específica.`,
    );
  }
  if (pharmacologyImpact) {
    summaryParts.push(
      "Sinal de farmacologia/segurança medicamentosa sinalizado para verificação editorial.",
    );
  }
  summaryParts.push(
    "Análise automatizada — não altera conteúdo publicado nem substitui revisão clínica humana.",
  );

  const matchDetails: MonitoringMatchDetails = {
    extractedFromSource: {
      title: pub.title,
      authors: pub.authors,
      journalOrInstitution: pub.journalOrInstitution,
      doi: pub.doi,
      pmid: pub.pmid,
      pmcid: pub.pmcid,
      nctId: pub.nctId,
      url: pub.url,
      publishedDate: pub.publishedDate,
      updatedDate: pub.updatedDate ?? null,
      versionLabel: pub.versionLabel ?? null,
      provider: pub.provider,
    },
    matchedOrganization: orgMatch
      ? {
          organizationId: orgMatch.org.id,
          name: orgMatch.org.name,
          acronym: orgMatch.org.acronym,
          scope: orgMatch.org.scope,
          reason: orgMatch.reason,
        }
      : null,
    matchedSpecialties,
    matchedPreviousSource: prevSourceMatch
      ? {
          sourceId: prevSourceMatch.source.id,
          title: prevSourceMatch.source.title,
          institution: prevSourceMatch.source.institution,
          publicationYear: prevSourceMatch.source.publicationYear,
          versionLabel: prevSourceMatch.source.versionLabel,
          verificationStatus: prevSourceMatch.source.verificationStatus,
          reason: prevSourceMatch.reason,
        }
      : null,
    matchedChapters,
    matchedClaims: topClaims,
    versionComparison,
    brazilianContext,
    impactRationale: {
      level: impact.level,
      reasons: [
        `Confiança da correspondência: ${matchConfidence}.`,
        `Hierarquia documental: ${evidenceTier}.`,
        ...impact.reasons,
      ],
      automatedAnalysisOnly: true,
      aiSuggestion: null,
    },
    decisionHistory: [],
  };

  return {
    publication: pub,
    dedupKey,
    alreadyRegisteredSourceId: null,
    documentType,
    evidenceTier,
    matchConfidence,
    nationalStage,
    pharmacologyImpact,
    eventType,
    impactLevel: impact.level,
    organizationId: orgMatch?.org.id ?? null,
    specialtyId: primarySpecialtyId,
    previousSourceId: prevSourceMatch?.source.id ?? null,
    impactedDiseaseIds,
    impactedClaimIds,
    comparisonAvailability: versionComparison.availability,
    alertTitle,
    alertSummary: summaryParts.join(" ").slice(0, 1950),
    matchDetails,
    shouldCreateAlert: true,
  };
}
