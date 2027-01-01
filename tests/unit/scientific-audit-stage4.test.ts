import { describe, expect, it } from "vitest";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import { listAdminDiseases } from "@/services/admin";
import {
  createBrazilianApplicabilityAssessment,
  createClaimSourceLinkSchema,
  isGenericPortalIndexUrl,
  markSourceSuperseded,
  updateBrazilianApplicabilityAssessment,
  updateClaimSourceLinkSchema,
  updateClaimSourceLocation,
  upsertBrazilianApplicabilitySchema,
} from "@/services/evidence";

function createMockPgClient(
  responder: (text: string, values: readonly unknown[]) => unknown[][],
) {
  const queries: Array<{ text: string; values: readonly unknown[] }> = [];
  let ended = false;

  const client: PgClientLike = {
    async connect() {},
    async query(
      queryTextOrConfig: string | (PgQueryConfigLike & { rowMode?: string }),
      values?: readonly unknown[],
    ) {
      const text =
        typeof queryTextOrConfig === "string"
          ? queryTextOrConfig
          : queryTextOrConfig.text;
      const params =
        values ??
        (typeof queryTextOrConfig === "string"
          ? []
          : (queryTextOrConfig.values ?? []));
      queries.push({ text, values: params });
      return { rows: responder(text, params) };
    },
    async end() {
      ended = true;
    },
  };

  return { client, queries, isEnded: () => ended };
}

const FAKE_ENV = {
  HYPERDRIVE: {
    connectionString: "postgresql://clinbase_app:x@hyperdrive.local/clinbase_dev",
  },
  HYPERDRIVE_AUTH: {
    connectionString: "postgresql://clinbase_auth:x@hyperdrive.local/clinbase_dev",
  },
};

const readerActor = createServerVerifiedActorContext({
  actorId: "usr-reader",
  role: "reader",
});
const editorActor = createServerVerifiedActorContext({
  actorId: "usr-editor",
  role: "editor",
});
const reviewerActor = createServerVerifiedActorContext({
  actorId: "usr-reviewer",
  role: "clinical_reviewer",
});

const UUID_CLAIM = "11111111-1111-4111-8111-111111111111";
const UUID_LINK = "22222222-2222-4222-8222-222222222222";
const UUID_APP = "33333333-3333-4333-8333-333333333333";
const UUID_SRC_OLD = "44444444-4444-4444-8444-444444444444";
const UUID_SRC_NEW = "55555555-5555-4555-8555-555555555555";
const UUID_DIS = "66666666-6666-4666-8666-666666666666";
const UUID_SP = "77777777-7777-4777-8777-777777777777";
const UUID_EVT = "88888888-8888-4888-8888-888888888888";

describe("CLINBASE — Etapa 4 (Auditoria e Consolidacao da Qualidade Cientifica)", () => {
  it("bloqueia localizacao 'exact' sem pagina, secao, tabela, figura ou recomendacao confirmada", () => {
    const invalidCreate = createClaimSourceLinkSchema.safeParse({
      claimId: UUID_CLAIM,
      sourceId: UUID_SRC_OLD,
      precision: "exact",
      locatorInstructions: "Apenas nota genérica sem localização estruturada.",
    });
    expect(invalidCreate.success).toBe(false);

    const invalidUpdate = updateClaimSourceLinkSchema.safeParse({
      precision: "exact",
    });
    expect(invalidUpdate.success).toBe(false);

    const validExact = updateClaimSourceLinkSchema.safeParse({
      precision: "exact",
      sectionLabel: "Question 6 — Site of Care",
      recommendationNumber: "Question 6",
    });
    expect(validExact.success).toBe(true);

    const validUnverified = updateClaimSourceLinkSchema.safeParse({
      precision: "unverified",
    });
    expect(validUnverified.success).toBe(true);
  });

  it("rejeita classificacao 'aligned' sem documento brasileiro especifico, com link generico de portal ou fonte substituida/internacional, e rejeita 'divergent' sem justificativa", async () => {
    // divergent sem divergenceSummary -> erro de schema
    expect(
      upsertBrazilianApplicabilitySchema.safeParse({
        claimId: UUID_CLAIM,
        alignmentStatus: "divergent",
      }).success,
    ).toBe(false);

    // aligned sem nationalSourceId -> 422 ALIGNED_REQUIRES_NATIONAL_SOURCE
    await expect(
      createBrazilianApplicabilityAssessment(
        editorActor,
        {
          claimId: UUID_CLAIM,
          alignmentStatus: "aligned",
          brazilianSocietyNote: "Suposto alinhamento sem documento vinculado.",
        },
        { env: FAKE_ENV },
      ),
    ).rejects.toMatchObject({
      status: 422,
      code: "ALIGNED_REQUIRES_NATIONAL_SOURCE",
    });

    // aligned apontando para pagina generica de indice CONITEC -> 422 ALIGNED_REQUIRES_VALID_NATIONAL_DOCUMENT
    expect(
      isGenericPortalIndexUrl(
        "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
      ),
    ).toBe(true);

    const genericPortalMock = createMockPgClient((text) => {
      if (/from\s+"sources"/i.test(text)) {
        return [
          [
            UUID_SRC_OLD,
            "national_br",
            "https://www.gov.br/conitec/pt-br/assuntos/avaliacao-de-tecnologias-em-saude/protocolos-clinicos-e-diretrizes-terapeuticas",
            "verified",
          ],
        ];
      }
      return [];
    });

    await expect(
      createBrazilianApplicabilityAssessment(
        editorActor,
        {
          claimId: UUID_CLAIM,
          alignmentStatus: "aligned",
          nationalSourceId: UUID_SRC_OLD,
        },
        { env: FAKE_ENV, clientFactory: () => genericPortalMock.client },
      ),
    ).rejects.toMatchObject({
      status: 422,
      code: "ALIGNED_REQUIRES_VALID_NATIONAL_DOCUMENT",
    });

    // aligned apontando para fonte nacional substituida (superseded) -> 422
    const supersededNatMock = createMockPgClient((text) => {
      if (/from\s+"brazilian_applicability_assessments"/i.test(text)) {
        return [[UUID_APP, UUID_CLAIM, null, "under_national_evaluation", null]];
      }
      if (/from\s+"sources"/i.test(text)) {
        return [
          [
            UUID_SRC_OLD,
            "national_br",
            "https://doi.org/10.36660/abc.20201238",
            "superseded",
          ],
        ];
      }
      return [];
    });

    await expect(
      updateBrazilianApplicabilityAssessment(
        reviewerActor,
        UUID_APP,
        {
          alignmentStatus: "aligned",
          nationalSourceId: UUID_SRC_OLD,
        },
        { env: FAKE_ENV, clientFactory: () => supersededNatMock.client },
      ),
    ).rejects.toMatchObject({
      status: 422,
      code: "ALIGNED_REQUIRES_VALID_NATIONAL_DOCUMENT",
    });
  });

  it("permite corrigir avaliacao de aligned infundada para under_national_evaluation gravando audit_logs", async () => {
    const mock = createMockPgClient((text) => {
      if (/select.*from\s+"brazilian_applicability_assessments"/i.test(text)) {
        return [[UUID_APP, UUID_CLAIM, null, "aligned", null]];
      }
      if (/update\s+"brazilian_applicability_assessments"/i.test(text)) {
        return [[UUID_APP, "under_national_evaluation"]];
      }
      return [];
    });

    const res = await updateBrazilianApplicabilityAssessment(
      reviewerActor,
      UUID_APP,
      {
        alignmentStatus: "under_national_evaluation",
        nationalSourceId: null,
        auditReason: "Auditoria Etapa 4: ausência de documento nacional específico.",
      },
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    expect(res).toEqual({
      id: UUID_APP,
      alignmentStatus: "under_national_evaluation",
    });
    expect(
      mock.queries.some((q) => /insert into "audit_logs"/i.test(q.text)),
    ).toBe(true);
    expect(mock.isEnded()).toBe(true);
  });

  it("atualiza localizacao documental para exact com registro em audit_logs e bloqueia reader", async () => {
    await expect(
      updateClaimSourceLocation(
        readerActor,
        UUID_LINK,
        { precision: "exact", sectionLabel: "Question 6" },
        { env: FAKE_ENV },
      ),
    ).rejects.toMatchObject({ status: 403 });

    const mock = createMockPgClient((text) => {
      if (/select.*from\s+"claim_source_links"/i.test(text)) {
        return [[UUID_LINK, UUID_CLAIM, UUID_SRC_OLD, "partial"]];
      }
      if (/update\s+"claim_source_links"/i.test(text)) {
        return [[UUID_LINK, "exact"]];
      }
      return [];
    });

    const updated = await updateClaimSourceLocation(
      editorActor,
      UUID_LINK,
      {
        precision: "exact",
        sectionLabel: "Question 6",
        recommendationNumber: "Question 6",
        excerptNote: "Confirmado no XML Open Access.",
      },
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    expect(updated).toEqual({ id: UUID_LINK, precision: "exact" });
    expect(
      mock.queries.some((q) => /insert into "audit_logs"/i.test(q.text)),
    ).toBe(true);
  });

  it("markSourceSuperseded exige reviewer/admin, preserva historico, abre evento de monitoramento e jamais modifica content_versions", async () => {
    // editor nao pode marcar substituicao formal -> 403 FORBIDDEN_REVIEWER_ONLY
    await expect(
      markSourceSuperseded(
        editorActor,
        UUID_SRC_OLD,
        {
          supersededBySourceId: UUID_SRC_NEW,
          reason: "Nova diretriz publicada em 2025.",
        },
        { env: FAKE_ENV },
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_REVIEWER_ONLY" });

    // auto-substituicao bloqueada -> 422
    await expect(
      markSourceSuperseded(
        reviewerActor,
        UUID_SRC_OLD,
        {
          supersededBySourceId: UUID_SRC_OLD,
          reason: "Tentativa de auto-substituição inválida.",
        },
        { env: FAKE_ENV },
      ),
    ).rejects.toMatchObject({ status: 422, code: "SELF_SUPERSEDE_FORBIDDEN" });

    let srcSelectCount = 0;
    const mock = createMockPgClient((text) => {
      if (/select.*from\s+"sources"/i.test(text)) {
        srcSelectCount += 1;
        if (srcSelectCount === 1) {
          return [[UUID_SRC_OLD, "SBC HAS 2020", "SBC", 2020, "verified"]];
        }
        return [
          [
            UUID_SRC_NEW,
            "SBC HAS 2025",
            "https://doi.org/10.36660/abc.20250624",
            "10.36660/abc.20250624",
            2025,
          ],
        ];
      }
      if (/from\s+"content_sources"/i.test(text)) {
        return [[UUID_DIS]];
      }
      if (/from\s+"claim_source_links"/i.test(text)) {
        return [[UUID_DIS]];
      }
      if (/select.*from\s+"scientific_monitoring_events"/i.test(text)) {
        return [];
      }
      if (/insert into "scientific_monitoring_events"/i.test(text)) {
        return [[UUID_EVT]];
      }
      return [];
    });

    const result = await markSourceSuperseded(
      reviewerActor,
      UUID_SRC_OLD,
      {
        supersededBySourceId: UUID_SRC_NEW,
        reason: "SBC publicou a Diretriz Brasileira de Hipertensão 2025.",
        impactLevel: "high",
      },
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    expect(result).toEqual({
      sourceId: UUID_SRC_OLD,
      supersededBySourceId: UUID_SRC_NEW,
      monitoringEventId: UUID_EVT,
      impactedDiseaseCount: 1,
    });

    const allSql = mock.queries.map((q) => q.text).join("\n");
    expect(allSql).toMatch(/insert into "source_verification_logs"/i);
    expect(allSql).toMatch(/insert into "scientific_monitoring_events"/i);
    expect(allSql).toMatch(/insert into "audit_logs"/i);
    // Garantia inviolavel: JAMAIS altera snapshots publicados nem publica capitulos automaticamente
    expect(allSql).not.toMatch(/content_versions/i);
    expect(allSql).not.toMatch(/update\s+"diseases"/i);
  });

  it("listAdminDiseases nao usa regra automatica de 5 anos para obsolescencia e sinaliza fonte retratada, alerta aberto e alinhamento sem documento nacional", async () => {
    const now = new Date();
    const recentReview = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);
    const mock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [
          [
            UUID_DIS,
            UUID_SP,
            "Infectologia",
            "infectologia",
            null,
            "pac",
            "PAC no Adulto",
            "Resumo PAC",
            ["J18.9"],
            "authenticated_only",
            "published",
            "approved",
            1,
            false,
            "ver-1",
            now,
            recentReview,
            "usr-reviewer",
          ],
        ];
      }
      if (/from\s+"content_sources"/i.test(text)) {
        return [
          // Diretriz de 2018 verificada e vigente (> 5 anos, NAO deve ser marcada automaticamente como desatualizada!)
          [UUID_DIS, UUID_SRC_OLD, 2018, "verified", null],
          // Fonte retratada -> DEVE ser sinalizada em identifiedUpdatesCount!
          [UUID_DIS, UUID_SRC_NEW, 2025, "retracted", null],
        ];
      }
      if (/from\s+"scientific_monitoring_events"/i.test(text)) {
        return [[UUID_SRC_NEW, [UUID_DIS]]];
      }
      if (/from\s+"clinical_claims"/i.test(text)) {
        return [
          ["cl-1", UUID_DIS],
          ["cl-2", UUID_DIS],
        ];
      }
      if (/from\s+"claim_source_links"/i.test(text)) {
        return [
          ["cl-1", "exact"],
          ["cl-2", "unverified"],
        ];
      }
      if (/from\s+"brazilian_applicability_assessments"/i.test(text)) {
        return [
          // cl-1: aligned SEM nationalSourceId -> contado como PENDENTE, nao fundamentado!
          ["cl-1", "aligned", null, null],
          // cl-2: divergent COM divergenceSummary -> fundamentado!
          ["cl-2", "divergent", null, "Divergência documentada entre protocolo internacional e SUS."],
        ];
      }
      return [];
    });

    const [item] = await listAdminDiseases(
      reviewerActor,
      {},
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    expect(item).toMatchObject({
      linkedSourcesCount: 2,
      verifiedSourcesCount: 1,
      confirmedActiveSourcesCount: 1, // fonte de 2018 continua vigente!
      exactLocationsCount: 1,
      partialLocationsCount: 0,
      unverifiedLocationsCount: 1,
      groundedBrazilianApplicabilityCount: 1, // apenas cl-2 (divergent documentada)
      pendingBrazilianApplicabilityCount: 1, // cl-1 (aligned sem fonte nacional!)
      identifiedUpdatesCount: 1, // apenas fonte retratada/alerta aberto
      humanReviewStage: "published_human_reviewed",
      needsReview: true,
    });
  });
});
