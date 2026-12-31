import { describe, expect, it } from "vitest";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import {
  buildDiseaseHierarchyTree,
  getSpecialtyLibrary,
  LibraryDatabaseUnavailableError,
  listLibrarySpecialties,
  type LibraryDiseaseSummary,
} from "@/services/library";

interface RecordedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

function createFakeLibraryPgClient(options?: {
  specialtyRows?: unknown[][];
  countRows?: unknown[][];
  diseaseRows?: unknown[][];
  failOnConnect?: boolean;
}) {
  const queries: RecordedQuery[] = [];
  let connected = false;
  let ended = false;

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
      if (/from\s+"diseases"/i.test(text) && /group by/i.test(text)) {
        return { rows: options?.countRows ?? [] };
      }
      if (/from\s+"diseases"/i.test(text)) {
        return { rows: options?.diseaseRows ?? [] };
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

describe("CLINBASE — Bloco A (Servico da Biblioteca Clinica com RLS e Hyperdrive)", () => {
  it("buildDiseaseHierarchyTree monta arvore multi-nivel ordenada, promove orfaos por RLS e previne ciclos", () => {
    const baseDate = new Date("2026-12-30T12:00:00Z");
    const rows: LibraryDiseaseSummary[] = [
      {
        id: "d-sub-2",
        specialtyId: "sp-cardio",
        parentId: "d-root-1",
        slug: "edema-agudo-pulmao",
        name: "Edema Agudo de Pulmão",
        summary: "Descompensação aguda com congestão pulmonar.",
        icd10Codes: ["J81"],
        visibility: "authenticated_only",
        currentVersion: 1,
        lastReviewedAt: baseDate,
        sortOrder: 2,
      },
      {
        id: "d-sub-1",
        specialtyId: "sp-cardio",
        parentId: "d-root-1",
        slug: "choque-cardiogenico",
        name: "Choque Cardiogênico",
        summary: "Hipoperfusão tecidual por falência ventricular.",
        icd10Codes: ["R57.0"],
        visibility: "public_selected",
        currentVersion: 1,
        lastReviewedAt: baseDate,
        sortOrder: 1,
      },
      {
        id: "d-root-1",
        specialtyId: "sp-cardio",
        parentId: null,
        slug: "insuficiencia-cardiaca",
        name: "Insuficiência Cardíaca",
        summary: "Síndrome clínica complexa de disfunção ventricular.",
        icd10Codes: ["I50"],
        visibility: "public_selected",
        currentVersion: 2,
        lastReviewedAt: baseDate,
        sortOrder: 1,
      },
      // Filho public_selected cujo pai authenticated_only ficou oculto pelo RLS para anon
      {
        id: "d-orphan",
        specialtyId: "sp-cardio",
        parentId: "d-hidden-parent",
        slug: "fibrilacao-atrial",
        name: "Fibrilação Atrial",
        summary: "Taquiarritmia supraventricular irregular.",
        icd10Codes: ["I48"],
        visibility: "public_selected",
        currentVersion: 1,
        lastReviewedAt: baseDate,
        sortOrder: 2,
      },
    ];

    const tree = buildDiseaseHierarchyTree(rows);
    expect(tree).toHaveLength(2);
    expect(tree[0]?.slug).toBe("insuficiencia-cardiaca");
    expect(tree[0]?.depth).toBe(1);
    expect(tree[0]?.children.map((c) => c.slug)).toEqual([
      "choque-cardiogenico",
      "edema-agudo-pulmao",
    ]);
    expect(tree[0]?.children[0]?.depth).toBe(2);

    // No orfao promovido para raiz visivel
    expect(tree[1]?.slug).toBe("fibrilacao-atrial");
    expect(tree[1]?.depth).toBe(1);

    // Protecao contra ciclo isolado
    const cyclicRows: LibraryDiseaseSummary[] = [
      { ...rows[0]!, id: "cyc-a", parentId: "cyc-b", slug: "cyc-a", name: "A" },
      { ...rows[0]!, id: "cyc-b", parentId: "cyc-a", slug: "cyc-b", name: "B" },
    ];
    const cyclicTree = buildDiseaseHierarchyTree(cyclicRows);
    expect(cyclicTree).toHaveLength(1);
    expect(cyclicTree[0]?.children).toHaveLength(1);
  });

  it("listLibrarySpecialties executa sob withActorTransaction com SET LOCAL e restringe anon a public_selected", async () => {
    const fake = createFakeLibraryPgClient({
      specialtyRows: [
        ["sp-1", "cardiologia", "Cardiologia", null, null, true, 1],
        ["sp-2", "urologia", "Urologia", null, null, true, 4],
      ],
      countRows: [["sp-1", 2]],
    });

    const result = await listLibrarySpecialties(ANONYMOUS_ACTOR, {
      env: {
        HYPERDRIVE: {
          connectionString: "postgresql://clinbase_app:x@hyperdrive.local/clinbase_dev",
        },
      },
      clientFactory: () => fake.client,
    });

    expect(result.status).toBe("ok");
    expect(result.accessLevel).toBe("anonymous");
    expect(result.actorRole).toBe("anon");
    expect(result.totalPublishedChapters).toBe(2);
    expect(result.specialties).toHaveLength(2);
    expect(result.specialties[0]).toMatchObject({
      slug: "cardiologia",
      publishedChapterCount: 2,
      maturity: "published",
    });
    expect(result.specialties[1]).toMatchObject({
      slug: "urologia",
      publishedChapterCount: 0,
      maturity: "specialty_registered",
    });

    // Verifica transacao + SET LOCAL + encerramento seguro do client
    expect(fake.queries[0]?.text.toLowerCase()).toBe("begin");
    expect(fake.queries[1]?.text).toContain("pg_catalog.set_config('app.actor_id'");
    expect(fake.queries[1]?.values).toEqual([""]);
    expect(fake.queries[2]?.text).toContain("pg_catalog.set_config('app.actor_role'");
    expect(fake.queries[2]?.values).toEqual(["anon"]);
    expect(fake.queries[fake.queries.length - 1]?.text.toLowerCase()).toBe("commit");
    expect(fake.getState()).toEqual({ connected: true, ended: true });

    // Verifica filtros obrigatorios na query de diseases para anon
    const diseaseCountQuery = fake.queries.find((q) =>
      /from\s+"diseases"/i.test(q.text),
    );
    expect(diseaseCountQuery?.text).toContain('"editorial_status"');
    expect(diseaseCountQuery?.text).toContain('"published_version_id" is not null');
    expect(diseaseCountQuery?.text).toContain('"is_demo_placeholder"');
    expect(diseaseCountQuery?.text).toContain('"visibility"');
    expect(diseaseCountQuery?.values).toContain("published");
    expect(diseaseCountQuery?.values).toContain("public_selected");
  });

  it("getSpecialtyLibrary aplica papel autenticado (incluindo editor) filtrando estritamente capitulos publicados", async () => {
    const editorActor = createServerVerifiedActorContext({
      actorId: "usr_editor_01",
      role: "editor",
    });
    const fake = createFakeLibraryPgClient({
      specialtyRows: [["sp-1", "cardiologia", "Cardiologia", "Coração", null, true, 1]],
      diseaseRows: [
        [
          "d-1",
          "sp-1",
          null,
          "hipertensao-arterial",
          "Hipertensão Arterial",
          "Resumo validado.",
          ["I10"],
          "authenticated_only",
          1,
          new Date("2026-12-30T00:00:00Z"),
          1,
          null,
        ],
      ],
    });

    const result = await getSpecialtyLibrary(editorActor, "Cardiologia", {
      env: {
        HYPERDRIVE: {
          connectionString: "postgresql://clinbase_app:x@hyperdrive.local/clinbase_dev",
        },
      },
      clientFactory: () => fake.client,
    });

    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.accessLevel).toBe("authenticated");
    expect(result.totalPublishedChapters).toBe(1);
    expect(result.chapterTree[0]?.slug).toBe("hipertensao-arterial");

    // Mesmo para editor, a biblioteca publica filtra estritamente published + published_version_id + is_demo_placeholder=false
    const diseaseQuery = fake.queries.find((q) => /from\s+"diseases"/i.test(q.text));
    expect(diseaseQuery?.text).toContain('"editorial_status"');
    expect(diseaseQuery?.text).toContain('"published_version_id" is not null');
    expect(diseaseQuery?.text).toContain('"is_demo_placeholder"');
    expect(diseaseQuery?.text).not.toContain('"visibility" =');
    expect(fake.queries[1]?.values).toEqual(["usr_editor_01"]);
    expect(fake.queries[2]?.values).toEqual(["editor"]);
  });

  it("retorna not_found para slug vazio ou inexistente e encapsula falha de conexao em LibraryDatabaseUnavailableError", async () => {
    const notFoundEmpty = await getSpecialtyLibrary(ANONYMOUS_ACTOR, "   ");
    expect(notFoundEmpty).toEqual({ status: "not_found" });

    const emptyClient = createFakeLibraryPgClient({ specialtyRows: [] });
    const notFoundDb = await getSpecialtyLibrary(ANONYMOUS_ACTOR, "inexistente", {
      env: {
        HYPERDRIVE: {
          connectionString: "postgresql://clinbase_app:x@hyperdrive.local/clinbase_dev",
        },
      },
      clientFactory: () => emptyClient.client,
    });
    expect(notFoundDb).toEqual({ status: "not_found" });

    const failingClient = createFakeLibraryPgClient({ failOnConnect: true });
    await expect(
      listLibrarySpecialties(ANONYMOUS_ACTOR, {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app:secret@127.0.0.1:1/db",
          },
        },
        clientFactory: () => failingClient.client,
      }),
    ).rejects.toBeInstanceOf(LibraryDatabaseUnavailableError);
    expect(failingClient.getState().ended).toBe(true);
  });
});
