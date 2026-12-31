import { describe, expect, it } from "vitest";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import {
  AdminServiceError,
  approveDiseaseForPublication,
  createAdminDisease,
  createAdminSource,
  createDiseaseSchema,
  getAdminDashboardMetrics,
  listAdminUsers,
  publishDisease,
  requestDiseaseChanges,
  restoreDiseaseVersionToDraft,
  submitDiseaseForReview,
  updateAdminDisease,
  updateAdminUserRole,
  updateUserRoleSchema,
  upsertSourceSchema,
} from "@/services/admin";

interface RecordedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

function createMockPgClient(
  responder: (text: string, values: readonly unknown[]) => unknown[][],
) {
  const queries: RecordedQuery[] = [];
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
const adminActor = createServerVerifiedActorContext({
  actorId: "usr-admin",
  role: "admin",
});

const UUID_SP = "11111111-1111-4111-8111-111111111111";
const UUID_DIS = "22222222-2222-4222-8222-222222222222";
const UUID_VER = "33333333-3333-4333-8333-333333333333";
const UUID_SRC = "44444444-4444-4444-8444-444444444444";

describe("CLINBASE — Bloco C (Nucleo Editorial, Fluxo de Revisao, Seguranca e Usuarios)", () => {
  it("rejeita mass assignment, URLs inseguras e referencias sem identificacao suficiente (SOURCE_POLICY)", async () => {
    // Mass assignment em createDiseaseSchema (.strict())
    expect(
      createDiseaseSchema.safeParse({
        specialtyId: UUID_SP,
        name: "Condição Válida",
        slug: "condicao-valida",
        summary: "Resumo editorial clínico suficientemente detalhado.",
        editorialStatus: "published",
      }).success,
    ).toBe(false);

    // URL javascript: rejeitada em upsertSourceSchema
    expect(
      upsertSourceSchema.safeParse({
        institution: "Ministério da Saúde",
        title: "Protocolo Clínico",
        sourceType: "pcdt",
        publicationYear: 2025,
        url: "javascript:alert(1)",
        accessedAt: "2026-12-31T00:00:00Z",
      }).success,
    ).toBe(false);

    // Fonte sem URL, DOI, versao ou autores -> bloqueada por SOURCE_POLICY
    await expect(
      createAdminSource(editorActor, {
        institution: "Fonte Sem Localizador",
        title: "Documento Sem Referência Verificável",
        sourceType: "scientific_article",
        publicationYear: 2025,
        accessedAt: "2026-12-31T00:00:00Z",
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "INSUFFICIENT_SOURCE_IDENTIFICATION",
    });

    // Mass assignment em updateUserRoleSchema
    expect(
      updateUserRoleSchema.safeParse({
        role: "admin",
        justification: "Teste",
        extraField: true,
      }).success,
    ).toBe(false);
  });

  it("bloqueia reader em todas as operacoes editoriais e bloqueia editor de publicar, revisar, alterar publicados ou acessar /admin/usuarios", async () => {
    await expect(
      getAdminDashboardMetrics(readerActor, { env: FAKE_ENV }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      createAdminDisease(readerActor, {}, { env: FAKE_ENV }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      approveDiseaseForPublication(
        editorActor,
        UUID_DIS,
        { justification: "Tentativa indevida de aprovação por editor" },
        { env: FAKE_ENV },
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_REVIEWER_ONLY" });

    await expect(
      publishDisease(
        editorActor,
        UUID_DIS,
        { changeSummary: "Tentativa de publicação direta por editor" },
        { env: FAKE_ENV },
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_REVIEWER_ONLY" });

    await expect(
      requestDiseaseChanges(
        editorActor,
        UUID_DIS,
        { justification: "Tentativa de devolução por editor" },
        { env: FAKE_ENV },
      ),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_REVIEWER_ONLY" });

    // Editor nao pode alterar capitulo ja publicado
    const publishedDiseaseMock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [[UUID_DIS, UUID_SP, "published", UUID_VER]];
      }
      return [];
    });
    await expect(
      updateAdminDisease(
        editorActor,
        UUID_DIS,
        { name: "Alteração indevida" },
        { env: FAKE_ENV, clientFactory: () => publishedDiseaseMock.client },
      ),
    ).rejects.toMatchObject({
      status: 403,
      code: "EDITOR_CANNOT_EDIT_PUBLISHED",
    });

    // Painel de usuarios bloqueado para reader, editor e clinical_reviewer (LGPD / menor privilegio)
    for (const nonAdmin of [readerActor, editorActor, reviewerActor]) {
      await expect(
        listAdminUsers(nonAdmin, {}, { env: FAKE_ENV }),
      ).rejects.toMatchObject({ status: 403, code: "ADMIN_ONLY" });
      await expect(
        updateAdminUserRole(
          nonAdmin,
          "usr-target",
          { role: "admin", justification: "Escalação indevida" },
          { env: FAKE_ENV },
        ),
      ).rejects.toMatchObject({ status: 403, code: "ADMIN_ONLY" });
    }
  });

  it("editor cria rascunho forcado em authenticated_only e grava evento em audit_logs na mesma transacao", async () => {
    const mock = createMockPgClient((text) => {
      if (/insert into "diseases"/i.test(text)) {
        return [[UUID_DIS, "capitulo-rascunho"]];
      }
      return [];
    });

    const created = await createAdminDisease(
      editorActor,
      {
        specialtyId: UUID_SP,
        name: "Capítulo Rascunho",
        slug: "capitulo-rascunho",
        summary: "Resumo editorial válido para criação de rascunho.",
        visibility: "public_selected", // editor tenta public_selected -> forcado para authenticated_only
      },
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    expect(created).toEqual({ id: UUID_DIS, slug: "capitulo-rascunho" });
    const insertDisease = mock.queries.find((q) =>
      /insert into "diseases"/i.test(q.text),
    );
    expect(insertDisease?.values).toContain("authenticated_only");
    expect(insertDisease?.values).not.toContain("public_selected");
    expect(
      mock.queries.some((q) => /insert into "audit_logs"/i.test(q.text)),
    ).toBe(true);
    expect(mock.isEnded()).toBe(true);
  });

  it("bloqueia envio para revisao sem secoes ou sem fontes e impoe revisao independente para clinical_reviewer", async () => {
    // Sem secoes -> 422 MISSING_SECTIONS
    const noSectionsMock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [[UUID_DIS, "draft", null]];
      }
      return [];
    });
    await expect(
      submitDiseaseForReview(
        editorActor,
        UUID_DIS,
        {},
        { env: FAKE_ENV, clientFactory: () => noSectionsMock.client },
      ),
    ).rejects.toMatchObject({ status: 422, code: "MISSING_SECTIONS" });

    // Com secao, mas sem fontes -> 422 MISSING_SOURCES
    const noSourcesMock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [[UUID_DIS, "draft", null]];
      }
      if (/from\s+"disease_sections"/i.test(text)) {
        return [["sec-1"]];
      }
      return [];
    });
    await expect(
      submitDiseaseForReview(
        editorActor,
        UUID_DIS,
        {},
        { env: FAKE_ENV, clientFactory: () => noSourcesMock.client },
      ),
    ).rejects.toMatchObject({ status: 422, code: "MISSING_SOURCES" });

    // Revisao independente: clinical_reviewer NAO pode aprovar capitulo editado/submetido por si mesmo
    const selfAuthoredMock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [[UUID_DIS, "in_review", "usr-reviewer", "usr-reviewer"]];
      }
      return [];
    });
    await expect(
      approveDiseaseForPublication(
        reviewerActor,
        UUID_DIS,
        { justification: "Tentativa de autoaprovação pelo mesmo revisor" },
        { env: FAKE_ENV, clientFactory: () => selfAuthoredMock.client },
      ),
    ).rejects.toMatchObject({
      status: 403,
      code: "INDEPENDENT_REVIEW_REQUIRED",
    });
  });

  it("publica versao imutavel com snapshot validado, atualiza search_documents e restaura versao anterior sem alterar content_versions", async () => {
    // Publicacao bloqueada sem aprovacao previa
    const notApprovedMock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [
          [
            UUID_DIS,
            UUID_SP,
            "Cardiologia",
            "condicao-x",
            "Condição X",
            "Resumo válido da condição.",
            ["I10"],
            ["Sinônimo"],
            [],
            "authenticated_only",
            "in_review",
            null, // reviewDecision ainda null!
            0,
            "usr-editor",
            "usr-editor",
            null,
          ],
        ];
      }
      return [];
    });
    await expect(
      publishDisease(
        reviewerActor,
        UUID_DIS,
        { changeSummary: "Tentativa sem aprovação prévia" },
        { env: FAKE_ENV, clientFactory: () => notApprovedMock.client },
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: "APPROVAL_REQUIRED_BEFORE_PUBLISH",
    });

    // Publicacao aprovada por revisor independente -> gera content_versions + search_documents + audit_logs
    const publishMock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [
          [
            UUID_DIS,
            UUID_SP,
            "Cardiologia",
            "condicao-x",
            "Condição X",
            "Resumo válido da condição clínica.",
            ["I10"],
            ["Sinônimo X"],
            ["termo popular"],
            "authenticated_only",
            "in_review",
            "approved",
            0,
            "usr-editor",
            "usr-editor",
            null,
          ],
        ];
      }
      if (/from\s+"disease_sections"/i.test(text)) {
        return [
          [
            "sec-1",
            UUID_DIS,
            "definition",
            "Definição",
            "Conteúdo clínico revisado.",
            null,
            10,
            new Date(),
            new Date(),
          ],
        ];
      }
      if (/from\s+"content_sources"/i.test(text)) {
        return [
          [
            UUID_SRC,
            "Diretriz Oficial SBC",
            "SBC",
            "Comitê Editorial",
            "Arq Bras Cardiol",
            null,
            null,
            null,
            "10.1000/sbc",
            null,
            null,
            null,
            "clinical_guideline",
            "evidence_based_guideline",
            2025,
            "2025",
            "https://diretriz.sbc.org.br",
            new Date("2026-12-20T00:00:00Z"),
            "verified",
            new Date("2026-12-29T00:00:00Z"),
            null,
            "Seção 2",
          ],
        ];
      }
      if (/insert into "content_versions"/i.test(text)) {
        return [[UUID_VER, 1]];
      }
      return [];
    });

    const published = await publishDisease(
      reviewerActor,
      UUID_DIS,
      {
        changeSummary: "Publicação inicial revisada conforme diretriz SBC 2025.",
        visibility: "public_selected",
      },
      { env: FAKE_ENV, clientFactory: () => publishMock.client },
    );

    expect(published).toEqual({ versionId: UUID_VER, versionNumber: 1 });
    expect(
      publishMock.queries.some((q) =>
        /insert into "content_versions"/i.test(q.text),
      ),
    ).toBe(true);
    expect(
      publishMock.queries.some((q) =>
        /insert into "search_documents"/i.test(q.text),
      ),
    ).toBe(true);
    expect(
      publishMock.queries.some((q) => /insert into "audit_logs"/i.test(q.text)),
    ).toBe(true);

    // Restauracao de versao anterior NUNCA executa UPDATE nem DELETE em content_versions
    const restoreMock = createMockPgClient((text) => {
      if (/from\s+"content_versions"/i.test(text)) {
        return [
          [
            UUID_VER,
            1,
            {
              schemaVersion: 1,
              entityType: "disease",
              entityId: UUID_DIS,
              capturedAt: "2026-12-30T12:00:00Z",
              data: {
                name: "Condição X v1",
                summary: "Resumo original da versão 1.",
                sections: [
                  {
                    id: "sec-1",
                    sectionType: "definition",
                    title: "Definição v1",
                    contentMd: "Texto v1.",
                    sortOrder: 10,
                  },
                ],
              },
              resolvedReferences: { sourceIds: [UUID_SRC] },
            },
          ],
        ];
      }
      return [];
    });

    const restored = await restoreDiseaseVersionToDraft(
      reviewerActor,
      UUID_DIS,
      {
        versionId: UUID_VER,
        justification: "Reversão solicitada após auditoria clínica.",
      },
      { env: FAKE_ENV, clientFactory: () => restoreMock.client },
    );

    expect(restored).toEqual({
      restoredFromVersionId: UUID_VER,
      restoredVersionNumber: 1,
    });
    const restoreSql = restoreMock.queries.map((q) => q.text).join("\n");
    expect(restoreSql).not.toMatch(/(update|delete)\s+.*"content_versions"/i);
    expect(restoreSql).toMatch(/insert into "audit_logs"/i);
  });

  it("listAdminUsers aplica filtros/busca para admin sem jamais consultar senhas, tokens ou auth_accounts", async () => {
    const appQueries: string[] = [];
    const authQueries: string[] = [];

    const clientFactory = (conn: string): PgClientLike => {
      const isAuth = conn.includes("clinbase_auth");
      const mock = createMockPgClient((text) => {
        if (isAuth) {
          authQueries.push(text);
          if (/from\s+"auth"\."auth_users"/i.test(text)) {
            return [
              ["u-1", "ana@exemplo.org", true],
              ["u-2", "bruno@exemplo.org", false],
            ];
          }
          if (/from\s+"auth"\."auth_sessions"/i.test(text)) {
            return [["u-1", new Date("2026-12-31T10:00:00Z")]];
          }
          return [];
        }
        appQueries.push(text);
        if (/from\s+"profiles"/i.test(text)) {
          return [
            [
              "u-1",
              "Ana Silva",
              "Dra. Ana",
              "clinical_reviewer",
              "physician",
              "RS",
              "Porto Alegre",
              new Date("2026-12-30T10:00:00Z"),
              null,
            ],
            [
              "u-2",
              "Bruno Costa",
              null,
              "reader",
              "student",
              "SC",
              "Florianópolis",
              new Date("2026-12-01T10:00:00Z"),
              null,
            ],
          ];
        }
        if (/from\s+"profile_specialty_interests"/i.test(text)) {
          return [["u-1", "Cardiologia"]];
        }
        return [];
      });
      return mock.client;
    };

    const result = await listAdminUsers(
      adminActor,
      { query: "porto", emailVerified: "verified", stateUf: "RS" },
      { env: FAKE_ENV, clientFactory },
    );

    expect(result.stats.totalUsers).toBe(2);
    expect(result.stats.verifiedEmails).toBe(1);
    expect(result.stats.pendingEmails).toBe(1);
    expect(result.users).toHaveLength(1);
    expect(result.users[0]).toMatchObject({
      id: "u-1",
      fullName: "Ana Silva",
      email: "ana@exemplo.org",
      emailVerified: true,
      stateUf: "RS",
      cityName: "Porto Alegre",
      specialtyInterests: ["Cardiologia"],
    });

    // Garantia LGPD / seguranca: ZERO acesso a auth_accounts, password_hash, tokens ou auth_verifications
    const allSql = [...appQueries, ...authQueries].join("\n");
    expect(allSql).not.toMatch(/auth_accounts/i);
    expect(allSql).not.toMatch(/password_hash/i);
    expect(allSql).not.toMatch(/auth_verifications/i);
    expect(allSql).not.toMatch(/"token"/i);
    // Garantia de erro tipado
    expect(new AdminServiceError(403, "X", "Y").status).toBe(403);
  });
});
