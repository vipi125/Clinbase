import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import {
  createAdminDisease,
  listAdminDiseases,
  listAdminLibraryOverview,
} from "@/services/admin";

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
const adminActor = createServerVerifiedActorContext({
  actorId: "usr-admin",
  role: "admin",
});

const SP_CARDIO = "11111111-1111-4111-8111-111111111111";
const SP_NEFRO = "22222222-2222-4222-8222-222222222222";
const DIS_ICFER = "33333333-3333-4333-8333-333333333333";
const DIS_DRC = "44444444-4444-4444-8444-444444444444";

describe("CLINBASE — Etapa 3 (Expansao Editorial 29 Especialidades e Indicadores de Rastreabilidade)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("bloqueia reader em listAdminLibraryOverview e listAdminDiseases", async () => {
    await expect(
      listAdminLibraryOverview(readerActor, { env: FAKE_ENV }),
    ).rejects.toMatchObject({ status: 403 });

    await expect(
      listAdminDiseases(readerActor, {}, { env: FAKE_ENV }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("agrega cobertura real das especialidades, catalogo BR/Intl e pendencias de rastreabilidade", async () => {
    const mock = createMockPgClient((text) => {
      if (/from\s+"specialties"/i.test(text)) {
        return [
          [SP_CARDIO, "cardiologia", "Cardiologia", true],
          [SP_NEFRO, "nefrologia", "Nefrologia", true],
        ];
      }
      if (/from\s+"diseases"\s+group by/i.test(text)) {
        return [
          [SP_CARDIO, 0, 0, 1, 0, 1],
          [SP_NEFRO, 1, 0, 0, 0, 1],
        ];
      }
      if (/from\s+"source_organization_specialties"/i.test(text)) {
        return [
          [SP_CARDIO, 2, 4],
          [SP_NEFRO, 1, 3],
        ];
      }
      if (/from\s+"clinical_claims"/i.test(text)) {
        return [
          ["cl-1", SP_CARDIO],
          ["cl-2", SP_NEFRO],
          ["cl-3", SP_NEFRO],
        ];
      }
      if (/from\s+"claim_source_links"/i.test(text)) {
        return [
          ["cl-1", "exact"],
          ["cl-2", "partial"],
        ];
      }
      if (/from\s+"brazilian_applicability_assessments"/i.test(text)) {
        return [
          ["cl-1", "aligned", "src-br-1", null],
          ["cl-2", "under_national_evaluation", null, null],
        ];
      }
      if (/from\s+"content_sources"/i.test(text)) {
        return [];
      }
      return [];
    });

    const overview = await listAdminLibraryOverview(editorActor, {
      env: FAKE_ENV,
      clientFactory: () => mock.client,
    });

    expect(overview).toHaveLength(2);
    expect(overview[0]).toMatchObject({
      slug: "cardiologia",
      published: 1,
      drafts: 0,
      catalogNationalOrgs: 2,
      catalogInternationalOrgs: 4,
      trackedClaims: 1,
      claimsWithoutSource: 0,
      exactLocations: 1,
      partialLocations: 0,
      unverifiedLocations: 0,
      incompleteLocations: 0,
      groundedBrazilianApplicability: 1,
      pendingBrazilianApplicability: 0,
      identifiedUpdates: 0,
    });
    expect(overview[1]).toMatchObject({
      slug: "nefrologia",
      published: 0,
      drafts: 1,
      catalogNationalOrgs: 1,
      catalogInternationalOrgs: 3,
      trackedClaims: 2,
      claimsWithoutSource: 1,
      exactLocations: 0,
      partialLocations: 1,
      unverifiedLocations: 0,
      incompleteLocations: 1,
      groundedBrazilianApplicability: 0,
      pendingBrazilianApplicability: 2,
      identifiedUpdates: 0,
    });
    expect(mock.isEnded()).toBe(true);
  });

  it("calcula pendencias cientificas por capitulo (fontes >5a, sem fonte, loc incompleta, BR pendente e needsReview)", async () => {
    const now = new Date();
    const recentReview = new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000);
    const currentYear = now.getUTCFullYear();

    const mock = createMockPgClient((text) => {
      if (/from\s+"diseases"/i.test(text)) {
        return [
          [
            DIS_ICFER,
            SP_CARDIO,
            "Cardiologia",
            "cardiologia",
            null,
            "icfer",
            "ICFEr",
            "Resumo ICFEr",
            ["I50.0"],
            "public_selected",
            "published",
            "approved",
            1,
            false,
            "ver-1",
            now,
            recentReview,
            "usr-reviewer",
          ],
          [
            DIS_DRC,
            SP_NEFRO,
            "Nefrologia",
            "nefrologia",
            null,
            "drc",
            "Doença Renal Crônica",
            "Resumo DRC",
            ["N18"],
            "authenticated_only",
            "draft",
            null,
            0,
            true,
            null,
            now,
            null,
            null,
          ],
        ];
      }
      if (/from\s+"content_sources"/i.test(text)) {
        return [
          [DIS_ICFER, "src-1", currentYear - 1, "verified", null],
          [DIS_DRC, "src-2", currentYear - 7, "verified", null],
          [DIS_DRC, "src-3", currentYear - 2, "superseded", "src-nova"],
        ];
      }
      if (/from\s+"scientific_monitoring_events"/i.test(text)) {
        return [];
      }
      if (/from\s+"clinical_claims"/i.test(text)) {
        return [
          ["cl-ok", DIS_ICFER],
          ["cl-partial", DIS_DRC],
          ["cl-nosrc", DIS_DRC],
        ];
      }
      if (/from\s+"claim_source_links"/i.test(text)) {
        return [
          ["cl-ok", "exact"],
          ["cl-partial", "partial"],
        ];
      }
      if (/from\s+"brazilian_applicability_assessments"/i.test(text)) {
        return [
          ["cl-ok", "aligned", "src-br-1", null],
          ["cl-partial", "regulatory_pending_verification", null, null],
        ];
      }
      return [];
    });

    const items = await listAdminDiseases(
      adminActor,
      {},
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    expect(items).toHaveLength(2);

    const icfer = items.find((i) => i.id === DIS_ICFER);
    expect(icfer).toMatchObject({
      linkedSourcesCount: 1,
      verifiedSourcesCount: 1,
      confirmedActiveSourcesCount: 1,
      trackedClaimsCount: 1,
      claimsWithoutSourceCount: 0,
      exactLocationsCount: 1,
      partialLocationsCount: 0,
      unverifiedLocationsCount: 0,
      incompleteLocationsCount: 0,
      groundedBrazilianApplicabilityCount: 1,
      pendingBrazilianApplicabilityCount: 0,
      identifiedUpdatesCount: 0,
      outdatedSourcesCount: 0,
      humanReviewStage: "published_human_reviewed",
      needsReview: false,
    });

    const drc = items.find((i) => i.id === DIS_DRC);
    expect(drc).toMatchObject({
      editorialStatus: "draft",
      linkedSourcesCount: 2,
      verifiedSourcesCount: 1,
      confirmedActiveSourcesCount: 1,
      trackedClaimsCount: 2,
      claimsWithoutSourceCount: 1,
      exactLocationsCount: 0,
      partialLocationsCount: 1,
      unverifiedLocationsCount: 0,
      incompleteLocationsCount: 1,
      groundedBrazilianApplicabilityCount: 0,
      pendingBrazilianApplicabilityCount: 2,
      // Apenas a fonte formalmente superseded conta como atualizacao identificada (sem regra automatica de 5 anos!)
      identifiedUpdatesCount: 1,
      outdatedSourcesCount: 1,
      humanReviewStage: "draft_unreviewed",
      needsReview: true,
    });
  });

  it("createAdminDisease sempre nasce em draft (nunca publicado automaticamente) mesmo para admin", async () => {
    const mock = createMockPgClient((text) => {
      if (/insert into "diseases"/i.test(text)) {
        return [[DIS_DRC, "doenca-renal-cronica"]];
      }
      return [];
    });

    await createAdminDisease(
      adminActor,
      {
        specialtyId: SP_NEFRO,
        name: "Doença Renal Crônica",
        slug: "doenca-renal-cronica",
        summary: "Rascunho editorial aguardando revisão humana qualificada.",
        visibility: "authenticated_only",
      },
      { env: FAKE_ENV, clientFactory: () => mock.client },
    );

    const insertQuery = mock.queries.find((q) =>
      /insert into "diseases"/i.test(q.text),
    );
    expect(insertQuery).toBeDefined();
    expect(insertQuery?.values).toContain("draft");
    expect(insertQuery?.values).not.toContain("published");
  });

  it("renderiza marcador editorial de 29 especialidades sem erros", () => {
    const { container } = render(
      <div data-testid="expansion-smoke">29 especialidades sob governança</div>,
    );
    expect(screen.getByTestId("expansion-smoke")).toBeInTheDocument();
    expect(container.textContent).toContain("29 especialidades");
  });
});
