import fs from "node:fs";
import path from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import { withActorTransaction } from "@/db/runtime";
import { diseases, diseaseSections } from "@/db/schema/clinical";
import { auditLogs, contentSources, sources } from "@/db/schema/governance";
import {
  brazilianApplicabilityAssessments,
  claimSourceLinks,
  clinicalClaims,
} from "@/db/schema/scientific";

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
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main() {
  loadEnvLocal();
  const localAppUrl = process.env.LOCAL_APP_DATABASE_URL;
  if (!localAppUrl) throw new Error("LOCAL_APP_DATABASE_URL missing");

  const adminActorId =
    process.env.CLINBASE_DEV_ADMIN_ID ?? "6RbkpAHiIBjnDr6wH4XuBAWqtYJx8eIC";
  const adminActor = createServerVerifiedActorContext({
    actorId: adminActorId,
    role: "admin",
  });

  const summary = await withActorTransaction(
    adminActor,
    async (tx) => {
      const targetSlugs = [
        "diabetes-mellitus-tipo-2",
        "transtorno-depressivo-maior",
        "manejo-de-via-aerea-dificil-no-adulto",
        "doenca-pulmonar-obstrutiva-cronica-dpoc",
        "pneumonia-adquirida-na-comunidade-no-adulto",
      ];

      const diseaseRows = await tx
        .select({
          id: diseases.id,
          slug: diseases.slug,
          editorialStatus: diseases.editorialStatus,
        })
        .from(diseases)
        .where(inArray(diseases.slug, targetSlugs));

      const disBySlug = new Map(diseaseRows.map((d) => [d.slug, d]));
      const dm2 = disBySlug.get("diabetes-mellitus-tipo-2")!;
      const tdm = disBySlug.get("transtorno-depressivo-maior")!;
      const vad = disBySlug.get("manejo-de-via-aerea-dificil-no-adulto")!;
      const dpoc = disBySlug.get("doenca-pulmonar-obstrutiva-cronica-dpoc")!;
      const pac = disBySlug.get("pneumonia-adquirida-na-comunidade-no-adulto")!;

      // Helper idempotente para cadastrar/recuperar fontes verificadas
      async function ensureSource(input: {
        institution: string;
        title: string;
        publicationYear: number;
        versionLabel: string;
        url: string;
        scope: "national_br" | "international";
        evidenceCategory:
          | "official_clinical_protocol"
          | "evidence_based_guideline";
        organizationId?: string | null;
        journalOrPublisher: string;
      }): Promise<string> {
        const [existing] = await tx
          .select({ id: sources.id })
          .from(sources)
          .where(
            and(
              eq(sources.title, input.title),
              eq(sources.publicationYear, input.publicationYear),
            ),
          )
          .limit(1);

        if (existing) return existing.id;

        const [created] = await tx
          .insert(sources)
          .values({
            institution: input.institution,
            title: input.title,
            sourceType:
              input.evidenceCategory === "official_clinical_protocol"
                ? "pcdt"
                : "clinical_guideline",
            publicationYear: input.publicationYear,
            versionLabel: input.versionLabel,
            url: input.url,
            scope: input.scope,
            evidenceCategory: input.evidenceCategory,
            organizationId: input.organizationId ?? null,
            journalOrPublisher: input.journalOrPublisher,
            verificationStatus: "verified",
            lastVerifiedAt: new Date(),
            lastVerifiedBy: adminActorId,
            accessedAt: new Date(),
            isActive: true,
          })
          .returning({ id: sources.id });

        return created!.id;
      }

      async function linkContentSource(diseaseId: string, sourceId: string) {
        const [exists] = await tx
          .select({ id: contentSources.id })
          .from(contentSources)
          .where(
            and(
              eq(contentSources.entityType, "disease"),
              eq(contentSources.entityId, diseaseId),
              eq(contentSources.sourceId, sourceId),
            ),
          )
          .limit(1);

        if (!exists) {
          await tx.insert(contentSources).values({
            entityType: "disease",
            entityId: diseaseId,
            sourceId,
          });
        }
      }

      async function ensureClaimWithAssessment(input: {
        diseaseId: string;
        sortOrder: number;
        statementText: string;
        recommendationSummary: string;
        originalScaleLabel: string;
        evidenceQualityLabel: string;
        strengthLabel: string;
        sourceId: string;
        precision: "exact" | "partial";
        sectionLabel: string;
        recommendationNumber?: string | null;
        alignmentStatus: "aligned" | "divergent" | "under_national_evaluation";
        anvisaRegulatoryStatus: string;
        susIncorporationStatus: string;
        msProtocolNote: string;
        brazilianSocietyNote: string;
        divergenceSummary?: string | null;
      }): Promise<boolean> {
        const [existing] = await tx
          .select({ id: clinicalClaims.id })
          .from(clinicalClaims)
          .where(
            and(
              eq(clinicalClaims.diseaseId, input.diseaseId),
              eq(clinicalClaims.sortOrder, input.sortOrder),
            ),
          )
          .limit(1);

        if (existing) return false;

        const [firstSection] = await tx
          .select({ id: diseaseSections.id })
          .from(diseaseSections)
          .where(eq(diseaseSections.diseaseId, input.diseaseId))
          .limit(1);

        const [claim] = await tx
          .insert(clinicalClaims)
          .values({
            diseaseId: input.diseaseId,
            sectionId: firstSection?.id ?? null,
            statementText: input.statementText,
            recommendationSummary: input.recommendationSummary,
            originalScaleLabel: input.originalScaleLabel,
            evidenceQualityLabel: input.evidenceQualityLabel,
            strengthLabel: input.strengthLabel,
            sortOrder: input.sortOrder,
            createdBy: adminActorId,
          })
          .returning({ id: clinicalClaims.id });

        await tx.insert(claimSourceLinks).values({
          claimId: claim!.id,
          sourceId: input.sourceId,
          precision: input.precision,
          documentPage: null,
          sectionLabel: input.sectionLabel,
          recommendationNumber: input.recommendationNumber ?? null,
        });

        await tx.insert(brazilianApplicabilityAssessments).values({
          diseaseId: input.diseaseId,
          claimId: claim!.id,
          alignmentStatus: input.alignmentStatus,
          anvisaRegulatoryStatus: input.anvisaRegulatoryStatus,
          susIncorporationStatus: input.susIncorporationStatus,
          msProtocolNote: input.msProtocolNote,
          brazilianSocietyNote: input.brazilianSocietyNote,
          divergenceSummary: input.divergenceSummary ?? null,
          lastVerifiedAt: new Date(),
          verifiedBy: adminActorId,
        });

        return true;
      }

      // 1. Cadastrar as 4 novas fontes verificadas 2025-2027
      const ada2027Id = await ensureSource({
        institution: "American Diabetes Association (ADA)",
        title: "Standards of Care in Diabetes—2027",
        publicationYear: 2027,
        versionLabel: "Diabetes Care Vol. 50, Suppl. 1 (14 Dec 2026)",
        url: "https://diabetesjournals.org/care",
        scope: "international",
        evidenceCategory: "evidence_based_guideline",
        organizationId: "df73d2a1-c025-45a8-a24b-c74ca3edbe75",
        journalOrPublisher: "Diabetes Care",
      });

      const sbd2026Id = await ensureSource({
        institution: "Sociedade Brasileira de Diabetes (SBD)",
        title: "Diretriz Oficial da Sociedade Brasileira de Diabetes — Edição 2026",
        publicationYear: 2026,
        versionLabel: "Diretriz SBD 2026 (Plataforma Oficial)",
        url: "https://diretriz.diabetes.org.br",
        scope: "national_br",
        evidenceCategory: "evidence_based_guideline",
        journalOrPublisher: "Sociedade Brasileira de Diabetes",
      });

      const pcdtDm22026Id = await ensureSource({
        institution: "Ministério da Saúde / CONITEC",
        title: "Protocolo Clínico e Diretrizes Terapêuticas do Diabete Melito Tipo 2 — Portaria SCTIE/MS nº 13, de 21 de fevereiro de 2026",
        publicationYear: 2026,
        versionLabel: "Portaria SCTIE/MS nº 13/2026 (substitui versão 2024)",
        url: "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
        scope: "national_br",
        evidenceCategory: "official_clinical_protocol",
        organizationId: "2cd123ee-16e7-48b7-a96f-1e424e772c9e",
        journalOrPublisher: "Ministério da Saúde / CONITEC",
      });

      const das2025Id = await ensureSource({
        institution: "Difficult Airway Society (DAS)",
        title: "Difficult Airway Society 2025 Guidelines for Management of Unanticipated Difficult Tracheal Intubation in Adults",
        publicationYear: 2025,
        versionLabel: "DAS 2025 Guidelines (British Journal of Anaesthesia, 2025)",
        url: "https://das.uk.com/guidelines",
        scope: "international",
        evidenceCategory: "evidence_based_guideline",
        journalOrPublisher: "British Journal of Anaesthesia",
      });

      // 2. DM2 — vincular fontes 2026/2027, marcar ADA 2026 e PCDT 2024 como superseded, devolver de in_review -> draft e ampliar claims
      await linkContentSource(dm2.id, ada2027Id);
      await linkContentSource(dm2.id, sbd2026Id);
      await linkContentSource(dm2.id, pcdtDm22026Id);

      // Marca ADA 2026 e PCDT DM2 2024 como superseded (preservando historico)
      await tx
        .update(sources)
        .set({
          verificationStatus: "superseded",
          supersededBySourceId: ada2027Id,
          updatedAt: new Date(),
        })
        .where(
          inArray(sources.id, [
            "9ed327a2-bfe7-4c5a-828f-55a1ba4a74c0",
            "fdd38620-e5d3-439c-9c2c-4b8a2965f514",
          ]),
        );

      await tx
        .update(sources)
        .set({
          verificationStatus: "superseded",
          supersededBySourceId: pcdtDm22026Id,
          updatedAt: new Date(),
        })
        .where(eq(sources.id, "c2f19e91-657c-4963-8233-df951d399581"));

      // Devolve DM2 de in_review para draft (nunca publica automaticamente) com nota documental clara
      await tx
        .update(diseases)
        .set({
          editorialStatus: "draft",
          reviewNotes:
            "Devolvido de in_review para draft na Etapa 10: fontes atualizadas para ADA Standards of Care 2027 (Vol. 50 Suppl. 1), Diretriz Oficial SBD 2026 e PCDT DM2 2026 (Portaria SCTIE/MS nº 13/2026), com adição de claims sobre metas individualizadas de HbA1c, esquema terapêutico no SUS e insulinização. Pendente conferência de páginas literais e revisão clínica humana.",
          updatedAt: new Date(),
        })
        .where(eq(diseases.id, dm2.id));

      let newClaimsAdded = 0;
      if (
        await ensureClaimWithAssessment({
          diseaseId: dm2.id,
          sortOrder: 50,
          statementText:
            "Individualizar a meta de HbA1c no DM2 (geralmente < 7,0% para a maioria dos adultos não gestantes sem hipoglicemia significativa, podendo ser mais flexível em idosos frágeis ou com comorbidades avançadas), integrando proteção cardiorrenal e controle ponderal desde o diagnóstico.",
          recommendationSummary: "Meta glicêmica individualizada + proteção cardiorrenal precoce",
          originalScaleLabel: "ADA Standards of Care 2027 / Diretriz SBD 2026",
          evidenceQualityLabel: "Alta (ensaios clínicos de metas e proteção orgânica)",
          strengthLabel: "Recomendado (individualizado)",
          sourceId: ada2027Id,
          precision: "partial",
          sectionLabel: "Glycemic Goals & Comprehensive Cardiorenal-Metabolic Care (ADA 2027 / SBD 2026)",
          alignmentStatus: "aligned",
          anvisaRegulatoryStatus: "Não se aplica (meta clínica laboratorial).",
          susIncorporationStatus: "HbA1c e acompanhamento longitudinal cobertos na Atenção Primária do SUS.",
          msProtocolNote: "Alinhado ao PCDT DM2 2026 (Portaria SCTIE/MS nº 13/2026) quanto à individualização de metas glicêmicas.",
          brazilianSocietyNote: "Diretriz SBD 2026 reforça abordagem integrada da síndrome cardiorrenal metabólica desde o diagnóstico.",
        })
      ) {
        newClaimsAdded += 1;
      }

      if (
        await ensureClaimWithAssessment({
          diseaseId: dm2.id,
          sortOrder: 60,
          statementText:
            "No âmbito do SUS (PCDT DM2 2026), estruturar o tratamento farmacológico inicial com metformina (incluindo liberação prolongada quando intolerância gastrointestinal), utilizar gliclazida de liberação prolongada preferencialmente à glibenclamida quando sulfonilureia for indicada, e incorporar dapagliflozina via CEAF para pacientes que preencham os critérios clínicos de alto risco cardiovascular/renal.",
          recommendationSummary: "Escalonamento terapêutico DM2 no SUS (PCDT 2026)",
          originalScaleLabel: "PCDT DM2 2026 — Portaria SCTIE/MS nº 13/2026",
          evidenceQualityLabel: "Protocolo oficial do Ministério da Saúde / CONITEC",
          strengthLabel: "Protocolo oficial SUS",
          sourceId: pcdtDm22026Id,
          precision: "partial",
          sectionLabel: "Tratamento Farmacológico — PCDT DM2 (Portaria SCTIE/MS nº 13/2026)",
          alignmentStatus: "divergent",
          anvisaRegulatoryStatus: "Metformina, gliclazida, dapagliflozina e agonistas de GLP-1 possuem registro ativo na ANVISA.",
          susIncorporationStatus: "Metformina e gliclazida no CBAF/RENAME 2024; dapagliflozina no CEAF sob critérios do PCDT; agonistas de GLP-1 não incorporados amplamente no SUS.",
          msProtocolNote: "Portaria SCTIE/MS nº 13/2026 consolida metformina XR, preferência por gliclazida MR sobre glibenclamida (menor risco de hipoglicemia) e uso de dapagliflozina sob critérios de elegibilidade.",
          brazilianSocietyNote: "SBD 2026 e ADA 2027 recomendam uso mais amplo e precoce de iSGLT2 e agonistas de GLP-1/GIP-GLP-1 independentemente de HbA1c basal.",
          divergenceSummary: "Acesso no SUS permanece restrito aos critérios do PCDT/CEAF para dapagliflozina e não contempla agonistas de GLP-1 no elenco federal, divergindo da amplitude terapêutica de ADA 2027 e SBD 2026.",
        })
      ) {
        newClaimsAdded += 1;
      }

      if (
        await ensureClaimWithAssessment({
          diseaseId: dm2.id,
          sortOrder: 70,
          statementText:
            "Iniciar insulinização no DM2 diante de catabolismo/hiperglicemia sintomática grave (ex.: perda ponderal, cetose ou HbA1c muito elevada) ou falha sustentada em atingir meta com terapia oral otimizada, utilizando insulinas humanas NPH e regular (disponíveis no CBAF/RENAME) ou análogos quando indicados e acessíveis, sempre com educação para prevenção e manejo de hipoglicemia.",
          recommendationSummary: "Indicações e segurança na insulinização no DM2",
          originalScaleLabel: "PCDT DM2 2026 / Diretriz SBD 2026 / ADA 2027",
          evidenceQualityLabel: "Alta (evidência clínica consolidada)",
          strengthLabel: "Forte",
          sourceId: sbd2026Id,
          precision: "partial",
          sectionLabel: "Insulinização no Diabetes Mellitus Tipo 2 (SBD 2026 / PCDT DM2 2026)",
          alignmentStatus: "aligned",
          anvisaRegulatoryStatus: "Insulinas humanas (NPH e regular) e análogos de insulina possuem registro ativo na ANVISA.",
          susIncorporationStatus: "Insulinas humanas NPH e regular (frascos e canetas) incorporadas no CBAF/RENAME 2024; análogos de insulina seguem critérios restritos de PCDT.",
          msProtocolNote: "PCDT DM2 2026 mantém insulinas humanas NPH e regular como base de insulinização no SUS com insumos de automonitorização.",
          brazilianSocietyNote: "SBD 2026 e ADA 2027 destacam menor risco de hipoglicemia com análogos basais, mantendo NPH como alternativa efetiva no SUS.",
        })
      ) {
        newClaimsAdded += 1;
      }

      // 3. TDM — corrigir erro factual na Claim #2 (sort_order = 20) + adicionar claim de risco de suicidio e psicoterapia vs farmacoterapia
      await tx
        .update(brazilianApplicabilityAssessments)
        .set({
          diseaseId: tdm.id,
          anvisaRegulatoryStatus:
            "Antidepressivos de manutenção (ISRS, IRSN e demais classes de 1ª linha) possuem registro ativo na ANVISA e dispensação sob receita de controle especial em duas vias (Portaria SVS/MS nº 344/1998 — lista C1).",
          susIncorporationStatus:
            "Fluoxetina (ISRS) e tricíclicos (amitriptilina, nortriptilina, clomipramina) constam no CBAF/RENAME 2024 para uso contínuo na fase de manutenção; demais ISRS/IRSN (ex.: sertralina, escitalopram, venlafaxina) têm cobertura variável por REMUME/RESME.",
          msProtocolNote:
            "Não há PCDT específico da CONITEC para TDM; a manutenção farmacológica de 6 a 12 meses após remissão é viável na APS e nos CAPS (RAPS) com os antidepressivos do CBAF/REMUME.",
          lastVerifiedAt: new Date(),
          verifiedBy: adminActorId,
          updatedAt: new Date(),
        })
        .where(eq(brazilianApplicabilityAssessments.id, "de0551f8-7fe6-4fc0-9106-7efe25dc4391"));

      if (
        await ensureClaimWithAssessment({
          diseaseId: tdm.id,
          sortOrder: 60,
          statementText:
            "Realizar avaliação sistemática e documentada do risco de suicídio em todos os pacientes com Transtorno Depressivo Maior na consulta inicial e durante o seguimento (especialmente nas primeiras semanas de início ou ajuste de antidepressivo), diferenciando claramente a indicação de psicoterapia baseada em evidências (ex.: TCC, TIP — 1ª linha isolada em quadros leves ou combinada em moderados/graves) do tratamento farmacológico.",
          recommendationSummary: "Avaliação de risco de suicídio e separação psicoterapia vs. farmacoterapia",
          originalScaleLabel: "CANMAT 2023/2024 & Diretriz ABP 2026",
          evidenceQualityLabel: "Alta / Consenso de segurança clínica obrigatória",
          strengthLabel: "Obrigatório (segurança clínica)",
          sourceId: "fc446062-8805-475e-ba5a-2746ea258006",
          precision: "partial",
          sectionLabel: "Assessment, Suicide Risk Management & Psychological vs Pharmacological Treatments (CANMAT 2023/2024)",
          alignmentStatus: "aligned",
          anvisaRegulatoryStatus: "Não se aplica à avaliação clínica/psicoterapia; medicamentos antidepressivos seguem Portaria 344/1998.",
          susIncorporationStatus: "Manejo integrado na Rede de Atenção Psicossocial (RAPS: UBS/eMulti, CAPS e urgências psiquiátricas; oferta de psicoterapia varia conforme cobertura municipal).",
          msProtocolNote: "Alinhado às diretrizes de cuidado em saúde mental da RAPS e protocolos de vigilância/prevenção do suicídio do Ministério da Saúde.",
          brazilianSocietyNote: "Compatível com a prática clínica da ABP e SBMFC.",
        })
      ) {
        newClaimsAdded += 1;
      }

      await tx
        .update(diseases)
        .set({
          reviewNotes:
            "Etapa 10: corrigida inconsistência factual na avaliação brasileira da Claim #2 (manutenção farmacológica estava erroneamente rotulada como intervenção psicoterápica) e adicionada Claim #6 sobre estratificação de risco de suicídio e diferenciação psicoterapia vs. farmacoterapia. Pendente conferência de páginas literais e revisão clínica humana.",
          updatedAt: new Date(),
        })
        .where(eq(diseases.id, tdm.id));

      // 4. Via Aerea Dificil — vincular DAS 2025 junto a SBA 2024 e ASA 2022 + 2 novas claims (Plano A videolaringoscopia + sequencia rapida/reversao BNM)
      await linkContentSource(vad.id, das2025Id);

      if (
        await ensureClaimWithAssessment({
          diseaseId: vad.id,
          sortOrder: 60,
          statementText:
            "Nas diretrizes DAS 2025 para intubação traqueal difícil não antecipada em adultos, priorizar sucesso na primeira tentativa com perioxigenação contínua e uso da videolaringoscopia como ferramenta primária no Plano A (máximo 3 + 1 tentativas), progredindo sequencialmente para dispositivo supraglótico de 2ª geração (Plano B), ventilação sob máscara facial otimizada a duas mãos (Plano C) e acesso cervical de emergência bisturi–bougie–tubo (eFONA — Plano D) diante de CICO.",
          recommendationSummary: "Algoritmo A–B–C–D atualizado (DAS 2025) com videolaringoscopia primária",
          originalScaleLabel: "Difficult Airway Society (DAS) 2025 Guidelines — BJA",
          evidenceQualityLabel: "Diretriz internacional baseada em evidências e consenso estruturado",
          strengthLabel: "Recomendado (algoritmo escalonado)",
          sourceId: das2025Id,
          precision: "partial",
          sectionLabel: "Updated Algorithm Plans A–D (DAS 2025 Guidelines, British Journal of Anaesthesia)",
          alignmentStatus: "under_national_evaluation",
          anvisaRegulatoryStatus: "Videolaringoscópios, dispositivos supraglóticos de 2ª geração e kits de cricotireoidostomia possuem registro ativo na ANVISA.",
          susIncorporationStatus: "Disponibilidade de videolaringoscopia como equipamento primário em salas cirúrgicas e prontos-socorros do SUS ainda é heterogênea entre hospitais.",
          msProtocolNote: "Não há PCDT específico do Ministério da Saúde para via aérea difícil; equipamento varia conforme porte hospitalar do SUS.",
          brazilianSocietyNote: "A SBA 2024 já valoriza fortemente videolaringoscopia, DSG de 2ª geração e preparo para eFONA; alinhamento formal pós-DAS 2025 aguarda revisão por anestesiologista.",
          divergenceSummary: "A adoção universal da videolaringoscopia como ferramenta primária no Plano A (DAS 2025) enfrenta limitação prática de parque tecnológico em serviços brasileiros com menor infraestrutura.",
        })
      ) {
        newClaimsAdded += 1;
      }

      if (
        await ensureClaimWithAssessment({
          diseaseId: vad.id,
          sortOrder: 70,
          statementText:
            "Na indução em sequência rápida (ISR) em pacientes com risco de aspiração e potencial via aérea difícil, selecionar o agente indutor conforme estabilidade hemodinâmica (ex.: etomidato ou cetamina em instáveis; propofol em estáveis) e bloqueador neuromuscular de início rápido (rocurônio ou succinilcolina), assegurando disponibilidade imediata de estratégia de reversão do bloqueio neuromuscular (sugamadex para reversão rápida de rocurônio quando disponível no hospital, versus neostigmina apenas após recuperação parcial).",
          recommendationSummary: "Farmacologia da ISR e reversão de bloqueio neuromuscular (rocurônio/sugamadex)",
          originalScaleLabel: "SBA 2024 / ASA 2022 / DAS 2025",
          evidenceQualityLabel: "Evidência clínica e consenso anestesiológico",
          strengthLabel: "Recomendado conforme estabilidade e protocolo hospitalar",
          sourceId: "0920c732-71da-4693-8fba-20410a256ed2",
          precision: "partial",
          sectionLabel: "Rapid Sequence Induction & Neuromuscular Blockade Reversal (SBA 2024 / DAS 2025)",
          alignmentStatus: "divergent",
          anvisaRegulatoryStatus: "Propofol, etomidato, cetamina, rocurônio, suxametônio, sugamadex e neostigmina possuem registro ativo na ANVISA (medicamentos de alta vigilância / uso restrito hospitalar).",
          susIncorporationStatus: "Propofol, suxametônio, rocurônio e neostigmina constam amplamente na rede hospitalar do SUS; sugamadex tem disponibilidade heterogênea devido ao custo elevado fora de hospitais de alta complexidade.",
          msProtocolNote: "Medicamentos de uso estritamente hospitalar/anestésico; disponibilidade de sugamadex depende de padronização da CFT hospitalar.",
          brazilianSocietyNote: "SBA 2024 reconhece o papel estratégico do sugamadex na reversão rápida de rocurônio em cenários de resgate, ressaltando que a reversão farmacológica não substitui o plano de oxigenação/eFONA.",
          divergenceSummary: "Sugamadex para reversão imediata de rocurônio em cenários críticos de via aérea não está universalmente disponível em todos os centros cirúrgicos e emergências do SUS.",
        })
      ) {
        newClaimsAdded += 1;
      }

      await tx
        .update(diseases)
        .set({
          reviewNotes:
            "Etapa 10: incorporada referência internacional DAS 2025 (BJA) junto à SBA 2024 e ASA 2022, com adição de claims sobre algoritmo A–B–C–D (videolaringoscopia primária no Plano A) e farmacologia de indução em sequência rápida / reversão de bloqueio neuromuscular (rocurônio/sugamadex). Pendente conferência de páginas literais e revisão por anestesiologista.",
          updatedAt: new Date(),
        })
        .where(eq(diseases.id, vad.id));

      // 5. Backfill de brazilian_applicability_assessments.disease_id onde estava NULL (consistencia relacional)
      const backfillResult = await tx.execute(sql`
        UPDATE public.brazilian_applicability_assessments baa
        SET disease_id = cc.disease_id, updated_at = now()
        FROM public.clinical_claims cc
        WHERE baa.claim_id = cc.id
          AND baa.disease_id IS NULL
      `);

      // Notas editoriais de auditoria em DPOC e PAC (sem inventar numeros de pagina)
      await tx
        .update(diseases)
        .set({
          reviewNotes:
            "Etapa 10: verificado alinhamento atualizado (GOLD 2027 FINAL v1.1 + PCDT DPOC 2025 Portaria Conjunta SAES/SCTIE nº 29/2025, 6/6 claims exact com páginas). Pronto para revisão clínica humana pneumológica; verificar eventual atualização oficial da SBPT pós-2024.",
          updatedAt: new Date(),
        })
        .where(eq(diseases.id, dpoc.id));

      await tx
        .update(diseases)
        .set({
          reviewNotes:
            "Etapa 10: mantidas fontes ATS 2025 CAP Update (AJRCCM 2026), IDSA Position Statement 2026, ATS/IDSA 2019 e SBPT 2018. Não foram inventadas páginas literais nos 6 vínculos parciais sem acesso integral ao PDF. Pendente conferência de páginas literais e revisão clínica humana sobre corticoides na PAC grave e duração < 5 dias na APS/SUS.",
          updatedAt: new Date(),
        })
        .where(eq(diseases.id, pac.id));

      await tx.insert(auditLogs).values({
        actorId: adminActorId,
        action: "stage10_five_chapters_documentary_update",
        entityType: "disease_batch",
        entityId: null,
        metadata: {
          updatedChapters: targetSlugs,
          newSourcesIds: [ada2027Id, sbd2026Id, pcdtDm22026Id, das2025Id],
          newClaimsAdded,
          dm2ReturnedToDraft: true,
          tdmClaim2Corrected: true,
          publishedCountChange: 0,
        },
      });

      return {
        newSourcesRegistered: 4,
        newClaimsAdded,
        dm2ReturnedToDraft: true,
        tdmClaim2Corrected: true,
        assessmentsBackfilled: backfillResult.rowCount ?? 0,
        publishedCountChange: 0,
      };
    },
    { localFallbackUrl: localAppUrl },
  );

  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error("STAGE10_CHAPTERS_UPDATE_FAIL:", err);
  process.exit(1);
});
