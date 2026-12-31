import { describe, expect, it, vi } from "vitest";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import { setAdminSourceActive } from "@/services/admin/sources-service";
import {
  createAdminSourceOrganization,
  listVerificationHistory,
  updateAdminSourceOrganization,
  verifyAdminSourceOrganization,
} from "@/services/evidence/organization-registry-service";
import {
  createSourceOrganizationSchema,
  toggleSourceActiveSchema,
  updateSourceOrganizationSchema,
} from "@/services/evidence/schemas";

const FAKE_ENV = {
  HYPERDRIVE: {
    connectionString: "postgresql://clinbase_app:fake@localhost:5432/clinbase_dev",
  },
};

const UUID_ORG = "550e8400-e29b-41d4-a716-446655440100";
const UUID_SRC = "550e8400-e29b-41d4-a716-446655440101";
const UUID_SP = "550e8400-e29b-41d4-a716-446655440102";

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

function createMockClient(
  handler: (sqlText: string, values?: readonly unknown[]) => unknown[][],
): {
  client: PgClientLike;
  queries: { text: string; values?: readonly unknown[] }[];
} {
  const queries: { text: string; values?: readonly unknown[] }[] = [];
  const client: PgClientLike = {
    async connect() {},
    async end() {},
    async query(
      sqlOrConfig: string | (PgQueryConfigLike & { rowMode?: string }),
      values?: readonly unknown[],
    ) {
      const text =
        typeof sqlOrConfig === "string" ? sqlOrConfig : sqlOrConfig.text;
      const params =
        values ??
        (typeof sqlOrConfig === "string" ? [] : (sqlOrConfig.values ?? []));
      queries.push({ text, values: params });
      if (/^(BEGIN|COMMIT|ROLLBACK|SELECT set_config)/i.test(text.trim())) {
        return { rows: [] };
      }
      const rows = handler(text, params);
      return { rows };
    },
  };
  return { client, queries };
}

describe("CLINBASE — Etapa 1: Catálogo de Organizações, Verificação e Ciclo de Vida de Fontes", () => {
  it("valida schemas de organização e desativação (.strict, URL segura, ISO-2 e ISSN)", () => {
    expect(
      createSourceOrganizationSchema.safeParse({
        name: "Sociedade Brasileira de Cardiologia",
        acronym: "SBC",
        kind: "medical_society",
        scope: "national_br",
        countryCode: "br",
        officialUrl: "https://www.portal.cardiol.br/",
        guidelinesUrl: "https://abccardiol.org/diretrizes/",
        issn: "0066-782x",
        specialtyIds: [UUID_SP],
      }).success,
    ).toBe(true);

    // Rejeita mass assignment e URL insegura
    expect(
      createSourceOrganizationSchema.safeParse({
        name: "Org Invalida",
        kind: "journal",
        scope: "international",
        verificationStatus: "verified",
      }).success,
    ).toBe(false);

    expect(
      createSourceOrganizationSchema.safeParse({
        name: "Org URL Ruim",
        kind: "journal",
        scope: "international",
        officialUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);

    expect(
      createSourceOrganizationSchema.safeParse({
        name: "Org ISSN Ruim",
        kind: "journal",
        scope: "international",
        issn: "INVALIDO",
      }).success,
    ).toBe(false);

    expect(
      updateSourceOrganizationSchema.safeParse({
        isActive: false,
        guidelinesUrl: "https://diretrizes.org/",
      }).success,
    ).toBe(true);

    expect(
      toggleSourceActiveSchema.safeParse({
        isActive: false,
        reason: "Substituída por edição 2026.",
      }).success,
    ).toBe(true);
  });

  it("bloqueia reader em todas as operações e bloqueia editor de editar/desativar organizações ou desativar fontes", async () => {
    const mock = createMockClient(() => []);

    await expect(
      createAdminSourceOrganization(
        readerActor,
        {
          name: "Sociedade X",
          kind: "medical_society",
          scope: "national_br",
        },
        { env: FAKE_ENV, clientFactory: () => mock.client },
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    await expect(
      updateAdminSourceOrganization(
        editorActor,
        UUID_ORG,
        { isActive: false },
        { env: FAKE_ENV, clientFactory: () => mock.client },
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_REVIEWER_ONLY" });

    await expect(
      setAdminSourceActive(
        editorActor,
        UUID_SRC,
        { isActive: false },
        { env: FAKE_ENV, clientFactory: () => mock.client },
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_REVIEWER_ONLY" });

    expect(mock.queries).toHaveLength(0);
  });

  it("rejeita URLs locais/privadas (SSRF) no cadastro e edição de organizações", async () => {
    const mock = createMockClient(() => []);

    await expect(
      createAdminSourceOrganization(
        reviewerActor,
        {
          name: "Teste SSRF",
          kind: "database_index",
          scope: "global",
          officialUrl: "http://127.0.0.1:8080/internal",
        },
        { env: FAKE_ENV, clientFactory: () => mock.client },
      ),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_OFFICIAL_URL" });

    await expect(
      updateAdminSourceOrganization(
        reviewerActor,
        UUID_ORG,
        { guidelinesUrl: "http://169.254.169.254/latest/meta-data" },
        { env: FAKE_ENV, clientFactory: () => mock.client },
      ),
    ).rejects.toMatchObject({ status: 400, code: "INVALID_GUIDELINES_URL" });
  });

  it("cadastra organização sempre como pending_verification, vincula especialidades e registra audit_logs", async () => {
    const mock = createMockClient((text) => {
      if (/insert into "source_organizations"/i.test(text)) {
        return [[UUID_ORG, "sbc-test"]];
      }
      return [];
    });

    const created = await createAdminSourceOrganization(
      reviewerActor,
      {
        name: "Sociedade Brasileira Teste",
        acronym: "SBT",
        kind: "medical_society",
        scope: "national_br",
        countryCode: "BR",
        officialUrl: "https://sociedade.exemplo.org.br/",
        guidelinesUrl: "https://sociedade.exemplo.org.br/diretrizes",
        specialtyIds: [UUID_SP],
      },
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    expect(created).toEqual({ id: UUID_ORG, slug: "sbc-test" });
    expect(
      mock.queries.some((q) => /insert into "source_organizations"/i.test(q.text)),
    ).toBe(true);
    expect(
      mock.queries.some((q) =>
        /insert into "source_organization_specialties"/i.test(q.text),
      ),
    ).toBe(true);
    expect(
      mock.queries.some((q) => /insert into "audit_logs"/i.test(q.text)),
    ).toBe(true);
  });

  it("desativa organização e fonte sem executar DELETE em registros principais ou em source_verification_logs", async () => {
    const orgMock = createMockClient((text) => {
      if (/update "source_organizations"/i.test(text)) {
        return [[UUID_ORG, false]];
      }
      return [];
    });

    const orgUpdated = await updateAdminSourceOrganization(
      reviewerActor,
      UUID_ORG,
      { isActive: false },
      { env: FAKE_ENV, clientFactory: () => orgMock.client },
    );
    expect(orgUpdated).toEqual({ id: UUID_ORG, isActive: false });
    expect(
      orgMock.queries.some((q) =>
        /delete from "source_organizations"|delete from "source_verification_logs"/i.test(
          q.text,
        ),
      ),
    ).toBe(false);

    const srcMock = createMockClient((text) => {
      if (/update "sources"/i.test(text)) {
        return [[UUID_SRC, false]];
      }
      return [];
    });

    const srcUpdated = await setAdminSourceActive(
      reviewerActor,
      UUID_SRC,
      { isActive: false, reason: "Substituída por diretriz atualizada." },
      { env: FAKE_ENV, clientFactory: () => srcMock.client },
    );
    expect(srcUpdated).toEqual({ id: UUID_SRC, isActive: false });
    expect(
      srcMock.queries.some((q) =>
        /delete from "sources"|delete from "source_verification_logs"/i.test(
          q.text,
        ),
      ),
    ).toBe(false);
  });

  it("verifica URL real de organização gravando entrada append-only em source_verification_logs e lê histórico", async () => {
    const now = new Date("2026-12-31T18:00:00.000Z");
    const verifyMock = createMockClient((text) => {
      if (/from "source_organizations"/i.test(text)) {
        return [
          [
            UUID_ORG,
            "sbc",
            "SBC",
            "Sociedade Brasileira de Cardiologia",
            "medical_society",
            "national_br",
            "BR",
            "https://www.portal.cardiol.br/",
            "https://abccardiol.org/",
            null,
            null,
            "pending_verification",
            null,
            null,
            true,
            now,
            now,
          ],
        ];
      }
      return [];
    });

    const fakeFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const result = await verifyAdminSourceOrganization(
      reviewerActor,
      UUID_ORG,
      {
        env: FAKE_ENV,
        clientFactory: () => verifyMock.client,
        fetchImpl: fakeFetch,
      },
    );

    expect(result.verificationStatus).toBe("verified");
    expect(result.httpStatusCode).toBe(200);
    expect(result.notes).toContain("URL de diretrizes: verified (HTTP 200)");
    expect(
      verifyMock.queries.some((q) =>
        /insert into "source_verification_logs"/i.test(q.text),
      ),
    ).toBe(true);
    expect(
      verifyMock.queries.some((q) =>
        /update "source_organizations"/i.test(q.text),
      ),
    ).toBe(true);

    const histMock = createMockClient((text) => {
      if (/from "source_verification_logs"/i.test(text)) {
        return [
          [
            "550e8400-e29b-41d4-a716-446655440999",
            null,
            UUID_ORG,
            "pending_verification",
            "verified",
            200,
            "http_probe",
            "Documento acessível (HTTP 200).",
            reviewerActor.actorId,
            now,
          ],
        ];
      }
      return [];
    });

    const history = await listVerificationHistory(
      editorActor,
      { organizationId: UUID_ORG },
      { env: FAKE_ENV, clientFactory: () => histMock.client },
    );
    expect(history).toHaveLength(1);
    expect(history[0]?.newStatus).toBe("verified");
    expect(history[0]?.httpStatusCode).toBe(200);
  });
});
