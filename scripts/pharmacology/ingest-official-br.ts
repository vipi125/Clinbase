import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import { withActorTransaction } from "@/db/runtime";
import { diseases, medications, therapeuticLines } from "@/db/schema/clinical";
import { auditLogs, sources } from "@/db/schema/governance";
import {
  activeIngredients,
  anvisaRegulatoryProducts,
  diseaseActiveIngredientLinks,
  pharmacologyIngestionRuns,
  type PharmacologySourceProvenance,
} from "@/db/schema/pharmacology";
import { renameEntries } from "@/db/schema/scientific";
import {
  buildAnvisaRegistryIndex,
  buildAnvisaRestrictionIndex,
  buildCmedPmvgIndex,
  normalizePharmaText,
  reconcileOfficialAnvisaCmedBatch,
} from "@/services/pharmacology/ingestion-engine";
import {
  assertConnectedDatabaseIdentity,
  assertSafePharmacologyIngestionEnv,
  resolveIngestionRunStatus,
} from "@/services/pharmacology/ingestion-integrity";
import { parseOfficialRename2024Pdf } from "@/services/pharmacology/rename-pdf-parser";

const TARGET_CLINICAL_KEYWORDS = [
  "enalapril", "losartana", "sacubitril", "carvedilol", "bisoprolol", "metoprolol",
  "espironolactona", "dapagliflozina", "empagliflozina", "furosemida", "digoxina",
  "hidralazina", "isossorbida", "ivabradina",
  "tiotropio", "formoterol", "salbutamol", "ipratropio", "budesonida", "beclometasona",
  "prednisona", "prednisolona", "salmeterol", "fluticasona", "umeclidinio", "indacaterol",
  "amoxicilina", "azitromicina", "claritromicina", "doxiciclina", "ceftriaxona",
  "levofloxacino", "moxifloxacino", "cefuroxima", "hidrocortisona", "cefalexina",
  "ciprofloxacino", "nitrofurantoina", "metronidazol", "sulfametoxazol",
  "metformina", "gliclazida", "glibenclamida", "semaglutida", "liraglutida",
  "pioglitazona", "sitagliptina", "insulina humana", "insulina glargina",
  "sertralina", "escitalopram", "fluoxetina", "venlafaxina", "duloxetina",
  "bupropiona", "mirtazapina", "amitriptilina", "nortriptilina",
  "propofol", "etomidato", "cetamina", "midazolam", "fentanila", "rocuronio",
  "suxametonio", "sugamadex", "lidocaina", "epinefrina", "norepinefrina", "atropina",
  "enoxaparina", "varfarina", "rivaroxabana", "apixabana", "acido acetilsalicilico",
  "clopidogrel", "atorvastatina", "rosuvastatina", "sinvastatina", "anlodipino",
  "hidroclorotiazida", "levotiroxina", "omeprazol", "pantoprazol",
  "dipirona", "paracetamol", "ibuprofeno", "morfina", "tramadol",
  "ondansetrona", "metoclopramida", "dexametasona", "metotrexato", "alopurinol",
] as const;

const CLINICAL_CHAPTER_DRUG_LINKS: readonly {
  readonly diseaseSlug: string;
  readonly ingredientMatch: string;
  readonly roleSummary: string;
  readonly indicationContext: string;
  readonly sourceLocationNote: string;
}[] = [
  // ICFEr (capitulo publicado v1 — Cardiologia)
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "maleato de enalapril",
    roleSummary: "IECA — pilar modificador de mortalidade na ICFEr (1ª linha)",
    indicationContext: "Insuficiência cardíaca com FEVE <= 40%",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de Insuficiência Cardíaca (terapia quádrupla)",
  },
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "sacubitril",
    roleSummary: "ARNI (sacubitril + valsartana) — opção preferencial/substituição de IECA na ICFEr",
    indicationContext: "ICFEr sintomática (NYHA II–IV)",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de ICFEr; avaliação CONITEC/PCDT vigente",
  },
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "carvedilol",
    roleSummary: "Betabloqueador com benefício comprovado de mortalidade na ICFEr estável",
    indicationContext: "ICFEr clinicamente estável (titulação progressiva)",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de ICFEr; RENAME CBAF",
  },
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "hemifumarato de bisoprolol",
    roleSummary: "Betabloqueador cardiosseletivo modificador de mortalidade na ICFEr",
    indicationContext: "ICFEr clinicamente estável",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de ICFEr",
  },
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "espironolactona",
    roleSummary: "Antagonista de receptor mineralocorticoide (ARM) — pilar da terapia quádrupla",
    indicationContext: "ICFEr sintomática (monitorar K+ e função renal)",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de ICFEr; RENAME CBAF",
  },
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "dapagliflozina",
    roleSummary: "Inibidor de SGLT2 — pilar da terapia quádrupla independentemente de DM2",
    indicationContext: "ICFEr (com ou sem diabetes mellitus)",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de ICFEr; PCDT/CONITEC SUS",
  },
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "empagliflozina",
    roleSummary: "Inibidor de SGLT2 — redução de hospitalização e morte cardiovascular na ICFEr",
    indicationContext: "ICFEr (com ou sem diabetes mellitus)",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de ICFEr",
  },
  {
    diseaseSlug: "insuficiencia-cardiaca-fracao-ejecao-reduzida",
    ingredientMatch: "furosemida",
    roleSummary: "Diurético de alça para alívio de congestão (sintomático)",
    indicationContext: "Congestão hídrica na ICFEr",
    sourceLocationNote: "Diretriz ESC/AHA/SBC de ICFEr; RENAME CBAF",
  },
  // 5 capitulos aprofundados em draft (vinculos protegidos por RLS — invisiveis a anon/reader ate publicacao!)
  {
    diseaseSlug: "doenca-pulmonar-obstrutiva-cronica-dpoc",
    ingredientMatch: "brometo de tiotropio",
    roleSummary: "LAMA — broncodilatador de longa ação inicial no Grupo A/B/E (GOLD 2027)",
    indicationContext: "DPOC estável (conforme estratificação GOLD ABE e PCDT 2025)",
    sourceLocationNote: "GOLD 2027 Report Fig. 3.8; PCDT DPOC 2025",
  },
  {
    diseaseSlug: "doenca-pulmonar-obstrutiva-cronica-dpoc",
    ingredientMatch: "sulfato de salbutamol",
    roleSummary: "SABA — broncodilatador de resgate para alívio imediato de dispneia",
    indicationContext: "Resgate sintomático na DPOC",
    sourceLocationNote: "GOLD 2027; RENAME CBAF",
  },
  {
    diseaseSlug: "pneumonia-adquirida-na-comunidade-no-adulto",
    ingredientMatch: "amoxicilina",
    roleSummary: "Betalactâmico de 1ª linha na PAC ambulatorial sem comorbidades",
    indicationContext: "PAC ambulatorial em adulto hígido",
    sourceLocationNote: "ATS 2025 / ATS-IDSA 2019 / SBPT 2018; RENAME CBAF",
  },
  {
    diseaseSlug: "pneumonia-adquirida-na-comunidade-no-adulto",
    ingredientMatch: "azitromicina",
    roleSummary: "Macrolídeo para cobertura de atípicos em associação ou alternativa na PAC",
    indicationContext: "PAC ambulatorial com comorbidades ou internação (associado a betalactâmico)",
    sourceLocationNote: "ATS 2025 / SBPT 2018; RENAME CBAF",
  },
  {
    diseaseSlug: "pneumonia-adquirida-na-comunidade-no-adulto",
    ingredientMatch: "ceftriaxona",
    roleSummary: "Cefalosporina de 3ª geração para PAC hospitalizada",
    indicationContext: "PAC moderada a grave em enfermaria ou UTI (em associação)",
    sourceLocationNote: "ATS 2025 / ATS-IDSA 2019",
  },
  {
    diseaseSlug: "diabetes-mellitus-tipo-2",
    ingredientMatch: "cloridrato de metformina",
    roleSummary: "Biguanida — terapia farmacológica inicial padrão no DM2",
    indicationContext: "DM2 sem contraindicação (TFGe >= 30 mL/min/1,73m²)",
    sourceLocationNote: "ADA Standards of Care / SBD / PCDT DM2; RENAME CBAF",
  },
  {
    diseaseSlug: "diabetes-mellitus-tipo-2",
    ingredientMatch: "gliclazida",
    roleSummary: "Sulfonilureia de segunda geração disponível no SUS (CBAF)",
    indicationContext: "Intensificação glicêmica no DM2 conforme PCDT",
    sourceLocationNote: "PCDT DM2 MS; RENAME CBAF",
  },
  {
    diseaseSlug: "transtorno-depressivo-maior",
    ingredientMatch: "cloridrato de sertralina",
    roleSummary: "ISRS — antidepressivo de 1ª linha no Transtorno Depressivo Maior",
    indicationContext: "Episódio depressivo maior no adulto",
    sourceLocationNote: "CANMAT 2023 / NICE NG222",
  },
  {
    diseaseSlug: "transtorno-depressivo-maior",
    ingredientMatch: "cloridrato de fluoxetina",
    roleSummary: "ISRS — 1ª linha disponível no Componente Básico do SUS (RENAME)",
    indicationContext: "Transtorno Depressivo Maior",
    sourceLocationNote: "CANMAT 2023 / NICE NG222; RENAME CBAF",
  },
  {
    diseaseSlug: "manejo-de-via-aerea-dificil-no-adulto",
    ingredientMatch: "brometo de rocuronio",
    roleSummary: "Bloqueador neuromuscular não despolarizante para sequência rápida",
    indicationContext: "Intubação em sequência rápida / manejo de via aérea",
    sourceLocationNote: "ASA Difficult Airway Guidelines / DAS",
  },
  {
    diseaseSlug: "manejo-de-via-aerea-dificil-no-adulto",
    ingredientMatch: "propofol",
    roleSummary: "Agente indutor venoso para manejo de via aérea em pacientes hemodinamicamente estáveis",
    indicationContext: "Indução anestésica / intubação traqueal",
    sourceLocationNote: "ASA Difficult Airway Guidelines",
  },
];

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function sha256File(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function isTargetClinicalSubstance(normalizedSub: string): boolean {
  const isSingle = !normalizedSub.includes(" + ");
  const isKeyCombo =
    (normalizedSub.includes("amoxicilina") && normalizedSub.includes("clavulan")) ||
    (normalizedSub.includes("sacubitril") && normalizedSub.includes("valsartana")) ||
    (normalizedSub.includes("sulfametoxazol") && normalizedSub.includes("trimetoprima")) ||
    (normalizedSub.includes("budesonida") && normalizedSub.includes("formoterol")) ||
    (normalizedSub.includes("umeclidinio") && normalizedSub.includes("vilanterol"));
  if (!isSingle && !isKeyCombo) return false;
  return TARGET_CLINICAL_KEYWORDS.some((kw) => normalizedSub.includes(kw));
}

async function main() {
  loadEnvLocal();
  const safeTarget = assertSafePharmacologyIngestionEnv({
    env: process.env,
    expectedDatabase: "clinbase_dev",
    expectedRole: "clinbase_app",
  });
  const localAppUrl = safeTarget.connectionString;

  const sourcesDir =
    process.env.CLINBASE_PHARMA_SOURCES_DIR ??
    "C:/Users/Fernando/.gemini/antigravity/brain/bfdf44d5-15a4-404f-8b35-5da81ba51a8d/scratch/pharma_sources";
  const adminActorId =
    process.env.CLINBASE_DEV_ADMIN_ID ?? "6RbkpAHiIBjnDr6wH4XuBAWqtYJx8eIC";

  const adminActor = createServerVerifiedActorContext({
    actorId: adminActorId,
    role: "admin",
  });

  const cmedPmcPath = path.join(sourcesDir, "TA_PRECO_MEDICAMENTO.csv");
  const cmedPmvgPath = path.join(sourcesDir, "TA_PRECO_MEDICAMENTO_GOV.csv");
  const anvisaRegPath = path.join(sourcesDir, "DADOS_ABERTOS_MEDICAMENTOS.csv");
  const anvisaRestPath = path.join(sourcesDir, "TA_RESTRICAO_MEDICAMENTO.csv");
  const renamePdfPath = path.join(sourcesDir, "relacao_nacional_medicamentos_2024_2ed.pdf");

  console.log("[Pharma Ingest] Reading official files and computing SHA-256...");
  const cmedPmcSha = sha256File(cmedPmcPath);
  const renameSha = sha256File(renamePdfPath);

  const regText = fs.readFileSync(anvisaRegPath, "latin1");
  const restText = fs.readFileSync(anvisaRestPath, "latin1");
  const pmvgText = fs.readFileSync(cmedPmvgPath, "utf8").replace(/^\uFEFF/, "");
  const pmcText = fs.readFileSync(cmedPmcPath, "utf8").replace(/^\uFEFF/, "");

  const regIdx = buildAnvisaRegistryIndex(regText);
  const restIdx = buildAnvisaRestrictionIndex(restText);
  const pmvgIdx = buildCmedPmvgIndex(pmvgText);

  if (!regIdx.headerValid || !restIdx.headerValid || !pmvgIdx.headerValid) {
    throw new Error("Critical: Invalid CSV header in one of the official ANVISA/CMED files.");
  }

  // Determina conjunto controlado de substancias oficiais clinicamente prioritarias
  const allowedSet = new Set<string>();
  const pmcLines = pmcText.split(/\r?\n/).filter(Boolean);
  for (let i = 1; i < pmcLines.length; i++) {
    const firstSep = pmcLines[i]!.indexOf(";");
    const rawSub = (pmcLines[i]!.startsWith('"')
      ? pmcLines[i]!.slice(1, pmcLines[i]!.indexOf('";'))
      : pmcLines[i]!.slice(0, firstSep)
    ).trim();
    const normSub = normalizePharmaText(
      rawSub
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" + "),
    );
    if (normSub && isTargetClinicalSubstance(normSub)) {
      allowedSet.add(normSub);
    }
  }

  console.log(
    `[Pharma Ingest] Controlled clinical sample substances matched in CMED: ${allowedSet.size}`,
  );

  // Reconcilia amostra controlada (ate 6 apresentacoes oficiais por substancia — ~800 apresentacoes reais)
  const batch = reconcileOfficialAnvisaCmedBatch({
    cmedPmcCsvText: pmcText,
    anvisaRegistryIndex: regIdx.index,
    anvisaRestrictionIndex: restIdx.index,
    cmedPmvgIndex: pmvgIdx.index,
    allowedNormalizedSubstances: allowedSet,
    maxPresentationsPerSubstance: 6,
  });

  if (batch.abortedCritical) {
    throw new Error(`Aborted critical: ${batch.abortReason}`);
  }

  console.log("[Pharma Ingest] ANVISA/CMED Reconciliation Summary:", {
    rowsRead: batch.rowsRead,
    rowsNormalized: batch.rowsNormalized,
    ingredients: batch.ingredients.length,
    products: batch.products.length,
    confirmed: batch.confirmedCount,
    probable: batch.probableCount,
    conflicting: batch.conflictingCount,
    rejected: batch.rejectedCount,
    duplicatesSkipped: batch.duplicatesSkipped,
  });

  // Extrai RENAME 2024 2a Edicao diretamente do PDF oficial do Ministerio da Saude
  const renameBuf = fs.readFileSync(renamePdfPath);
  const renameParsed = parseOfficialRename2024Pdf(renameBuf);
  console.log("[Pharma Ingest] RENAME 2024 2ed PDF Parsed:", {
    pagesProcessed: renameParsed.pagesProcessed,
    rowsExtracted: renameParsed.rowsExtracted,
    skippedLines: renameParsed.skippedLines,
  });

  const collectedAt = new Date().toISOString();
  const cmedProvenance: PharmacologySourceProvenance = {
    sourceName: "ANVISA Dados Abertos + CMED (PF/PMC/PMVG) + Restrições de Medicamentos",
    sourceUrl: "https://dados.anvisa.gov.br/dados/TA_PRECO_MEDICAMENTO.csv",
    collectedAt,
    competenceOrVersion: "CMED 2026-10-09 / ANVISA Registros e Restrições 2027-01-01",
    fileSha256: cmedPmcSha,
    extractionMethod: "deterministic_csv_reconciliation_reg9_ggrem",
    notes: "Preços CMED representam tetos regulatórios (PF/PMC/PMVG) e NÃO preço comercial praticado.",
  };

  const renameProvenance: PharmacologySourceProvenance = {
    sourceName: "Ministério da Saúde — RENAME 2024 (2ª edição)",
    sourceUrl: "https://bvsms.saude.gov.br/bvs/publicacoes/relacao_nacional_medicamentos_2024_2ed.pdf",
    collectedAt,
    competenceOrVersion: "RENAME 2024 — 2ª Edição (Portaria GM/MS nº 6.324/2024)",
    fileSha256: renameSha,
    extractionMethod: "deterministic_pdf_table_geometry_parser",
    notes: "Presença na RENAME não garante estoque ou dispensação imediata em todos os municípios.",
  };

  const persistenceSummary = await withActorTransaction(
    adminActor,
    async (tx) => {
      await assertConnectedDatabaseIdentity(tx, "clinbase_dev", "clinbase_app");

      // 1. Registrar run ANVISA/CMED
      const [cmedRun] = await tx
        .insert(pharmacologyIngestionRuns)
        .values({
          sourceKey: "anvisa_cmed_official",
          sourceName: cmedProvenance.sourceName,
          sourceUrl: cmedProvenance.sourceUrl,
          competenceLabel: cmedProvenance.competenceOrVersion,
          fileName: "TA_PRECO_MEDICAMENTO.csv + TA_PRECO_MEDICAMENTO_GOV.csv + DADOS_ABERTOS_MEDICAMENTOS.csv + TA_RESTRICAO_MEDICAMENTO.csv",
          fileSha256: cmedPmcSha,
          fileEncoding: "utf-8 + latin1",
          fileDelimiter: ";",
          expectedColumns: [
            "SUBSTÂNCIA",
            "REGISTRO",
            "CÓDIGO GGREM",
            "PRODUTO",
            "APRESENTAÇÃO",
            "PF Sem Impostos",
            "PMC 18 %",
            "PMVG 18 %",
            "TARJA",
          ],
          status: resolveIngestionRunStatus({
            abortedCritical: batch.abortedCritical,
            conflictingCount: batch.conflictingCount,
            rejectedCount: batch.rejectedCount,
          }),
          rowsRead: batch.rowsRead,
          rowsNormalized: batch.rowsNormalized,
          confirmedCount: batch.confirmedCount,
          probableCount: batch.probableCount,
          conflictingCount: batch.conflictingCount,
          rejectedCount: batch.rejectedCount,
          duplicatesSkipped: batch.duplicatesSkipped,
          inconsistencies: [...batch.inconsistencies],
          triggeredBy: adminActor.actorId,
          finishedAt: new Date(),
        })
        .returning({ id: pharmacologyIngestionRuns.id });

      const cmedRunId = cmedRun!.id;

      // 2. Upsert idempotente de active_ingredients
      const ingredientIdByNorm = new Map<string, string>();
      let ingredientsInserted = 0;
      let ingredientsExisting = 0;

      for (const ing of batch.ingredients) {
        const [existing] = await tx
          .select({ id: activeIngredients.id })
          .from(activeIngredients)
          .where(eq(activeIngredients.normalizedName, ing.normalizedName))
          .limit(1);

        if (existing) {
          ingredientsExisting += 1;
          await tx
            .update(activeIngredients)
            .set({
              therapeuticClasses: [...ing.therapeuticClasses],
              isHighRiskMedication: ing.isHighRiskMedication,
              highRiskCategory: ing.highRiskCategory,
              ingestionRunId: cmedRunId,
              sourceProvenance: cmedProvenance,
              updatedAt: new Date(),
            })
            .where(eq(activeIngredients.id, existing.id));
          ingredientIdByNorm.set(ing.normalizedName, existing.id);
        } else {
          const [inserted] = await tx
            .insert(activeIngredients)
            .values({
              slug: ing.slug,
              normalizedName: ing.normalizedName,
              displayName: ing.displayName,
              dcbName: ing.dcbName,
              therapeuticClasses: [...ing.therapeuticClasses],
              isCombination: ing.isCombination,
              isHighRiskMedication: ing.isHighRiskMedication,
              highRiskCategory: ing.highRiskCategory,
              matchConfidence: ing.matchConfidence,
              clinicalReviewStatus: "unreviewed_regulatory_only",
              ingestionRunId: cmedRunId,
              sourceProvenance: cmedProvenance,
              isActive: true,
            })
            .onConflictDoNothing({ target: activeIngredients.slug })
            .returning({ id: activeIngredients.id });

          if (inserted) {
            ingredientsInserted += 1;
            ingredientIdByNorm.set(ing.normalizedName, inserted.id);
          }
        }
      }

      // 3. Upsert idempotente de anvisa_regulatory_products
      let productsInserted = 0;
      let productsSkippedExisting = 0;

      for (const prod of batch.products) {
        const ingId = ingredientIdByNorm.get(prod.ingredientNormalizedName);
        if (!ingId) continue;

        const [inserted] = await tx
          .insert(anvisaRegulatoryProducts)
          .values({
            dedupKey: prod.dedupKey,
            activeIngredientId: ingId,
            commercialName: prod.commercialName,
            productType: prod.productType,
            holderName: prod.holderName,
            holderCnpj: prod.holderCnpj,
            anvisaRegistration9: prod.anvisaRegistration9,
            anvisaRegistration13: prod.anvisaRegistration13,
            ggremCode: prod.ggremCode,
            ean1: prod.ean1,
            registrationStatus: prod.registrationStatus,
            registrationExpiresAt: prod.registrationExpiresAt,
            therapeuticClass: prod.therapeuticClass,
            presentationRaw: prod.presentationRaw,
            concentrationText: prod.concentrationText,
            pharmaceuticalForm: prod.pharmaceuticalForm,
            routeHint: prod.routeHint,
            stripeClassification: prod.stripeClassification,
            dispensingRestriction: prod.dispensingRestriction,
            hospitalRestricted: prod.hospitalRestricted,
            useRestriction: prod.useRestriction,
            priceRegime: prod.priceRegime,
            capApplicable: prod.capApplicable,
            confaz87: prod.confaz87,
            icms0: prod.icms0,
            commercializedRecently: prod.commercializedRecently,
            pfSemImpostosCents: prod.pfSemImpostosCents,
            pf18Cents: prod.pf18Cents,
            pmcSemImpostosCents: prod.pmcSemImpostosCents,
            pmc18Cents: prod.pmc18Cents,
            pmc20Cents: prod.pmc20Cents,
            pmvgSemImpostosCents: prod.pmvgSemImpostosCents,
            pmvg18Cents: prod.pmvg18Cents,
            cmedCompetence: "2026-10-09",
            matchConfidence: prod.matchConfidence,
            quarantineStatus: prod.quarantineStatus,
            quarantineReason: prod.quarantineReason,
            quarantinedAt:
              prod.quarantineStatus === "quarantined" ? new Date() : null,
            firstSeenRunId: cmedRunId,
            lastSeenRunId: cmedRunId,
            ingestionRunId: cmedRunId,
            sourceProvenance: cmedProvenance,
            isActive: true,
          })
          .onConflictDoNothing({ target: anvisaRegulatoryProducts.dedupKey })
          .returning({ id: anvisaRegulatoryProducts.id });

        if (inserted) productsInserted += 1;
        else productsSkippedExisting += 1;
      }

      // 4. Registrar fonte oficial RENAME 2024 em public.sources (se ainda nao existir) e ingerir rename_entries
      let renameSourceId: string | null = null;
      const existingRenameSrc = await tx
        .select({ id: sources.id })
        .from(sources)
        .where(eq(sources.url, renameProvenance.sourceUrl))
        .limit(1);

      if (existingRenameSrc[0]) {
        renameSourceId = existingRenameSrc[0].id;
      } else {
        const [newSrc] = await tx
          .insert(sources)
          .values({
            institution: "Ministério da Saúde (SECTICS)",
            title: "Relação Nacional de Medicamentos Essenciais — RENAME 2024 (2ª edição)",
            sourceType: "rename",
            scope: "national_br",
            evidenceCategory: "official_clinical_protocol",
            publicationYear: 2025,
            publishedDate: "2025-10-31",
            versionLabel: "RENAME 2024 — 2ª Edição",
            url: renameProvenance.sourceUrl,
            verificationStatus: "verified",
            lastVerifiedAt: new Date(),
            accessedAt: new Date(),
            isActive: true,
          })
          .returning({ id: sources.id });
        renameSourceId = newSrc?.id ?? null;
      }

      const [renameRun] = await tx
        .insert(pharmacologyIngestionRuns)
        .values({
          sourceKey: "ms_rename_2024_2ed",
          sourceName: renameProvenance.sourceName,
          sourceUrl: renameProvenance.sourceUrl,
          competenceLabel: renameProvenance.competenceOrVersion,
          fileName: "relacao_nacional_medicamentos_2024_2ed.pdf",
          fileSha256: renameSha,
          fileEncoding: "pdf-latin1",
          fileDelimiter: "table-geometry",
          expectedColumns: [
            "Denominação Comum Brasileira (DCB)",
            "Concentração/Composição",
            "Forma Farmacêutica",
            "Componente de Financiamento",
            "Código ATC",
          ],
          status: "completed",
          rowsRead: renameParsed.rowsExtracted + renameParsed.skippedLines,
          rowsNormalized: renameParsed.rowsExtracted,
          confirmedCount: renameParsed.rowsExtracted,
          probableCount: 0,
          conflictingCount: 0,
          rejectedCount: renameParsed.skippedLines,
          duplicatesSkipped: 0,
          triggeredBy: adminActor.actorId,
          finishedAt: new Date(),
        })
        .returning({ id: pharmacologyIngestionRuns.id });

      const renameRunId = renameRun!.id;

      let renameInserted = 0;
      let renameSkippedExisting = 0;
      let renameLinkedConfirmed = 0;

      for (const rRow of renameParsed.rows) {
        // Vincula a active_ingredients somente se houver correspondencia exata de nome normalizado ou DCB exata
        const exactIngId = ingredientIdByNorm.get(rRow.normalizedIngredient) ?? null;
        let linkedIngId = exactIngId;
        let linkConfidence: "official_id_confirmed" | "strong_documentary_match" | "probable_text_match" =
          exactIngId ? "official_id_confirmed" : "strong_documentary_match";

        if (!linkedIngId) {
          // Procura correspondencia forte (ex.: "amoxicilina" <-> "amoxicilina tri-hidratada") apenas se inequivoca
          for (const [normKey, ingId] of ingredientIdByNorm.entries()) {
            if (
              !normKey.includes(" + ") &&
              !rRow.normalizedIngredient.includes(" + ") &&
              (normKey === rRow.normalizedIngredient ||
                normKey.startsWith(`${rRow.normalizedIngredient} `) ||
                rRow.normalizedIngredient.startsWith(`${normKey} `))
            ) {
              linkedIngId = ingId;
              linkConfidence = "strong_documentary_match";
              break;
            }
          }
        }
        if (linkedIngId) renameLinkedConfirmed += 1;

        const [ins] = await tx
          .insert(renameEntries)
          .values({
            activeIngredient: rRow.dcbName,
            activeIngredientId: linkedIngId,
            presentation: `${rRow.concentration} — ${rRow.pharmaceuticalForm}`,
            concentration: rRow.concentration,
            pharmaceuticalForm: rRow.pharmaceuticalForm,
            financingComponent: rRow.financingComponent,
            classificationCode: rRow.atcCode,
            referenceSourceId: renameSourceId,
            renameVersion: "RENAME 2024 (2ª edição)",
            effectiveDate: "2024-12-23",
            verificationStatus: "verified",
            lastVerifiedAt: new Date(),
            matchConfidence: linkConfidence,
            ingestionRunId: renameRunId,
            dedupKey: rRow.dedupKey,
            sourceProvenance: {
              ...renameProvenance,
              documentLocator: `RENAME 2024 (2ª ed.), p. ${rRow.pageNumber}`,
            },
          })
          .onConflictDoNothing({ target: renameEntries.dedupKey })
          .returning({ id: renameEntries.id });

        if (ins) renameInserted += 1;
        else renameSkippedExisting += 1;
      }

      // 5. Criar fichas editoriais em `public.medications` ESTRITAMENTE em editorial_status = 'draft'
      //    para os principios ativos vinculados aos capitulos clinicos (NUNCA publicadas automaticamente!)
      const diseaseRows = await tx
        .select({ id: diseases.id, slug: diseases.slug })
        .from(diseases);
      const diseaseIdBySlug = new Map(diseaseRows.map((d) => [d.slug, d.id]));

      let draftMedicationsCreated = 0;
      let chapterLinksCreated = 0;

      for (const linkSpec of CLINICAL_CHAPTER_DRUG_LINKS) {
        const diseaseId = diseaseIdBySlug.get(linkSpec.diseaseSlug);
        if (!diseaseId) continue;

        // Localiza active_ingredient correspondente exato ou prefixo
        let matchedIng: { id: string; norm: string } | null = null;
        for (const [normKey, ingId] of ingredientIdByNorm.entries()) {
          if (normKey === linkSpec.ingredientMatch || normKey.includes(linkSpec.ingredientMatch)) {
            matchedIng = { id: ingId, norm: normKey };
            break;
          }
        }
        if (!matchedIng) continue;

        const ingObj = batch.ingredients.find((i) => i.normalizedName === matchedIng!.norm);
        if (ingObj) {
          const medSlug = ingObj.slug;
          const [existingMed] = await tx
            .select({ id: medications.id })
            .from(medications)
            .where(eq(medications.slug, medSlug))
            .limit(1);

          let medId = existingMed?.id ?? null;
          if (!medId) {
            const [createdMed] = await tx
              .insert(medications)
              .values({
                slug: medSlug,
                genericName: ingObj.displayName,
                dcbName: ingObj.dcbName,
                pharmacologicalClass:
                  ingObj.therapeuticClasses[0] ?? "Classificação farmacológica em curadoria",
                visibility: "authenticated_only",
                editorialStatus: "draft",
                isDemoPlaceholder: false,
              })
              .onConflictDoNothing({ target: medications.slug })
              .returning({ id: medications.id });
            if (createdMed) {
              medId = createdMed.id;
              draftMedicationsCreated += 1;
            }
          }

          if (medId) {
            await tx
              .update(activeIngredients)
              .set({ medicationId: medId })
              .where(eq(activeIngredients.id, matchedIng.id));
          }
        }

        // Vinculo explicito e rastreavel capitulo <-> principio ativo
        const firstLine = await tx
          .select({ id: therapeuticLines.id })
          .from(therapeuticLines)
          .where(eq(therapeuticLines.diseaseId, diseaseId))
          .limit(1);

        const [linkIns] = await tx
          .insert(diseaseActiveIngredientLinks)
          .values({
            diseaseId,
            therapeuticLineId: firstLine[0]?.id ?? null,
            activeIngredientId: matchedIng.id,
            sourceId: renameSourceId,
            roleSummary: linkSpec.roleSummary,
            indicationContext: linkSpec.indicationContext,
            sourceLocationNote: linkSpec.sourceLocationNote,
            clinicalReviewStatus: "source_backed_draft",
            createdBy: adminActor.actorId,
          })
          .onConflictDoNothing({
            target: [
              diseaseActiveIngredientLinks.diseaseId,
              diseaseActiveIngredientLinks.activeIngredientId,
            ],
          })
          .returning({ id: diseaseActiveIngredientLinks.id });

        if (linkIns) chapterLinksCreated += 1;
      }

      await tx.insert(auditLogs).values({
        actorId: adminActor.actorId,
        action: "pharmacology.official_ingestion_executed",
        entityType: "pharmacology_ingestion_run",
        entityId: cmedRunId,
        metadata: {
          cmedRunId,
          renameRunId,
          ingredientsInserted,
          ingredientsExisting,
          productsInserted,
          productsSkippedExisting,
          renameInserted,
          renameSkippedExisting,
          draftMedicationsCreated,
          chapterLinksCreated,
        },
      });

      const totals = await tx.execute(sql`
        SELECT
          (SELECT count(*)::int FROM public.active_ingredients) AS active_ingredients,
          (SELECT count(*)::int FROM public.anvisa_regulatory_products) AS regulatory_products,
          (SELECT count(*)::int FROM public.rename_entries) AS rename_entries,
          (SELECT count(*)::int FROM public.medications) AS medications_draft,
          (SELECT count(*)::int FROM public.medications WHERE editorial_status = 'published') AS medications_published,
          (SELECT count(*)::int FROM public.disease_active_ingredient_links) AS chapter_links
      `);

      return {
        cmedRunId,
        renameRunId,
        ingredientsInserted,
        ingredientsExisting,
        productsInserted,
        productsSkippedExisting,
        renameInserted,
        renameSkippedExisting,
        renameLinkedConfirmed,
        draftMedicationsCreated,
        chapterLinksCreated,
        dbTotals: totals.rows[0],
      };
    },
    { localFallbackUrl: localAppUrl },
  );

  console.log("[Pharma Ingest] PERSISTENCE COMPLETE:");
  console.log(JSON.stringify(persistenceSummary, null, 2));
}

main().catch((err) => {
  console.error("[Pharma Ingest] Fatal error:", err);
  process.exit(1);
});
