import fs from "node:fs";
import path from "node:path";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { ANONYMOUS_ACTOR } from "@/db/actor";
import { createServerVerifiedActorContext } from "@/db/internal/verified-actor";
import type { PgClientLike, PgQueryConfigLike } from "@/db/runtime";
import { activeIngredients, medications } from "@/db/schema";
import { getPharmacologyDetailBySlug } from "@/services/pharmacology/pharmacology-service";

interface CapturedQuery {
  readonly text: string;
  readonly values: readonly unknown[];
}

function createPharmacologySpyClient(options: {
  readonly returnPublishedMed?: boolean;
}) {
  const queries: CapturedQuery[] = [];
  const ingredientRow = {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "carvedilol",
    normalized_name: "carvedilol",
    display_name: "Carvedilol",
    dcb_name: "Carvedilol",
    dcb_code: null,
    synonyms: [],
    therapeutic_classes: ["Betabloqueador"],
    is_combination: false,
    is_high_risk_medication: false,
    high_risk_category: null,
    medication_id: "22222222-2222-4222-8222-222222222222",
    match_confidence: "official_id_confirmed",
    identity_classification: "official_rename_name",
    identity_verification_method: null,
    identity_source_version: "RENAME 2024",
    identity_verified_at: null,
    name_history: [],
    specialty_tags: [],
    clinical_review_status: "unreviewed_regulatory_only",
    ingestion_run_id: null,
    source_provenance: null,
    is_active: true,
    created_at: new Date(),
    updated_at: new Date(),
  };

  const publishedMedRow = {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "carvedilol",
    generic_name: "Carvedilol",
    dcb_name: "Carvedilol",
    dcb_code: null,
    brand_names: [],
    synonyms: [],
    popular_terms: [],
    pharmacological_class: "Betabloqueador",
    mechanism_of_action: "Antagonismo beta/alfa1",
    pharmacokinetics: null,
    indications: "ICFEr",
    renal_adjustment: null,
    hepatic_adjustment: null,
    contraindications: null,
    adverse_reactions: null,
    pregnancy_lactation: null,
    special_precautions: null,
    monitoring: null,
    visibility: "public_selected",
    editorial_status: "published",
    current_version: 1,
    published_version_id: "33333333-3333-4333-8333-333333333333",
    has_unpublished_changes: false,
    last_reviewed_at: new Date(),
    last_reviewed_by: "rev_1",
    is_demo_placeholder: false,
    created_at: new Date(),
    updated_at: new Date(),
    active_ingredient_id: "11111111-1111-4111-8111-111111111111",
    monograph_workflow_stage: "published",
    pediatric_use: null,
    geriatric_use: null,
    special_situations: null,
    brazilian_divergence_summary: null,
    clinical_references: [],
    primary_specialty_slugs: [],
  };

  const ingredientTuple = getTableConfig(activeIngredients).columns.map(
    (col) => ingredientRow[col.name as keyof typeof ingredientRow] ?? null,
  );
  const publishedMedTuple = getTableConfig(medications).columns.map(
    (col) => publishedMedRow[col.name as keyof typeof publishedMedRow] ?? null,
  );

  const client: PgClientLike = {
    async connect() {},
    async end() {},
    async query(queryTextOrConfig: string | PgQueryConfigLike, values?: readonly unknown[]) {
      const text =
        typeof queryTextOrConfig === "string"
          ? queryTextOrConfig
          : queryTextOrConfig.text;
      const effectiveValues =
        values ??
        (typeof queryTextOrConfig === "string"
          ? []
          : (queryTextOrConfig.values ?? []));
      queries.push({ text, values: effectiveValues });

      if (text.includes('from "active_ingredients"')) {
        return { rows: [ingredientTuple] };
      }
      if (text.includes('from "medications"') && options.returnPublishedMed) {
        return { rows: [publishedMedTuple] };
      }
      return { rows: [] };
    },
  };

  return { client, queries };
}

describe("CLINBASE — Etapa 12A: Hardening Editorial F-01 e F-03 (RLS + Camada de Servico)", () => {
  it("migration 0012 substitui policies permissivas legadas e adiciona policies RESTRICTIVE (AND) sem SECURITY DEFINER", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "drizzle/migrations/0012_harden_pharmacology_child_rls.sql",
    );
    const content = fs.readFileSync(sqlPath, "utf8");
    const clean = content.replace(/--[^\r\n]*/g, "");

    expect(clean).not.toMatch(/\bSECURITY\s+DEFINER\b/i);
    expect(clean).not.toMatch(/\bTO\s+PUBLIC\b/i);

    // F-01: medication_dosages
    expect(clean).toContain("DROP POLICY IF EXISTS medication_dosages_select_policy ON public.medication_dosages;");
    expect(clean).toContain("CREATE POLICY medication_dosages_select_policy ON public.medication_dosages");
    expect(clean).toContain("CREATE POLICY medication_dosages_restrict_public_reviewed ON public.medication_dosages");
    expect(clean).toContain("AS RESTRICTIVE FOR SELECT TO clinbase_app");
    expect(clean).toContain("clinical_review_status = 'clinically_reviewed'");

    // F-01: medication_interactions
    expect(clean).toContain("DROP POLICY IF EXISTS medication_interactions_select_policy ON public.medication_interactions;");
    expect(clean).toContain("CREATE POLICY medication_interactions_select_policy ON public.medication_interactions");
    expect(clean).toContain("CREATE POLICY medication_interactions_restrict_public_published ON public.medication_interactions");
    expect(clean).toContain("editorial_status = 'published'");

    // F-03: medication_sus_status
    expect(clean).toContain("DROP POLICY IF EXISTS medication_sus_status_select_policy ON public.medication_sus_status;");
    expect(clean).toContain("CREATE POLICY medication_sus_status_select_policy ON public.medication_sus_status");
    expect(clean).toContain("CREATE POLICY medication_sus_status_restrict_public_verified ON public.medication_sus_status");
    expect(clean).toContain("verification_status = 'verified'");

    // Preserva ENABLE + FORCE RLS
    for (const tbl of [
      "medication_dosages",
      "medication_interactions",
      "medication_sus_status",
    ]) {
      expect(clean).toContain(`ALTER TABLE public.${tbl} ENABLE ROW LEVEL SECURITY;`);
      expect(clean).toContain(`ALTER TABLE public.${tbl} FORCE ROW LEVEL SECURITY;`);
    }
  });

  it("getPharmacologyDetailBySlug aplica filtros explicitos de defesa em profundidade para anon e reader mesmo com monografia publicada", async () => {
    const reader = createServerVerifiedActorContext({
      actorId: "usr_reader_1",
      role: "reader",
    });

    for (const [label, actor] of [
      ["anon", ANONYMOUS_ACTOR],
      ["reader", reader],
    ] as const) {
      const spy = createPharmacologySpyClient({ returnPublishedMed: true });
      const res = await getPharmacologyDetailBySlug(actor, "carvedilol", {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app@hyperdrive.local/clinbase_dev",
          },
        },
        clientFactory: () => spy.client,
      });

      expect(res.status).toBe("ok");

      const medQuery = spy.queries.find((q) => q.text.includes('from "medications"'));
      expect(medQuery, `${label}: query em medications ausente`).toBeDefined();
      expect(medQuery?.text).toContain('"medications"."editorial_status" = ');
      expect(medQuery?.values).toContain("published");
      expect(medQuery?.text).toContain('"medications"."published_version_id" is not null');
      if (label === "anon") {
        expect(medQuery?.text).toContain('"medications"."visibility" = ');
        expect(medQuery?.values).toContain("public_selected");
      }

      const dosageQuery = spy.queries.find((q) => q.text.includes('from "medication_dosages"'));
      expect(dosageQuery, `${label}: query em medication_dosages ausente`).toBeDefined();
      expect(dosageQuery?.text).toContain('"medication_dosages"."clinical_review_status" = ');
      expect(dosageQuery?.values).toContain("clinically_reviewed");

      const interactionQuery = spy.queries.find((q) =>
        q.text.includes('from "medication_interactions"'),
      );
      expect(interactionQuery, `${label}: query em medication_interactions ausente`).toBeDefined();
      expect(interactionQuery?.text).toContain('"medication_interactions"."editorial_status" = ');
      expect(interactionQuery?.values).toContain("published");

      const susQuery = spy.queries.find((q) =>
        q.text.includes('from "medication_sus_status"'),
      );
      expect(susQuery, `${label}: query em medication_sus_status ausente`).toBeDefined();
      expect(susQuery?.text).toContain('"medication_sus_status"."verification_status" = ');
      expect(susQuery?.values).toContain("verified");
    }
  });

  it("getPharmacologyDetailBySlug preserva acesso editorial completo (drafts/pendentes) para editor, clinical_reviewer e admin", async () => {
    for (const role of ["editor", "clinical_reviewer", "admin"] as const) {
      const actor = createServerVerifiedActorContext({
        actorId: `usr_${role}`,
        role,
      });
      const spy = createPharmacologySpyClient({ returnPublishedMed: true });
      const res = await getPharmacologyDetailBySlug(actor, "carvedilol", {
        env: {
          HYPERDRIVE: {
            connectionString: "postgresql://clinbase_app@hyperdrive.local/clinbase_dev",
          },
        },
        clientFactory: () => spy.client,
      });

      expect(res.status).toBe("ok");

      const dosageQuery = spy.queries.find((q) => q.text.includes('from "medication_dosages"'));
      expect(dosageQuery?.text).not.toContain('"medication_dosages"."clinical_review_status" = ');

      const interactionQuery = spy.queries.find((q) =>
        q.text.includes('from "medication_interactions"'),
      );
      expect(interactionQuery?.text).not.toContain('"medication_interactions"."editorial_status" = ');

      const susQuery = spy.queries.find((q) =>
        q.text.includes('from "medication_sus_status"'),
      );
      expect(susQuery?.text).not.toContain('"medication_sus_status"."verification_status" = ');
    }
  });
});
