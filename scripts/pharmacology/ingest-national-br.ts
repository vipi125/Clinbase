import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { desc, eq, sql } from "drizzle-orm";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import { withActorTransaction } from "@/db/runtime";
import { auditLogs } from "@/db/schema/governance";
import {
  activeIngredients,
  anvisaRegulatoryProducts,
  pharmacologyIngestionRuns,
  type PharmacologyIngestionInconsistency,
  type PharmacologySourceProvenance,
} from "@/db/schema/pharmacology";
import { renameEntries } from "@/db/schema/scientific";
import {
  buildAnvisaRegistryIndex,
  buildAnvisaRestrictionIndex,
  buildCmedPmvgIndex,
  buildOfficialDcbIndex,
  normalizePharmaText,
  reconcileOfficialAnvisaCmedBatch,
  type OfficialDcbEntry,
} from "@/services/pharmacology/ingestion-engine";
import {
  assertConnectedDatabaseIdentity,
  assertSafePharmacologyIngestionEnv,
  mergeIngredientStateForIngestion,
  mergeProductStateForIngestion,
  resolveIngestionRunStatus,
} from "@/services/pharmacology/ingestion-integrity";
import { parseOfficialRename2024Pdf } from "@/services/pharmacology/rename-pdf-parser";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function sha256File(filePath: string): string {
  return crypto
    .createHash("sha256")
    .update(fs.readFileSync(filePath))
    .digest("hex");
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

async function main() {
  loadEnvLocal();
  // F-16: Guarda explicita de ambiente (CLINBASE_DB_ENV=dev, clinbase_dev, clinbase_app, sem pooler, sem fallback silencioso)
  const safeTarget = assertSafePharmacologyIngestionEnv({
    env: process.env,
    expectedDatabase: "clinbase_dev",
    expectedRole: "clinbase_app",
  });

  const sourcesDir =
    process.argv[2] ??
    "C:/Users/Fernando/.gemini/antigravity/brain/bfdf44d5-15a4-404f-8b35-5da81ba51a8d/scratch/pharma_sources";
  const dcbCsvPath = process.argv.find((a) => a.startsWith("--dcb-csv="))?.slice(10);

  const cmedPath = path.join(sourcesDir, "TA_PRECO_MEDICAMENTO.csv");
  const pmvgPath = path.join(sourcesDir, "TA_PRECO_MEDICAMENTO_GOV.csv");
  const anvisaPath = path.join(sourcesDir, "DADOS_ABERTOS_MEDICAMENTOS.csv");
  const restrPath = path.join(sourcesDir, "TA_RESTRICAO_MEDICAMENTO.csv");
  const renamePdfPath = path.join(
    sourcesDir,
    "relacao_nacional_medicamentos_2024_2ed.pdf",
  );

  // 1. Parse em staging de todos os arquivos oficiais
  console.log(
    `[NATIONAL INGEST] Alvo validado: ${safeTarget.database} (${safeTarget.username}@${safeTarget.host}). Lendo staging...`,
  );
  const anvisaCsv = fs.readFileSync(anvisaPath, "latin1");
  const restrCsv = fs.readFileSync(restrPath, "latin1");
  const pmvgCsv = fs.readFileSync(pmvgPath, "utf8");
  const cmedCsv = fs.readFileSync(cmedPath, "utf8");
  const renamePdf = fs.readFileSync(renamePdfPath);

  const anvisaReg = buildAnvisaRegistryIndex(anvisaCsv);
  const anvisaRestr = buildAnvisaRestrictionIndex(restrCsv);
  const cmedPmvg = buildCmedPmvgIndex(pmvgCsv);
  if (!anvisaReg.headerValid || !anvisaRestr.headerValid || !cmedPmvg.headerValid) {
    throw new Error("Cabeçalho inválido em um dos arquivos oficiais ANVISA/CMED.");
  }

  let officialDcbIndex: Map<string, OfficialDcbEntry> | undefined;
  let dcbSourceVersionLabel: string | undefined;
  const hasDcbFile = Boolean(dcbCsvPath);
  if (dcbCsvPath) {
    if (!fs.existsSync(dcbCsvPath)) {
      throw new Error(`Arquivo DCB informado em --dcb-csv não encontrado: ${dcbCsvPath}`);
    }
    const dcbParsed = buildOfficialDcbIndex(fs.readFileSync(dcbCsvPath, "utf8"));
    if (!dcbParsed.headerValid) {
      throw new Error("Cabeçalho inválido no arquivo oficial DCB fornecido.");
    }
    officialDcbIndex = dcbParsed.index;
    dcbSourceVersionLabel = path.basename(dcbCsvPath);
  }

  // Extrai RENAME 2024 antes da reconciliacao para classificar official_rename_name com rigor
  const renameParsed = parseOfficialRename2024Pdf(renamePdf);
  const renameNormSet = new Set<string>();
  for (const r of renameParsed.rows) {
    renameNormSet.add(r.normalizedIngredient);
  }

  const batch = reconcileOfficialAnvisaCmedBatch({
    cmedPmcCsvText: cmedCsv,
    anvisaRegistryIndex: anvisaReg.index,
    anvisaRestrictionIndex: anvisaRestr.index,
    cmedPmvgIndex: cmedPmvg.index,
    officialDcbIndex,
    renameNormalizedSet: renameNormSet,
    dcbSourceVersionLabel,
  });

  if (batch.abortedCritical) {
    throw new Error(`Ingestão abortada criticamente: ${batch.abortReason}`);
  }

  const cmedSha = sha256File(cmedPath);
  const nowIso = new Date().toISOString();
  const cmedCompetenceLabel = "09/10/2026";
  const cmedProvenance: PharmacologySourceProvenance = {
    sourceName:
      "ANVISA Dados Abertos + CMED (PF/PMC/PMVG) + Restrições de Medicamentos — expansão nacional",
    sourceUrl: "https://dados.anvisa.gov.br/dados/TA_PRECO_MEDICAMENTO.csv",
    collectedAt: nowIso,
    competenceOrVersion: "CMED 2026-10-09 / ANVISA Registros e Restrições 2027-01-01",
    fileSha256: cmedSha,
    extractionMethod: "deterministic_csv_reconciliation_reg9_ggrem",
    notes:
      "Preços CMED representam tetos regulatórios (PF/PMC/PMVG) e NÃO preço comercial praticado.",
  };

  const adminActorId =
    process.env.CLINBASE_DEV_ADMIN_ID ?? "6RbkpAHiIBjnDr6wH4XuBAWqtYJx8eIC";
  const adminActor = createServerVerifiedActorContext({
    actorId: adminActorId,
    role: "admin",
  });

  console.log(
    `[NATIONAL INGEST] Staging concluído: ${batch.ingredients.length} princípios ativos, ${batch.products.length} apresentações (${batch.confirmedCount} confirmadas, ${batch.probableCount} prováveis/quarentena, ${batch.conflictingCount} conflitantes/quarentena, ${batch.rejectedCount} rejeitadas).`,
  );

  let summary;
  try {
    summary = await withActorTransaction(
    adminActor,
    async (tx) => {
      // F-16: Comprova identidade real da sessao PostgreSQL antes de qualquer escrita
      await assertConnectedDatabaseIdentity(tx, "clinbase_dev", "clinbase_app");

      const [prevRun] = await tx
        .select({ id: pharmacologyIngestionRuns.id })
        .from(pharmacologyIngestionRuns)
        .where(eq(pharmacologyIngestionRuns.sourceKey, "cmed_anvisa_national_full"))
        .orderBy(desc(pharmacologyIngestionRuns.startedAt))
        .limit(1);

      const [runRow] = await tx
        .insert(pharmacologyIngestionRuns)
        .values({
          sourceKey: "cmed_anvisa_national_full",
          sourceName:
            "Expansão Nacional Completa ANVISA + CMED (PF/PMC/PMVG) + Restrições + RENAME 2024",
          sourceUrl: "https://dados.anvisa.gov.br/dados/TA_PRECO_MEDICAMENTO.csv",
          competenceLabel: "CMED 09/10/2026 · ANVISA 01/01/2027 · RENAME 2024 2ª ed.",
          fileName: "TA_PRECO_MEDICAMENTO.csv",
          fileSha256: cmedSha,
          fileEncoding: "utf-8",
          fileDelimiter: ";",
          expectedColumns: [
            "SUBSTÂNCIA",
            "LABORATÓRIO",
            "REGISTRO",
            "CÓDIGO GGREM",
            "PRODUTO",
            "APRESENTAÇÃO",
            "PF 18%",
            "PMC 18%",
            "PMVG 18%",
            "TARJA",
          ],
          status: "running",
          rowsRead: batch.rowsRead,
          rowsNormalized: batch.rowsNormalized,
          confirmedCount: batch.confirmedCount,
          probableCount: batch.probableCount,
          conflictingCount: batch.conflictingCount,
          rejectedCount: batch.rejectedCount,
          duplicatesSkipped: batch.duplicatesSkipped,
          inconsistencies: batch.inconsistencies.slice(0, 150),
          triggeredBy: adminActorId,
        })
        .returning({ id: pharmacologyIngestionRuns.id });

      const runId = runRow!.id;
      const runInconsistencies: PharmacologyIngestionInconsistency[] = [
        ...batch.inconsistencies.slice(0, 150),
      ];

      // F-02 & F-08: Carrega estado completo de active_ingredients (incluindo DCB e name_history)
      const existingIngs = await tx
        .select({
          id: activeIngredients.id,
          normalizedName: activeIngredients.normalizedName,
          slug: activeIngredients.slug,
          displayName: activeIngredients.displayName,
          dcbName: activeIngredients.dcbName,
          dcbCode: activeIngredients.dcbCode,
          matchConfidence: activeIngredients.matchConfidence,
          identityClassification: activeIngredients.identityClassification,
          identityVerificationMethod: activeIngredients.identityVerificationMethod,
          identitySourceVersion: activeIngredients.identitySourceVersion,
          identityVerifiedAt: activeIngredients.identityVerifiedAt,
          nameHistory: activeIngredients.nameHistory,
        })
        .from(activeIngredients);

      const existingIngByNorm = new Map(
        existingIngs.map((i) => [i.normalizedName, i]),
      );
      const existingSlugs = new Set(existingIngs.map((i) => i.slug));

      let ingredientsInserted = 0;
      let ingredientsUpdated = 0;
      let ingredientsUnchanged = 0;
      let dcbDivergencesCount = 0;

      const ingChunks = chunkArray(batch.ingredients, 250);
      for (const chunk of ingChunks) {
        const values = chunk.map((ing) => {
          const prev = existingIngByNorm.get(ing.normalizedName) ?? null;
          let finalSlug = prev?.slug ?? ing.slug;
          if (!prev && existingSlugs.has(finalSlug)) {
            const h = crypto
              .createHash("sha256")
              .update(ing.normalizedName)
              .digest("hex")
              .slice(0, 8);
            finalSlug = `${finalSlug.slice(0, 110)}-${h}`;
          }
          existingSlugs.add(finalSlug);

          const merged = mergeIngredientStateForIngestion({
            existing: prev,
            incoming: {
              displayName: ing.displayName,
              dcbName: ing.dcbName,
              dcbCode: ing.dcbCode,
              matchConfidence: ing.matchConfidence,
              identityClassification: ing.identityClassification,
              identityVerificationMethod: ing.identityVerificationMethod,
              identitySourceVersion: ing.identitySourceVersion,
            },
            hasDcbFile,
            runId,
            sourceName: cmedProvenance.sourceName,
            referenceDate: cmedProvenance.competenceOrVersion,
            recordedAtIso: nowIso,
          });

          if (merged.dcbDivergence) {
            dcbDivergencesCount += 1;
            if (runInconsistencies.length < 200) {
              runInconsistencies.push(merged.dcbDivergence);
            }
          }

          if (!prev) ingredientsInserted += 1;
          else if (merged.changed || merged.historyAppended) ingredientsUpdated += 1;
          else ingredientsUnchanged += 1;

          return {
            slug: finalSlug,
            normalizedName: ing.normalizedName,
            displayName: merged.displayName,
            dcbName: merged.dcbName,
            dcbCode: merged.dcbCode,
            therapeuticClasses: [...ing.therapeuticClasses],
            specialtyTags: [...ing.specialtyTags],
            isCombination: ing.isCombination,
            isHighRiskMedication: ing.isHighRiskMedication,
            highRiskCategory: ing.highRiskCategory,
            matchConfidence: merged.matchConfidence,
            identityClassification: merged.identityClassification,
            identityVerificationMethod: merged.identityVerificationMethod,
            identitySourceVersion: merged.identitySourceVersion,
            identityVerifiedAt: merged.identityVerifiedAt,
            nameHistory: [...merged.nameHistory],
            ingestionRunId: runId,
            sourceProvenance: cmedProvenance,
            isActive: true,
          };
        });

        await tx
          .insert(activeIngredients)
          .values(values)
          .onConflictDoUpdate({
            target: activeIngredients.normalizedName,
            set: {
              displayName: sql`excluded.display_name`,
              dcbName: sql`excluded.dcb_name`,
              dcbCode: sql`excluded.dcb_code`,
              therapeuticClasses: sql`excluded.therapeutic_classes`,
              specialtyTags: sql`excluded.specialty_tags`,
              isCombination: sql`excluded.is_combination`,
              isHighRiskMedication: sql`excluded.is_high_risk_medication`,
              highRiskCategory: sql`excluded.high_risk_category`,
              matchConfidence: sql`excluded.match_confidence`,
              identityClassification: sql`excluded.identity_classification`,
              identityVerificationMethod: sql`excluded.identity_verification_method`,
              identitySourceVersion: sql`excluded.identity_source_version`,
              identityVerifiedAt: sql`excluded.identity_verified_at`,
              nameHistory: sql`excluded.name_history`,
              ingestionRunId: sql`excluded.ingestion_run_id`,
              sourceProvenance: sql`excluded.source_provenance`,
              updatedAt: sql`now()`,
            },
          });
      }

      const allIngs = await tx
        .select({
          id: activeIngredients.id,
          normalizedName: activeIngredients.normalizedName,
        })
        .from(activeIngredients);
      const ingIdByNorm = new Map(
        allIngs.map((i) => [i.normalizedName, i.id]),
      );

      // F-02, F-08 & F-16: Carrega estado completo de anvisa_regulatory_products
      const existingProds = await tx
        .select({
          dedupKey: anvisaRegulatoryProducts.dedupKey,
          activeIngredientId: anvisaRegulatoryProducts.activeIngredientId,
          commercialName: anvisaRegulatoryProducts.commercialName,
          holderName: anvisaRegulatoryProducts.holderName,
          anvisaRegistration9: anvisaRegulatoryProducts.anvisaRegistration9,
          anvisaRegistration13: anvisaRegulatoryProducts.anvisaRegistration13,
          ggremCode: anvisaRegulatoryProducts.ggremCode,
          ean1: anvisaRegulatoryProducts.ean1,
          registrationStatus: anvisaRegulatoryProducts.registrationStatus,
          registrationExpiresAt: anvisaRegulatoryProducts.registrationExpiresAt,
          presentationRaw: anvisaRegulatoryProducts.presentationRaw,
          stripeClassification: anvisaRegulatoryProducts.stripeClassification,
          dispensingRestriction: anvisaRegulatoryProducts.dispensingRestriction,
          hospitalRestricted: anvisaRegulatoryProducts.hospitalRestricted,
          pf18Cents: anvisaRegulatoryProducts.pf18Cents,
          pmc18Cents: anvisaRegulatoryProducts.pmc18Cents,
          pmvg18Cents: anvisaRegulatoryProducts.pmvg18Cents,
          cmedCompetence: anvisaRegulatoryProducts.cmedCompetence,
          matchConfidence: anvisaRegulatoryProducts.matchConfidence,
          quarantineStatus: anvisaRegulatoryProducts.quarantineStatus,
          quarantineReason: anvisaRegulatoryProducts.quarantineReason,
          quarantineAuditNote: anvisaRegulatoryProducts.quarantineAuditNote,
          quarantinedAt: anvisaRegulatoryProducts.quarantinedAt,
          quarantineResolvedAt: anvisaRegulatoryProducts.quarantineResolvedAt,
          quarantineResolvedBy: anvisaRegulatoryProducts.quarantineResolvedBy,
          regulatoryHistory: anvisaRegulatoryProducts.regulatoryHistory,
        })
        .from(anvisaRegulatoryProducts);

      const existingProdMap = new Map(
        existingProds.map((p) => [p.dedupKey, p]),
      );

      let productsInserted = 0;
      let productsUpdated = 0;
      let productsUnchanged = 0;
      let newlyQuarantined = 0;
      const seenInThisRun = new Set<string>();

      const prodChunks = chunkArray(batch.products, 350);
      for (const chunk of prodChunks) {
        const values = chunk
          .map((p) => {
            const aiId = ingIdByNorm.get(p.ingredientNormalizedName);
            if (!aiId) return null;
            seenInThisRun.add(p.dedupKey);
            const prev = existingProdMap.get(p.dedupKey) ?? null;

            const merged = mergeProductStateForIngestion({
              existing: prev,
              incoming: {
                activeIngredientId: aiId,
                commercialName: p.commercialName,
                holderName: p.holderName,
                anvisaRegistration9: p.anvisaRegistration9,
                anvisaRegistration13: p.anvisaRegistration13,
                ggremCode: p.ggremCode,
                ean1: p.ean1,
                registrationStatus: p.registrationStatus,
                registrationExpiresAt: p.registrationExpiresAt,
                presentationRaw: p.presentationRaw,
                stripeClassification: p.stripeClassification,
                dispensingRestriction: p.dispensingRestriction,
                hospitalRestricted: p.hospitalRestricted,
                pf18Cents: p.pf18Cents,
                pmc18Cents: p.pmc18Cents,
                pmvg18Cents: p.pmvg18Cents,
                cmedCompetence: cmedCompetenceLabel,
                matchConfidence: p.matchConfidence,
                quarantineStatus: p.quarantineStatus,
                quarantineReason: p.quarantineReason,
              },
              runId,
              sourceName: cmedProvenance.sourceName,
              competenceLabel: cmedCompetenceLabel,
              recordedAtIso: nowIso,
            });

            if (!prev) {
              productsInserted += 1;
            } else if (merged.changed) {
              productsUpdated += 1;
            } else {
              productsUnchanged += 1;
            }
            if (merged.newlyQuarantined) {
              newlyQuarantined += 1;
            }

            return {
              dedupKey: p.dedupKey,
              activeIngredientId: aiId,
              commercialName: p.commercialName,
              productType: p.productType,
              holderName: p.holderName,
              holderCnpj: p.holderCnpj,
              anvisaRegistration9: p.anvisaRegistration9,
              anvisaRegistration13: p.anvisaRegistration13,
              ggremCode: p.ggremCode,
              ean1: p.ean1,
              registrationStatus: p.registrationStatus,
              registrationExpiresAt: p.registrationExpiresAt,
              therapeuticClass: p.therapeuticClass,
              presentationRaw: p.presentationRaw,
              concentrationText: p.concentrationText,
              pharmaceuticalForm: p.pharmaceuticalForm,
              routeHint: p.routeHint,
              stripeClassification: p.stripeClassification,
              dispensingRestriction: p.dispensingRestriction,
              hospitalRestricted: p.hospitalRestricted,
              useRestriction: p.useRestriction,
              priceRegime: p.priceRegime,
              capApplicable: p.capApplicable,
              confaz87: p.confaz87,
              icms0: p.icms0,
              commercializedRecently: p.commercializedRecently,
              pfSemImpostosCents: p.pfSemImpostosCents,
              pf18Cents: p.pf18Cents,
              pmcSemImpostosCents: p.pmcSemImpostosCents,
              pmc18Cents: p.pmc18Cents,
              pmc20Cents: p.pmc20Cents,
              pmvgSemImpostosCents: p.pmvgSemImpostosCents,
              pmvg18Cents: p.pmvg18Cents,
              cmedCompetence: cmedCompetenceLabel,
              matchConfidence: merged.matchConfidence,
              quarantineStatus: merged.quarantineStatus,
              quarantineReason: merged.quarantineReason,
              quarantineAuditNote: merged.quarantineAuditNote,
              quarantinedAt: merged.quarantinedAt,
              quarantineResolvedAt: merged.quarantineResolvedAt,
              quarantineResolvedBy: merged.quarantineResolvedBy,
              regulatoryHistory: [...merged.regulatoryHistory],
              firstSeenRunId: runId,
              lastSeenRunId: runId,
              ingestionRunId: runId,
              sourceProvenance: cmedProvenance,
              isActive: true,
            };
          })
          .filter((v): v is NonNullable<typeof v> => v !== null);

        if (values.length === 0) continue;

        await tx
          .insert(anvisaRegulatoryProducts)
          .values(values)
          .onConflictDoUpdate({
            target: anvisaRegulatoryProducts.dedupKey,
            set: {
              activeIngredientId: sql`excluded.active_ingredient_id`,
              commercialName: sql`excluded.commercial_name`,
              productType: sql`excluded.product_type`,
              holderName: sql`excluded.holder_name`,
              holderCnpj: sql`excluded.holder_cnpj`,
              anvisaRegistration9: sql`excluded.anvisa_registration_9`,
              anvisaRegistration13: sql`excluded.anvisa_registration_13`,
              ggremCode: sql`excluded.ggrem_code`,
              ean1: sql`excluded.ean1`,
              registrationStatus: sql`excluded.registration_status`,
              registrationExpiresAt: sql`excluded.registration_expires_at`,
              therapeuticClass: sql`excluded.therapeutic_class`,
              presentationRaw: sql`excluded.presentation_raw`,
              concentrationText: sql`excluded.concentration_text`,
              pharmaceuticalForm: sql`excluded.pharmaceutical_form`,
              routeHint: sql`excluded.route_hint`,
              stripeClassification: sql`excluded.stripe_classification`,
              dispensingRestriction: sql`excluded.dispensing_restriction`,
              hospitalRestricted: sql`excluded.hospital_restricted`,
              useRestriction: sql`excluded.use_restriction`,
              priceRegime: sql`excluded.price_regime`,
              capApplicable: sql`excluded.cap_applicable`,
              confaz87: sql`excluded.confaz_87`,
              icms0: sql`excluded.icms_0`,
              commercializedRecently: sql`excluded.commercialized_recently`,
              pfSemImpostosCents: sql`excluded.pf_sem_impostos_cents`,
              pf18Cents: sql`excluded.pf_18_cents`,
              pmcSemImpostosCents: sql`excluded.pmc_sem_impostos_cents`,
              pmc18Cents: sql`excluded.pmc_18_cents`,
              pmc20Cents: sql`excluded.pmc_20_cents`,
              pmvgSemImpostosCents: sql`excluded.pmvg_sem_impostos_cents`,
              pmvg18Cents: sql`excluded.pmvg_18_cents`,
              cmedCompetence: sql`excluded.cmed_competence`,
              // Defesa adicional em SQL (F-02 & F-16): preserva match_confidence e quarentena de decisoes humanas e quarentenas ativas
              matchConfidence: sql`CASE WHEN ${anvisaRegulatoryProducts.quarantineStatus} IN ('resolved_confirmed', 'resolved_rejected') THEN ${anvisaRegulatoryProducts.matchConfidence} ELSE excluded.match_confidence END`,
              quarantineStatus: sql`CASE WHEN ${anvisaRegulatoryProducts.quarantineStatus} IN ('resolved_confirmed', 'resolved_rejected', 'quarantined') THEN ${anvisaRegulatoryProducts.quarantineStatus} ELSE excluded.quarantine_status END`,
              quarantineReason: sql`CASE WHEN ${anvisaRegulatoryProducts.quarantineStatus} IN ('resolved_confirmed', 'resolved_rejected') THEN ${anvisaRegulatoryProducts.quarantineReason} ELSE COALESCE(${anvisaRegulatoryProducts.quarantineReason}, excluded.quarantine_reason) END`,
              quarantinedAt: sql`COALESCE(${anvisaRegulatoryProducts.quarantinedAt}, excluded.quarantined_at)`,
              regulatoryHistory: sql`excluded.regulatory_history`,
              lastSeenRunId: sql`excluded.last_seen_run_id`,
              ingestionRunId: sql`excluded.ingestion_run_id`,
              sourceProvenance: sql`excluded.source_provenance`,
              updatedAt: sql`now()`,
            },
          });
      }

      // Vincula RENAME 2024 a todos os principios ativos nacionais (match exato ou por sal/base)
      const allRename = await tx
        .select({
          id: renameEntries.id,
          activeIngredient: renameEntries.activeIngredient,
          activeIngredientId: renameEntries.activeIngredientId,
        })
        .from(renameEntries);

      let renameLinkedNow = 0;
      let renameLinkedTotal = 0;
      const saltPrefixes = [
        "cloridrato de ",
        "maleato de ",
        "sulfato de ",
        "fosfato de ",
        "tartarato de ",
        "succinato de ",
        "fumarato de ",
        "hemifumarato de ",
        "mesilato de ",
        "besilato de ",
        "citrato de ",
        "brometo de ",
        "acetato de ",
        "sodio ",
      ];

      const baseSaltToIngId = new Map<string, string>();
      for (const [norm, id] of ingIdByNorm.entries()) {
        for (const pfx of saltPrefixes) {
          if (norm.startsWith(pfx)) {
            const stripped = norm.slice(pfx.length).trim();
            if (stripped && !baseSaltToIngId.has(stripped)) {
              baseSaltToIngId.set(stripped, id);
            }
          }
        }
        if (norm.endsWith(" potassica") || norm.endsWith(" sodica") || norm.endsWith(" calcica")) {
          const stripped = norm.replace(/\s+(potassica|sodica|calcica)$/, "").trim();
          if (stripped && !baseSaltToIngId.has(stripped)) {
            baseSaltToIngId.set(stripped, id);
          }
        }
      }

      for (const r of allRename) {
        const norm = normalizePharmaText(r.activeIngredient);
        const matchedId = ingIdByNorm.get(norm) ?? baseSaltToIngId.get(norm) ?? null;
        if (matchedId) {
          renameLinkedTotal += 1;
          if (r.activeIngredientId !== matchedId) {
            await tx
              .update(renameEntries)
              .set({ activeIngredientId: matchedId, updatedAt: new Date() })
              .where(eq(renameEntries.id, r.id));
            renameLinkedNow += 1;
          }
        }
      }

      let missingFromLatest = 0;
      for (const prevKey of existingProdMap.keys()) {
        if (!seenInThisRun.has(prevKey)) missingFromLatest += 1;
      }

      const diffSummary = {
        previousRunId: prevRun?.id ?? null,
        inserted: productsInserted,
        updated: productsUpdated,
        unchanged: productsUnchanged,
        newlyQuarantined,
        missingFromLatest,
      };

      const terminalStatus = resolveIngestionRunStatus({
        abortedCritical: batch.abortedCritical,
        conflictingCount: batch.conflictingCount,
        rejectedCount: batch.rejectedCount,
        dcbDivergencesCount,
      });

      await tx
        .update(pharmacologyIngestionRuns)
        .set({
          status: terminalStatus,
          inconsistencies: runInconsistencies,
          diffSummary,
          finishedAt: new Date(),
        })
        .where(eq(pharmacologyIngestionRuns.id, runId));

      await tx.insert(auditLogs).values({
        actorId: adminActorId,
        action: "pharmacology_national_ingestion_completed",
        entityType: "pharmacology_ingestion_run",
        entityId: runId,
        metadata: {
          status: terminalStatus,
          ingredientsTotal: batch.ingredients.length,
          ingredientsInserted,
          ingredientsUpdated,
          ingredientsUnchanged,
          dcbDivergencesCount,
          productsTotal: batch.products.length,
          diffSummary,
          renameLinkedTotal,
          renameLinkedNow,
        },
      });

      return {
        runId,
        status: terminalStatus,
        ingredientsTotal: batch.ingredients.length,
        ingredientsInserted,
        ingredientsUpdated,
        ingredientsUnchanged,
        dcbDivergencesCount,
        productsTotal: batch.products.length,
        confirmedCount: batch.confirmedCount,
        probableCount: batch.probableCount,
        conflictingQuarantined: batch.conflictingCount,
        rejectedCount: batch.rejectedCount,
        diffSummary,
        renameTotal: allRename.length,
        renameLinkedTotal,
        renameLinkedNow,
      };
    },
    { localFallbackUrl: safeTarget.connectionString },
  );
  } catch (err) {
    // F-16E: Registra execucao interrompida/fatal como 'failed' (transacao principal sofreu rollback atomico)
    const errMsg = err instanceof Error ? err.message : String(err);
    try {
      await withActorTransaction(
        adminActor,
        async (tx) => {
          await assertConnectedDatabaseIdentity(tx, "clinbase_dev", "clinbase_app");
          await tx.insert(pharmacologyIngestionRuns).values({
            sourceKey: "cmed_anvisa_national_full",
            sourceName:
              "Expansão Nacional Completa ANVISA + CMED (PF/PMC/PMVG) + Restrições + RENAME 2024",
            sourceUrl: "https://dados.anvisa.gov.br/dados/TA_PRECO_MEDICAMENTO.csv",
            competenceLabel:
              "CMED 09/10/2026 · ANVISA 01/01/2027 · RENAME 2024 2ª ed.",
            fileName: "TA_PRECO_MEDICAMENTO.csv",
            fileSha256: cmedSha,
            fileEncoding: "utf-8",
            fileDelimiter: ";",
            expectedColumns: [
              "SUBSTÂNCIA",
              "LABORATÓRIO",
              "REGISTRO",
              "CÓDIGO GGREM",
              "PRODUTO",
              "APRESENTAÇÃO",
              "PF 18%",
              "PMC 18%",
              "PMVG 18%",
              "TARJA",
            ],
            status: resolveIngestionRunStatus({ fatalError: true }),
            rowsRead: batch.rowsRead,
            rowsNormalized: 0,
            confirmedCount: 0,
            probableCount: 0,
            conflictingCount: batch.conflictingCount,
            rejectedCount: batch.rejectedCount,
            duplicatesSkipped: batch.duplicatesSkipped,
            inconsistencies: [
              {
                code: "INGESTION_INTERRUPTED_FATAL",
                severity: "error",
                message: `Execução interrompida (rollback aplicado): ${errMsg.slice(0, 500)}`,
              },
            ],
            triggeredBy: adminActorId,
            finishedAt: new Date(),
          });
        },
        { localFallbackUrl: safeTarget.connectionString },
      );
    } catch {
      // Nao mascarar o erro original caso o banco esteja indisponivel
    }
    throw err;
  }

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error("NATIONAL_INGEST_FAIL:", err);
  process.exit(1);
});
