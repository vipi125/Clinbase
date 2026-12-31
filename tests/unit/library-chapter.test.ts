import { beforeEach, describe, expect, it, vi } from "vitest";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import {
  buildCleanCopyTextForSection,
  buildCleanCopyTextForTherapeuticLine,
  getPublishedDiseaseChapter,
  LibraryDatabaseUnavailableError,
  parseDiseasePublishedSnapshot,
} from "@/services/library";

const loadChapterMock = vi.fn();

vi.mock("@/services/library/chapter-service", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/services/library/chapter-service")
    >();
  return {
    ...actual,
    loadPublishedDiseaseChapterForCurrentActor: (...args: unknown[]) =>
      loadChapterMock(...args),
  };
});

import { GET as getChapterApi } from "@/app/api/library/[slug]/[diseaseSlug]/route";

interface RecordedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

function buildValidSnapshot(diseaseId = "dis-001") {
  return {
    schemaVersion: 1,
    entityType: "disease",
    entityId: diseaseId,
    capturedAt: "2026-12-30T15:00:00.000Z",
    data: {
      slug: "condicao-teste",
      name: "Condição Clínica de Teste",
      summary: "Resumo estruturado validado no snapshot imutável.",
      synonyms: ["Termo Alternativo A", "Termo Alternativo B"],
      icd10Codes: ["I10", "I11.9"],
      sections: [
        {
          id: "sec-2",
          sectionType: "diagnosis",
          title: "Diagnóstico",
          contentMd:
            "Confirmar por critérios objetivos.\n\n- Medida seriada\n- Exclusão de causas secundárias",
          sortOrder: 20,
        },
        {
          id: "sec-1",
          sectionType: "definition",
          title: "Definição",
          contentMd:
            "Condição caracterizada por **alteração sustentada** de parâmetro clínico.",
          copyableText: "Definição limpa para cópia rápida.",
          sortOrder: 10,
        },
      ],
      therapeuticLines: [
        {
          id: "tl-2",
          category: "second_line",
          careSetting: "outpatient",
          title: "Esquema de segunda linha",
          clinicalCondition: "Intolerância à primeira opção",
          recommendationMd: "Considerar ajuste escalonado conforme resposta.",
          contraindicationsNote: "Evitar em hipersensibilidade prévia.",
          medications: [
            {
              medicationId: "med-2",
              medicationName: "Fármaco B",
              doseNote: "10 mg VO 1x/dia",
              notes: "Monitorar função renal.",
            },
          ],
          sortOrder: 2,
        },
        {
          id: "tl-1",
          category: "first_line",
          careSetting: "outpatient",
          title: "Conduta inicial padrão",
          clinicalCondition: "Apresentação não complicada",
          recommendationMd: "Iniciar abordagem combinada com seguimento.",
          medications: [
            {
              medicationId: "med-1",
              medicationName: "Fármaco A",
              doseNote: "50 mg VO 1x/dia",
            },
          ],
          sortOrder: 1,
        },
      ],
      references: [
        {
          id: "src-1",
          title: "Diretriz Oficial de Referência",
          institution: "Sociedade Brasileira Exemplo",
          publicationYear: 2025,
          sourceType: "clinical_guideline",
          doi: "10.1000/exemplo",
          url: "https://diretriz.exemplo.org/doc",
          accessedAt: "2026-12-20T00:00:00.000Z",
        },
        {
          id: "src-unsafe",
          title: "Fonte com protocolo inválido",
          institution: "Instituição Teste",
          url: "javascript:alert(1)",
        },
      ],
    },
    resolvedReferences: {
      sourceIds: ["src-1"],
    },
  };
}

function createFakeChapterPgClient(options?: {
  specialtyRows?: unknown[][];
  diseaseRows?: unknown[][];
  parentRows?: unknown[][];
  versionRows?: unknown[][];
  historyRows?: unknown[][];
  sourceRows?: unknown[][];
  failSourcesQuery?: boolean;
  failOnConnect?: boolean;
}) {
  const queries: RecordedQuery[] = [];
  let connected = false;
  let ended = false;
  let diseaseQueryCount = 0;

  const client: PgClientLike = {
    async connect() {
      if (options?.failOnConnect) {
        throw Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:5432"), {
          code: "ECONNREFUSED",
        });
      }
      connected = true;
    },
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

      if (/from\s+"specialties"/i.test(text)) {
        return { rows: options?.specialtyRows ?? [] };
      }
      if (/from\s+"diseases"/i.test(text)) {
        diseaseQueryCount += 1;
        if (diseaseQueryCount === 1) {
          return { rows: options?.diseaseRows ?? [] };
        }
        return { rows: options?.parentRows ?? [] };
      }
      if (/from\s+"content_versions"/i.test(text)) {
        if (/order by/i.test(text)) {
          return { rows: options?.historyRows ?? [] };
        }
        return { rows: options?.versionRows ?? [] };
      }
      if (/from\s+"sources"/i.test(text)) {
        if (options?.failSourcesQuery) {
          throw new Error("Simulated sources query timeout");
        }
        return { rows: options?.sourceRows ?? [] };
      }
      return { rows: [] };
    },
    async end() {
      ended = true;
    },
  };

  return {
    client,
    queries,
    getState: () => ({ connected, ended }),
  };
}

describe("CLINBASE — Bloco B (Parser de Snapshot, Servico de Capitulo e API)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("parseDiseasePublishedSnapshot valida, ordena secoes e linhas terapeuticas, sanitiza URLs e rejeita payloads invalidos", () => {
    const parsed = parseDiseasePublishedSnapshot(
      buildValidSnapshot("dis-001"),
      "dis-001",
    );
    expect(parsed).not.toBeNull();
    if (!parsed) return;

    // Secoes ordenadas por sortOrder (10 antes de 20)
    expect(parsed.sections.map((s) => s.id)).toEqual(["sec-1", "sec-2"]);
    expect(parsed.sections[0]?.anchorId).toBe("secao-definicao-1");

    // Linhas terapeuticas ordenadas por categoria (first_line antes de second_line)
    expect(parsed.therapeuticLines.map((l) => l.category)).toEqual([
      "first_line",
      "second_line",
    ]);

    // Sanitizacao de URLs: https preservado, javascript: descartado
    expect(parsed.embeddedReferences[0]?.url).toBe(
      "https://diretriz.exemplo.org/doc",
    );
    expect(parsed.embeddedReferences[1]?.url).toBeNull();

    // Rejeita entityId divergente
    expect(
      parseDiseasePublishedSnapshot(buildValidSnapshot("dis-outro"), "dis-001"),
    ).toBeNull();

    // Rejeita payload corrompido ou nulo
    expect(parseDiseasePublishedSnapshot(null, "dis-001")).toBeNull();
    expect(
      parseDiseasePublishedSnapshot({ broken: true }, "dis-001"),
    ).toBeNull();
  });

  it("formata texto limpo para copia de secao e de linha terapeutica sem marcacoes de interface", () => {
    const parsed = parseDiseasePublishedSnapshot(
      buildValidSnapshot("dis-001"),
      "dis-001",
    )!;

    // Secao com copyableText explicito
    expect(buildCleanCopyTextForSection(parsed.sections[0]!)).toBe(
      "Definição limpa para cópia rápida.",
    );

    // Secao sem copyableText limpa markdown automaticamente
    const copiedDiagnosis = buildCleanCopyTextForSection(parsed.sections[1]!);
    expect(copiedDiagnosis).toContain("Diagnóstico");
    expect(copiedDiagnosis).toContain("Confirmar por critérios objetivos.");
    expect(copiedDiagnosis).not.toContain("**");

    // Linha terapeutica inclui categoria, condicao, recomendacao, farmacos e contraindicacoes
    const copiedLine = buildCleanCopyTextForTherapeuticLine(
      parsed.therapeuticLines[1]!,
    );
    expect(copiedLine).toContain("Segunda linha — Esquema de segunda linha");
    expect(copiedLine).toContain("Fármaco B — 10 mg VO 1x/dia");
    expect(copiedLine).toContain("Evitar em hipersensibilidade prévia.");
  });

  it("getPublishedDiseaseChapter le EXCLUSIVAMENTE do published_snapshot sob withActorTransaction + SET LOCAL, sem consultar tabelas operacionais", async () => {
    const fake = createFakeChapterPgClient({
      specialtyRows: [["sp-cardio", "cardiologia", "Cardiologia"]],
      diseaseRows: [
        [
          "dis-001",
          "condicao-teste",
          "dis-parent",
          "public_selected",
          "ver-002",
          new Date("2026-12-30T10:00:00Z"),
          false,
        ],
      ],
      parentRows: [["sindrome-pai", "Síndrome Pai"]],
      versionRows: [
        [
          "ver-002",
          2,
          buildValidSnapshot("dis-001"),
          "Atualização com revisão editorial v2",
          new Date("2026-12-30T15:00:00Z"),
        ],
      ],
      historyRows: [
        [
          2,
          "Atualização com revisão editorial v2",
          new Date("2026-12-30T15:00:00Z"),
          null,
        ],
        [
          1,
          "Publicação inicial validada",
          new Date("2026-12-01T12:00:00Z"),
          null,
        ],
      ],
    });

    const result = await getPublishedDiseaseChapter(
      ANONYMOUS_ACTOR,
      "Cardiologia",
      "condicao-teste",
      {
        env: {
          HYPERDRIVE: {
            connectionString:
              "postgresql://clinbase_app:x@hyperdrive.local/clinbase_dev",
          },
        },
        clientFactory: () => fake.client,
        isProduction: true,
      },
    );

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;

    expect(result.chapter.name).toBe("Condição Clínica de Teste");
    expect(result.chapter.versionNumber).toBe(2);
    expect(result.chapter.parentChapter).toEqual({
      slug: "sindrome-pai",
      name: "Síndrome Pai",
    });
    expect(result.chapter.sections).toHaveLength(2);
    expect(result.chapter.therapeuticLines).toHaveLength(2);
    expect(result.chapter.references).toHaveLength(2);
    expect(result.chapter.versionHistory).toHaveLength(2);

    // Transacao + SET LOCAL + encerramento garantido
    expect(fake.queries[0]?.text.toLowerCase()).toBe("begin");
    expect(fake.queries[1]?.text).toContain("pg_catalog.set_config('app.actor_id'");
    expect(fake.queries[2]?.text).toContain(
      "pg_catalog.set_config('app.actor_role'",
    );
    expect(fake.queries[2]?.values).toEqual(["anon"]);
    expect(fake.queries[fake.queries.length - 1]?.text.toLowerCase()).toBe(
      "commit",
    );
    expect(fake.getState()).toEqual({ connected: true, ended: true });

    // Garantia critica: NENHUMA consulta a tabelas operacionais de rascunho ou auditoria
    const allSql = fake.queries.map((q) => q.text).join("\n");
    expect(allSql).not.toMatch(/disease_sections/i);
    expect(allSql).not.toMatch(/therapeutic_lines/i);
    expect(allSql).not.toMatch(/audit_logs/i);
  });

  it("bloqueia conteudo authenticated_only para anon (requires_auth) sem vazar dados e libera para reader", async () => {
    const specialtyRows = [["sp-cardio", "cardiologia", "Cardiologia"]];
    const diseaseRows = [
      [
        "dis-priv",
        "capitulo-restrito",
        null,
        "authenticated_only",
        "ver-priv",
        new Date("2026-12-30T10:00:00Z"),
        false,
      ],
    ];
    const versionRows = [
      [
        "ver-priv",
        1,
        buildValidSnapshot("dis-priv"),
        "Versão inicial restrita",
        new Date("2026-12-30T12:00:00Z"),
      ],
    ];

    const anonClient = createFakeChapterPgClient({
      specialtyRows,
      diseaseRows,
      versionRows,
    });
    const anonResult = await getPublishedDiseaseChapter(
      ANONYMOUS_ACTOR,
      "cardiologia",
      "capitulo-restrito",
      {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:x@hyperdrive.local/db",
          },
        },
        clientFactory: () => anonClient.client,
      },
    );

    expect(anonResult).toEqual({
      status: "requires_auth",
      specialty: { slug: "cardiologia", name: "Cardiologia" },
    });
    // Nem sequer consulta content_versions quando bloqueado
    expect(
      anonClient.queries.some((q) => /from\s+"content_versions"/i.test(q.text)),
    ).toBe(false);

    const readerActor = createServerVerifiedActorContext({
      actorId: "usr-reader-1",
      role: "reader",
    });
    const readerClient = createFakeChapterPgClient({
      specialtyRows,
      diseaseRows,
      versionRows,
      historyRows: [
        [1, "Versão inicial restrita", new Date("2026-12-30T12:00:00Z"), null],
      ],
    });
    const readerResult = await getPublishedDiseaseChapter(
      readerActor,
      "cardiologia",
      "capitulo-restrito",
      {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:x@hyperdrive.local/db",
          },
        },
        clientFactory: () => readerClient.client,
      },
    );
    expect(readerResult.status).toBe("ok");
  });

  it("bloqueia is_demo_placeholder em producao e permite identificacao explicita em dev", async () => {
    const baseOpts = {
      specialtyRows: [["sp-cardio", "cardiologia", "Cardiologia"]],
      diseaseRows: [
        [
          "dis-demo",
          "exemplo-dev",
          null,
          "public_selected",
          "ver-demo",
          null,
          true,
        ],
      ],
      versionRows: [
        [
          "ver-demo",
          1,
          buildValidSnapshot("dis-demo"),
          "Placeholder de desenvolvimento",
          new Date("2026-12-30T12:00:00Z"),
        ],
      ],
    };

    const prodClient = createFakeChapterPgClient(baseOpts);
    const prodResult = await getPublishedDiseaseChapter(
      ANONYMOUS_ACTOR,
      "cardiologia",
      "exemplo-dev",
      {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:x@hyperdrive.local/db",
          },
        },
        clientFactory: () => prodClient.client,
        isProduction: true,
      },
    );
    expect(prodResult).toEqual({ status: "not_found" });

    const devClient = createFakeChapterPgClient(baseOpts);
    const devResult = await getPublishedDiseaseChapter(
      ANONYMOUS_ACTOR,
      "cardiologia",
      "exemplo-dev",
      {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:x@hyperdrive.local/db",
          },
        },
        clientFactory: () => devClient.client,
        isProduction: false,
      },
    );
    expect(devResult.status).toBe("ok");
    if (devResult.status === "ok") {
      expect(devResult.chapter.isDemoPlaceholder).toBe(true);
    }
  });

  it("retorna invalid_snapshot quando published_snapshot esta corrompido ou ausente e degrada com seguranca em falha de referencias ou banco", async () => {
    const invalidClient = createFakeChapterPgClient({
      specialtyRows: [["sp-cardio", "cardiologia", "Cardiologia"]],
      diseaseRows: [
        [
          "dis-corrupt",
          "capitulo-corrompido",
          null,
          "public_selected",
          "ver-corrupt",
          null,
          false,
        ],
      ],
      versionRows: [
        [
          "ver-corrupt",
          1,
          { schemaVersion: 1, entityType: "disease", broken: true },
          "Versão inválida",
          new Date("2026-12-30T12:00:00Z"),
        ],
      ],
    });

    const invalidResult = await getPublishedDiseaseChapter(
      ANONYMOUS_ACTOR,
      "cardiologia",
      "capitulo-corrompido",
      {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:x@hyperdrive.local/db",
          },
        },
        clientFactory: () => invalidClient.client,
      },
    );
    expect(invalidResult).toEqual({
      status: "invalid_snapshot",
      specialty: { slug: "cardiologia", name: "Cardiologia" },
    });

    // Fallback de referencias via sourceIds falhando -> referencesLoadFailed = true sem derrubar o capitulo
    const snapshotWithOnlySourceIds = buildValidSnapshot("dis-src");
    snapshotWithOnlySourceIds.data.references = [];
    const failedRefsClient = createFakeChapterPgClient({
      specialtyRows: [["sp-cardio", "cardiologia", "Cardiologia"]],
      diseaseRows: [
        [
          "dis-src",
          "capitulo-com-ref-id",
          null,
          "public_selected",
          "ver-src",
          null,
          false,
        ],
      ],
      versionRows: [
        [
          "ver-src",
          1,
          snapshotWithOnlySourceIds,
          "Versão 1",
          new Date("2026-12-30T12:00:00Z"),
        ],
      ],
      failSourcesQuery: true,
    });
    const failedRefsResult = await getPublishedDiseaseChapter(
      ANONYMOUS_ACTOR,
      "cardiologia",
      "capitulo-com-ref-id",
      {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:x@hyperdrive.local/db",
          },
        },
        clientFactory: () => failedRefsClient.client,
      },
    );
    expect(failedRefsResult.status).toBe("ok");
    if (failedRefsResult.status === "ok") {
      expect(failedRefsResult.chapter.referencesLoadFailed).toBe(true);
      expect(failedRefsResult.chapter.references).toEqual([]);
    }

    // Erro de conectividade -> LibraryDatabaseUnavailableError + encerramento do cliente
    const failingClient = createFakeChapterPgClient({ failOnConnect: true });
    await expect(
      getPublishedDiseaseChapter(ANONYMOUS_ACTOR, "cardiologia", "qualquer", {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:x@127.0.0.1:1/db",
          },
        },
        clientFactory: () => failingClient.client,
      }),
    ).rejects.toBeInstanceOf(LibraryDatabaseUnavailableError);
    expect(failingClient.getState().ended).toBe(true);
  });

  it("API GET /api/library/[slug]/[diseaseSlug] retorna 404, 401 sem vazamento, 503 e 200 com Cache-Control no-store", async () => {
    const req = new Request(
      "http://localhost:3000/api/library/cardiologia/teste",
    );

    loadChapterMock.mockResolvedValueOnce({ status: "not_found" });
    const res404 = await getChapterApi(req, {
      params: Promise.resolve({ slug: "cardiologia", diseaseSlug: "inexistente" }),
    });
    expect(res404.status).toBe(404);
    expect(await res404.json()).toMatchObject({ error: "CHAPTER_NOT_FOUND" });

    loadChapterMock.mockResolvedValueOnce({
      status: "requires_auth",
      specialty: { slug: "cardiologia", name: "Cardiologia" },
    });
    const res401 = await getChapterApi(req, {
      params: Promise.resolve({ slug: "cardiologia", diseaseSlug: "restrito" }),
    });
    expect(res401.status).toBe(401);
    expect(res401.headers.get("cache-control")).toBe("no-store");
    const body401 = (await res401.json()) as Record<string, unknown>;
    expect(body401.error).toBe("AUTH_REQUIRED");
    expect(body401.chapter).toBeUndefined();

    loadChapterMock.mockResolvedValueOnce({
      status: "invalid_snapshot",
      specialty: { slug: "cardiologia", name: "Cardiologia" },
    });
    const res503Invalid = await getChapterApi(req, {
      params: Promise.resolve({ slug: "cardiologia", diseaseSlug: "corrompido" }),
    });
    expect(res503Invalid.status).toBe(503);
    expect(await res503Invalid.json()).toMatchObject({
      error: "INVALID_PUBLISHED_SNAPSHOT",
    });

    loadChapterMock.mockResolvedValueOnce({ status: "unavailable" });
    const res503Down = await getChapterApi(req, {
      params: Promise.resolve({ slug: "cardiologia", diseaseSlug: "teste" }),
    });
    expect(res503Down.status).toBe(503);
    expect(await res503Down.json()).toMatchObject({
      error: "LIBRARY_UNAVAILABLE",
    });

    loadChapterMock.mockResolvedValueOnce({
      status: "ok",
      chapter: {
        diseaseId: "dis-001",
        slug: "teste",
        name: "Capítulo Validado",
      },
    });
    const res200 = await getChapterApi(req, {
      params: Promise.resolve({ slug: "cardiologia", diseaseSlug: "teste" }),
    });
    expect(res200.status).toBe(200);
    expect(res200.headers.get("cache-control")).toBe("no-store");
    expect(await res200.json()).toMatchObject({
      chapter: { name: "Capítulo Validado" },
    });
  });
});
