import type {
  MonitoringBrazilianContext,
  MonitoringMatchDetails,
  MonitoringMatchedChapter,
  MonitoringMatchedClaim,
  MonitoringVersionComparison,
} from "@/db/schema/scientific";
import type {
  ComparisonAvailability,
  MonitoringDocumentType,
  MonitoringImpactLevel,
  SourceScope,
  SourceVerificationStatus,
} from "./constants";
import type { DiscoveredPublication } from "./discovery-service";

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
}

export interface MonitoringAnalysisCandidate {
  readonly publication: DiscoveredPublication;
  readonly dedupKey: string;
  readonly alreadyRegisteredSourceId: string | null;
  readonly documentType: MonitoringDocumentType;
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
]);

/**
 * Grupos conceituais clinicos bilingues (PT <-> EN) para correspondencia semantica
 * deterministica, auditavel e livre de alucinacoes.
 */
const CLINICAL_CONCEPT_CLUSTERS: readonly {
  readonly concept: string;
  readonly label: string;
  readonly terms: readonly string[];
}[] = [
  {
    concept: "heart_failure",
    label: "Insuficiência cardíaca / ICFEr",
    terms: [
      "heart failure", "hfref", "icfer", "insuficiencia cardiaca", "fracao de ejecao",
      "ejection fraction", "sacubitril", "valsartan", "valsartana", "dapagliflozin",
      "empagliflozin", "entresto", "arni", "gdmt", "cardiomyopathy", "miocardiopatia",
    ],
  },
  {
    concept: "copd",
    label: "DPOC / Doença Pulmonar Obstrutiva Crônica",
    terms: [
      "copd", "dpoc", "chronic obstructive pulmonary", "obstrutiva cronica",
      "gold report", "gold 202", "lama", "laba", "tiotropium", "tiotropio",
      "dupilumab", "dupilumabe", "mepolizumab", "mepolizumabe", "roflumilast",
      "spirometry", "espirometria", "exacerbation of copd", "ecopd",
    ],
  },
  {
    concept: "cap_pneumonia",
    label: "Pneumonia adquirida na comunidade (PAC)",
    terms: [
      "community-acquired pneumonia", "community acquired pneumonia",
      "pneumonia adquirida na comunidade", "pneumonia", "curb-65", "curb65",
      "procalcitonin", "procalcitonina", "amoxicillin", "amoxicilina",
      "azithromycin", "azitromicina", "ceftriaxone", "ceftriaxona", "lung ultrasound",
    ],
  },
  {
    concept: "diabetes_t2",
    label: "Diabetes mellitus tipo 2",
    terms: [
      "diabetes", "type 2 diabetes", "diabetes mellitus", "dm2", "t2dm",
      "glycemic", "glicem", "hba1c", "metformin", "metformina", "semaglutide",
      "semaglutida", "tirzepatide", "tirzepatida", "glp-1", "sglt2", "standards of care in diabetes",
    ],
  },
  {
    concept: "difficult_airway",
    label: "Via aérea difícil / intubação",
    terms: [
      "difficult airway", "via aerea dificil", "airway management", "manejo de via aerea",
      "intubation", "intubacao", "videolaryngoscop", "videolaringoscop",
      "cricothyrotomy", "cricotireoidostomia", "supraglottic", "supraglotico",
    ],
  },
  {
    concept: "major_depression",
    label: "Transtorno depressivo maior",
    terms: [
      "major depressive", "depression", "depressivo", "depressao", "antidepressant",
      "antidepressivo", "ssri", "isrs", "sertraline", "sertralina", "escitalopram",
      "fluoxetine", "fluoxetina", "venlafaxine", "venlafaxina", "suicid",
    ],
  },
  {
    concept: "ischemic_stroke",
    label: "AVC isquêmico agudo",
    terms: [
      "ischemic stroke", "acute stroke", "avc isquemico", "acidente vascular cerebral",
      "thrombolysis", "trombolise", "alteplase", "tenecteplase", "thrombectomy",
      "trombectomia", "nihss",
    ],
  },
  {
    concept: "sepsis",
    label: "Sepse / choque séptico",
    terms: [
      "sepsis", "sepse", "septic shock", "choque septico", "surviving sepsis",
      "norepinephrine", "noradrenalina", "lactate", "lactato",
    ],
  },
  {
    concept: "hypertension",
    label: "Hipertensão arterial",
    terms: [
      "hypertension", "hipertensao", "blood pressure", "pressao arterial",
      "losartan", "losartana", "amlodipine", "anlodipino", "chlorthalidone",
    ],
  },
  {
    concept: "ckd",
    label: "Doença renal crônica",
    terms: [
      "chronic kidney disease", "doenca renal cronica", "ckd", "drc", "kdigo",
      "albuminuria", "glomerular filtration", "filtracao glomerular", "finerenone",
    ],
  },
  {
    concept: "asthma",
    label: "Asma",
    terms: [
      "asthma", "asma", "gina", "budesonide", "budesonida", "formoterol", "mart",
    ],
  },
  {
    concept: "rheumatoid_arthritis",
    label: "Artrite reumatoide",
    terms: [
      "rheumatoid arthritis", "artrite reumatoide", "methotrexate", "metotrexato",
      "dmard", "mmcd", "das28", "anti-ccp",
    ],
  },
  {
    concept: "breast_cancer",
    label: "Câncer de mama / HER2",
    terms: [
      "breast cancer", "cancer de mama", "her2", "trastuzumab", "trastuzumabe",
      "mammography", "mamografia", "hormone receptor", "tamoxifen",
    ],
  },
  {
    concept: "appendicitis",
    label: "Apendicite aguda",
    terms: [
      "appendicitis", "apendicite", "appendectomy", "apendicectomia", "alvarado",
    ],
  },
  {
    concept: "bronchiolitis",
    label: "Bronquiolite viral aguda",
    terms: [
      "bronchiolitis", "bronquiolite", "rsv", "vsr", "respiratory syncytial",
      "sincicial respiratorio", "nirsevimab", "palivizumab",
    ],
  },
  {
    concept: "atrial_fibrillation",
    label: "Fibrilação atrial",
    terms: [
      "atrial fibrillation", "fibrilacao atrial", "cha2ds2", "apixaban",
      "rivaroxaban", "anticoagulation", "anticoagulacao",
    ],
  },
  {
    concept: "venous_thromboembolism",
    label: "TEV / TVP / TEP",
    terms: [
      "pulmonary embolism", "embolia pulmonar", "deep vein thrombosis",
      "trombose venosa profunda", "venous thromboembolism", "tromboembolismo venoso",
    ],
  },
];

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

function detectClinicalConcepts(text: string): readonly { concept: string; label: string; matchedTerm: string }[] {
  const normalized = ` ${stripAccents(text).toLowerCase()} `;
  const found: { concept: string; label: string; matchedTerm: string }[] = [];

  for (const cluster of CLINICAL_CONCEPT_CLUSTERS) {
    for (const term of cluster.terms) {
      const cleanTerm = stripAccents(term).toLowerCase();
      const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
      if (rx.test(normalized)) {
        found.push({
          concept: cluster.concept,
          label: cluster.label,
          matchedTerm: term,
        });
        break;
      }
    }
  }
  return found;
}

export function buildMonitoringDedupKey(pub: DiscoveredPublication): string {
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
    const url = normalizeUrlForDedup(pub.url);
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
    if (pubUrl && normalizeUrlForDedup(src.url) === pubUrl) return src;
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
  readonly eventType: string;
} {
  const titleLower = stripAccents(pub.title).toLowerCase();
  const typesLower = (pub.publicationTypes ?? []).map((t) => t.toLowerCase()).join(" ");
  const journalLower = stripAccents(pub.journalOrInstitution ?? "").toLowerCase();
  const combined = `${titleLower} ${typesLower} ${journalLower}`;

  if (pub.isRetractedFlag || /\bretract(?:ed|ion)\b/.test(combined)) {
    return { documentType: "retraction", eventType: "retraction" };
  }
  if (pub.isExpressionOfConcernFlag || /\bexpression of concern\b/.test(combined)) {
    return {
      documentType: "expression_of_concern",
      eventType: "expression_of_concern",
    };
  }
  if (pub.isCorrectionFlag || /\b(?:erratum|corrigendum|correction)\b/.test(combined)) {
    return { documentType: "erratum", eventType: "erratum" };
  }
  if (
    /\b(?:pcdt|protocolo clinico e diretrizes terapeuticas|conitec|ministerio da saude|rename)\b/.test(
      combined,
    )
  ) {
    return {
      documentType: "brazilian_protocol_update",
      eventType: "new_pcdt",
    };
  }
  if (/\b(?:anvisa|fda safety|ema safety|black box|box warning|alerta sanitario|farmacovigilancia|safety communication|recalled)\b/.test(combined)) {
    return {
      documentType: "regulatory_change",
      eventType: "anvisa_safety_alert",
    };
  }
  if (/\b(?:superseded|withdrawn|archived guideline|descontinuad)\b/.test(combined)) {
    return {
      documentType: "superseded_document",
      eventType: "source_superseded",
    };
  }

  // Preprint NUNCA e classificado como diretriz ou atualizacao clinica consolidada
  if (pub.isPreprintFlag) {
    return { documentType: "other", eventType: "preprint_detected" };
  }

  // Estudos observacionais, revisoes sistematicas ou estudos de adesao a diretrizes
  // NAO devem ser promovidos a 'new_guideline' / 'guideline_update'
  const isObservationalOrAdherenceStudy =
    /\b(?:retrospective|cohort study|single-cent(?:re|er)|multicent(?:re|er) .* study|cross-sectional|case report|bibliometric|adherence|compliance with .* guideline|across guideline definitions|prediction|machine learning)\b/.test(
      titleLower,
    );

  if (/\b(?:meta-analysis|meta analysis|metanalise)\b/.test(combined)) {
    return { documentType: "meta_analysis", eventType: "meta_analysis" };
  }
  if (/\b(?:systematic review|revisao sistematica|cochrane)\b/.test(combined)) {
    return {
      documentType: "systematic_review",
      eventType: "systematic_review",
    };
  }

  const isGuidelineLike =
    !isObservationalOrAdherenceStudy &&
    /\b(?:practice guideline|clinical practice guideline|guideline|guidelines|diretriz|diretrizes|consensus|standards of care|global strategy|focused update|official .* statement)\b/.test(
      combined,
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
        eventType: "guideline_update",
      };
    }
    return { documentType: "new_guideline", eventType: "new_guideline" };
  }

  if (hasPreviousSource && /\b(?:version|versao|edition|edicao|v\d)\b/.test(titleLower)) {
    return { documentType: "new_version", eventType: "new_version" };
  }

  if (
    pub.provider === "clinicaltrials" ||
    /\b(?:randomized controlled trial|randomised controlled trial|clinical trial|phase 3|phase iii|ensaio clinico)\b/.test(
      combined,
    )
  ) {
    return { documentType: "clinical_trial", eventType: "clinical_trial" };
  }

  return { documentType: "other", eventType: "literature_signal" };
}

function matchOrganization(
  pub: DiscoveredPublication,
  organizations: readonly CatalogOrganizationSnapshot[],
): { readonly org: CatalogOrganizationSnapshot; readonly reason: string } | null {
  const haystack = stripAccents(
    `${pub.title} ${pub.journalOrInstitution ?? ""} ${pub.authors ?? ""}`,
  ).toLowerCase();
  const pubHost = normalizeUrlForDedup(pub.url)?.split("/")[0] ?? null;

  let best: { org: CatalogOrganizationSnapshot; reason: string; score: number } | null = null;

  for (const org of organizations) {
    // Indexadores bibliograficos (PubMed, Europe PMC, SciELO, etc.) nao sao organizacoes emissoras de diretrizes
    if (org.kind === "database_index") continue;
    let score = 0;
    let reason = "";

    const orgHost = normalizeUrlForDedup(org.officialUrl)?.split("/")[0] ?? null;
    if (pubHost && orgHost && pubHost === orgHost) {
      score = 100;
      reason = `Domínio oficial correspondente (${orgHost}).`;
    }

    const normName = stripAccents(org.name).toLowerCase();
    if (score < 90 && normName.length >= 8 && haystack.includes(normName)) {
      score = 90;
      reason = `Nome oficial da organização identificado nos metadados (${org.name}).`;
    }

    if (score < 80 && org.acronym && org.acronym.trim().length >= 3) {
      const cleanAcr = stripAccents(org.acronym.trim()).toLowerCase();
      // Evita colisao da sigla CAP (College of American Pathologists) com Community-Acquired Pneumonia
      if (cleanAcr === "cap" && /\bpneumonia\b/i.test(pub.title)) {
        continue;
      }
      const escaped = cleanAcr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
      // Busca sigla apenas em titulo ou periodico/instituicao (nunca em iniciais de autores como "Silva ACP")
      const inTitle = rx.test(stripAccents(pub.title).toLowerCase());
      const inJournal = rx.test(
        stripAccents(pub.journalOrInstitution ?? "").toLowerCase(),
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

function findPreviousSourceCandidate(
  pub: DiscoveredPublication,
  matchedOrg: CatalogOrganizationSnapshot | null,
  pubConcepts: readonly { concept: string; label: string }[],
  existingSources: readonly CatalogSourceSnapshot[],
  exactExisting: CatalogSourceSnapshot | null,
): { readonly source: CatalogSourceSnapshot; readonly reason: string } | null {
  if (exactExisting) {
    if (pub.isRetractedFlag || pub.isCorrectionFlag || pub.isExpressionOfConcernFlag) {
      return {
        source: exactExisting,
        reason: "Correspondência exata por identificador (DOI/PMID/URL) com fonte já cadastrada.",
      };
    }
    return null;
  }

  const pubTokens = tokenizeSignificantWords(pub.title);
  const pubConceptSet = new Set(pubConcepts.map((c) => c.concept));

  let best: { source: CatalogSourceSnapshot; reason: string; score: number } | null = null;

  for (const src of existingSources) {
    if (src.verificationStatus === "superseded" && src.supersededBySourceId) {
      continue; // Prefere comparar contra a versao mais recente da cadeia
    }

    const sameOrg =
      (matchedOrg && src.organizationId === matchedOrg.id) ||
      (matchedOrg?.acronym &&
        stripAccents(src.institution)
          .toLowerCase()
          .includes(stripAccents(matchedOrg.acronym).toLowerCase()));

    const srcConcepts = detectClinicalConcepts(`${src.title} ${src.institution}`);
    const sharedConcepts = srcConcepts.filter((c) => pubConceptSet.has(c.concept));

    const srcTokens = tokenizeSignificantWords(src.title);
    let sharedWords = 0;
    for (const w of pubTokens) {
      if (srcTokens.has(w)) sharedWords += 1;
    }

    const isNewerYear =
      pub.publicationYear !== null && pub.publicationYear > src.publicationYear;

    if (sameOrg && (sharedConcepts.length > 0 || sharedWords >= 2)) {
      const score = 60 + sharedConcepts.length * 20 + sharedWords * 6 + (isNewerYear ? 15 : 0);
      const reason = `Mesma organização (${src.institution}) e tema compatível${isNewerYear ? ` com ano posterior (${src.publicationYear} → ${pub.publicationYear})` : ""}.`;
      if (!best || score > best.score) {
        best = { source: src, reason, score };
      }
    } else if (sharedConcepts.length > 0 && sharedWords >= 3 && isNewerYear) {
      const score = 45 + sharedConcepts.length * 15 + sharedWords * 5;
      const reason = `Sobreposição temática forte (${sharedConcepts.map((c) => c.label).join(", ")}) com edição mais recente (${src.publicationYear} → ${pub.publicationYear}).`;
      if (!best || score > best.score) {
        best = { source: src, reason, score };
      }
    }
  }

  return best ? { source: best.source, reason: best.reason } : null;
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
  const scope: MonitoringBrazilianContext["scope"] =
    documentType === "brazilian_protocol_update" ||
    matchedOrg?.scope === "national_br" ||
    /\b(?:brasil|brazil|sus|conitec|anvisa|pcdt|sbpt|sbc|sbd|febrasgo|amb)\b/i.test(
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
      "Diretriz internacional atualizada não altera automaticamente PCDT/CONITEC nem avaliações brasileiras. Registro ANVISA não implica incorporação ao SUS, e incorporação formal não implica disponibilidade imediata local.",
  };
}

export function classifyMonitoringImpact(params: {
  readonly documentType: MonitoringDocumentType;
  readonly isPreprint: boolean;
  readonly hasPreviousSource: boolean;
  readonly matchedChapters: readonly MonitoringMatchedChapter[];
  readonly matchedClaims: readonly MonitoringMatchedClaim[];
}): { readonly level: MonitoringImpactLevel; readonly reasons: readonly string[] } {
  const {
    documentType,
    isPreprint,
    hasPreviousSource,
    matchedChapters,
    matchedClaims,
  } = params;
  const reasons: string[] = [];
  const hasPublishedTarget = matchedChapters.some((c) => c.hasPublishedSnapshot);

  if (documentType === "retraction") {
    reasons.push("Retratação bibliográfica identificada na fonte externa.");
    if (matchedClaims.length > 0 || matchedChapters.length > 0) {
      reasons.push(
        `Relacionada a ${matchedChapters.length} capítulo(s) e ${matchedClaims.length} claim(s) cadastrada(s).`,
      );
      return { level: "critical", reasons };
    }
    return { level: "high", reasons };
  }

  if (documentType === "expression_of_concern") {
    reasons.push("Expressão editorial de preocupação detectada.");
    return {
      level: matchedClaims.length > 0 ? "critical" : "high",
      reasons,
    };
  }

  if (documentType === "regulatory_change") {
    reasons.push("Alteração ou alerta regulatório/segurança identificado.");
    return {
      level: matchedChapters.length > 0 ? "critical" : "high",
      reasons,
    };
  }

  if (isPreprint) {
    reasons.push(
      "Identificado como preprint (não revisado por pares); não gera impacto alto automático.",
    );
    return {
      level: matchedChapters.length > 0 ? "low" : "informative",
      reasons,
    };
  }

  if (
    documentType === "guideline_update" ||
    documentType === "new_guideline" ||
    documentType === "brazilian_protocol_update" ||
    documentType === "superseded_document"
  ) {
    reasons.push(`Documento classificado como '${documentType}'.`);
    if (hasPreviousSource) {
      reasons.push("Relacionado diretamente a uma fonte já cadastrada na CLINBASE.");
    }
    if (matchedChapters.length > 0) {
      reasons.push(
        `Correspondência identificada com ${matchedChapters.length} capítulo(s)${hasPublishedTarget ? " (incluindo capítulo publicado)" : ""} e ${matchedClaims.length} claim(s).`,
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
      `Evidência primária/síntese (${documentType}); não equivale automaticamente a atualização de diretriz.`,
    );
    if (matchedChapters.length > 0 && matchedClaims.length > 0) {
      reasons.push(
        `Afinidade semântica explicável com ${matchedClaims.length} claim(s) em ${matchedChapters.length} capítulo(s).`,
      );
      return { level: "moderate", reasons };
    }
    if (matchedChapters.length > 0) {
      return { level: "low", reasons };
    }
    return { level: "informative", reasons };
  }

  reasons.push("Publicação científica sem indício de substituição de diretriz.");
  return {
    level: matchedChapters.length > 0 ? "low" : "informative",
    reasons,
  };
}

/**
 * Motor deterministico principal de correspondencia semantica e analise de impacto
 * clinico explicavel para uma publicacao descoberta.
 */
export function analyzeDiscoveredPublication(
  pub: DiscoveredPublication,
  catalog: MonitoringCatalogSnapshot,
  options: { readonly restrictToSpecialtyId?: string | null } = {},
): MonitoringAnalysisCandidate {
  const dedupKey = buildMonitoringDedupKey(pub);
  const exactExisting = findExactExistingSource(pub, catalog.sources);
  const orgMatch = matchOrganization(pub, catalog.organizations);
  const pubConcepts = detectClinicalConcepts(
    `${pub.title} ${pub.journalOrInstitution ?? ""}`,
  );
  const pubTokens = tokenizeSignificantWords(pub.title);

  const prevSourceMatch = findPreviousSourceCandidate(
    pub,
    orgMatch?.org ?? null,
    pubConcepts,
    catalog.sources,
    exactExisting,
  );

  const { documentType, eventType } = classifyDiscoveredDocumentType(
    pub,
    Boolean(prevSourceMatch),
  );

  // Se a fonte ja existe exatamente igual e NAO e retratacao/errata/expressao de preocupacao,
  // deduplicar sem abrir alerta duplicado.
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

  // 1. Correspondencia com capitulos (estrutural + semantica explicavel com bloqueio anti-falso-positivo)
  const diseaseById = new Map(catalog.diseases.map((d) => [d.id, d]));
  const matchedChaptersMap = new Map<
    string,
    { disease: CatalogDiseaseSnapshot; score: number; reasons: string[] }
  >();

  // Trilha estrutural: capitulos vinculados a fonte anterior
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
      });
    }
  }

  // Trilha semantica: sobreposicao de conceito clinico bilingue ou termos especificos do titulo do capitulo
  const pubConceptSet = new Set(pubConcepts.map((c) => c.concept));
  for (const disease of catalog.diseases) {
    const diseaseConcepts = detectClinicalConcepts(disease.name);
    const sharedConcepts = diseaseConcepts.filter((c) =>
      pubConceptSet.has(c.concept),
    );
    const diseaseTokens = tokenizeSignificantWords(disease.name);
    const sharedTokens: string[] = [];
    for (const t of diseaseTokens) {
      if (pubTokens.has(t)) sharedTokens.push(t);
    }

    const orgCoversSpecialty = Boolean(
      orgMatch?.org.specialtyIds.includes(disease.specialtyId),
    );

    // Exige afinidade clinica real (conceito clinico especifico OU >= 2 termos especificos do nome da doenca)
    // Documentos de outra especialidade sem afinidade real sao rejeitados!
    if (sharedConcepts.length === 0 && sharedTokens.length < 2) {
      continue;
    }

    let score =
      sharedConcepts.length * 45 +
      sharedTokens.length * 18 +
      (orgCoversSpecialty ? 15 : 0);

    const reasons: string[] = [];
    if (sharedConcepts.length > 0) {
      reasons.push(
        `Correspondência clínica conceitual: ${sharedConcepts.map((c) => `${c.label} ("${c.matchedTerm}")`).join("; ")}.`,
      );
    }
    if (sharedTokens.length > 0) {
      reasons.push(
        `Termos clínicos coincidentes no título do capítulo: ${sharedTokens.join(", ")}.`,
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
    } else if (score >= 45) {
      matchedChaptersMap.set(disease.id, {
        disease,
        score: Math.min(100, score),
        reasons,
      });
    }
  }

  let matchedChapters: MonitoringMatchedChapter[] = Array.from(
    matchedChaptersMap.values(),
  )
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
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

  // 2. Correspondencia com claims clinicas
  const matchedChapterIds = new Set(matchedChapters.map((c) => c.diseaseId));
  const brStatusByClaim = new Map<string, string>();
  for (const a of catalog.brazilianAssessments) {
    if (a.claimId && !brStatusByClaim.has(a.claimId)) {
      brStatusByClaim.set(a.claimId, a.alignmentStatus);
    }
  }

  const matchedClaims: MonitoringMatchedClaim[] = [];
  for (const claim of catalog.claims) {
    const linkedToPrevSource = Boolean(
      prevSourceMatch && claim.linkedSourceIds.includes(prevSourceMatch.source.id),
    );
    const inMatchedChapter = matchedChapterIds.has(claim.diseaseId);

    if (!linkedToPrevSource && !inMatchedChapter) continue;

    const claimText = `${claim.statementText} ${claim.recommendationSummary ?? ""}`;
    const claimConcepts = detectClinicalConcepts(claimText);
    const sharedClaimConcepts = claimConcepts.filter((c) =>
      pubConceptSet.has(c.concept),
    );
    const claimTokens = tokenizeSignificantWords(claimText);
    const sharedClaimTokens: string[] = [];
    for (const t of pubTokens) {
      if (claimTokens.has(t)) sharedClaimTokens.push(t);
    }

    const reasons: string[] = [];
    let score = 0;

    if (linkedToPrevSource && prevSourceMatch) {
      score += 80;
      reasons.push(
        `Claim vinculada diretamente à fonte anterior "${prevSourceMatch.source.title}".`,
      );
    }
    if (sharedClaimConcepts.length > 0) {
      score += 30;
      reasons.push(
        `Conceito clínico compartilhado na afirmação: ${sharedClaimConcepts.map((c) => c.label).join(", ")}.`,
      );
    }
    if (sharedClaimTokens.length > 0) {
      score += Math.min(25, sharedClaimTokens.length * 10);
      reasons.push(
        `Termos clínicos em comum com a claim: ${sharedClaimTokens.slice(0, 5).join(", ")}.`,
      );
    }

    // Se e uma atualizacao de diretriz para o mesmo capitulo, todas as claims ligadas a fonte anterior
    // ou com afinidade semantica entram; evita incluir claims sem vinculo e sem sobreposicao de termo
    if (
      score >= 30 ||
      (inMatchedChapter &&
        (documentType === "guideline_update" ||
          documentType === "new_guideline" ||
          documentType === "brazilian_protocol_update"))
    ) {
      if (reasons.length === 0) {
        reasons.push(
          `Claim pertencente ao capítulo "${claim.diseaseName}", potencialmente revisável diante da diretriz identificada.`,
        );
        score = Math.max(score, 25);
      }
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
    }
  }

  matchedClaims.sort((a, b) => b.matchScore - a.matchScore);
  const topClaims = matchedClaims.slice(0, 12);

  // 3. Especialidades relacionadas
  const specialtyById = new Map(catalog.specialties.map((s) => [s.id, s]));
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

  // 4. Comparacao de versoes + Contexto Brasil vs Internacional + Classificacao de impacto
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

  const impact = classifyMonitoringImpact({
    documentType,
    isPreprint: Boolean(pub.isPreprintFlag),
    hasPreviousSource: Boolean(prevSourceMatch),
    matchedChapters,
    matchedClaims: topClaims,
  });

  // Guarda temporal: publicacao mais antiga do que as fontes vigentes ja vinculadas
  // aos capitulos afetados (ex.: 2011 vs GOLD 2027) NAO deve gerar alerta de atualizacao
  // (exceto retratacoes, erratas ou expressoes de preocupacao).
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
        eventType,
        impactLevel: "informative",
        organizationId: orgMatch?.org.id ?? null,
        specialtyId: primarySpecialtyId,
        previousSourceId: null,
        impactedDiseaseIds: [],
        impactedClaimIds: [],
        comparisonAvailability: versionComparison.availability,
        alertTitle: pub.title,
        alertSummary: `Publicação anterior (${pub.publicationYear}) às fontes vigentes já cadastradas no capítulo (${newestActiveSourceYear}); ignorada como atualização.`,
        matchDetails: {},
        shouldCreateAlert: false,
        skipReason: `Publicação de ${pub.publicationYear} anterior à referência vigente (${newestActiveSourceYear}).`,
      };
    }
  }

  // Se houver restricao de especialidade e nao houve correspondencia com a especialidade nem com a org, rejeita
  if (
    options.restrictToSpecialtyId &&
    matchedChapters.length === 0 &&
    !orgMatch?.org.specialtyIds.includes(options.restrictToSpecialtyId)
  ) {
    return {
      publication: pub,
      dedupKey,
      alreadyRegisteredSourceId: null,
      documentType,
      eventType,
      impactLevel: "informative",
      organizationId: orgMatch?.org.id ?? null,
      specialtyId: null,
      previousSourceId: null,
      impactedDiseaseIds: [],
      impactedClaimIds: [],
      comparisonAvailability: versionComparison.availability,
      alertTitle: pub.title,
      alertSummary: "Publicação fora da especialidade filtrada (sem afinidade clínica).",
      matchDetails: {},
      shouldCreateAlert: false,
      skipReason: "Fora do escopo da especialidade selecionada.",
    };
  }

  const orgPrefix = orgMatch?.org.acronym
    ? `[${orgMatch.org.acronym}] `
    : pub.journalOrInstitution
      ? `[${pub.journalOrInstitution.slice(0, 32)}] `
      : "";
  const alertTitle = `${orgPrefix}${pub.title}`.slice(0, 290);

  const summaryParts: string[] = [
    `Descoberto via ${pub.provider.toUpperCase()}${pub.publicationYear ? ` (${pub.publicationYear})` : ""}.`,
  ];
  if (prevSourceMatch) {
    summaryParts.push(
      `Relacionado à fonte anterior "${prevSourceMatch.source.title}" (${prevSourceMatch.source.publicationYear}).`,
    );
  }
  if (matchedChapters.length > 0) {
    summaryParts.push(
      `${matchedChapters.length} capítulo(s) e ${topClaims.length} claim(s) potencialmente afetado(s): ${matchedChapters.map((c) => c.name).join(", ")}.`,
    );
  } else {
    summaryParts.push(
      "Nenhum capítulo atual diretamente afetado por correspondência clínica segura (registro informativo/triagem).",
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
      reasons: impact.reasons,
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
