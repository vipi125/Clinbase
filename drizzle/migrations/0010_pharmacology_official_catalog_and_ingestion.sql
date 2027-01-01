-- ============================================================================
-- CLINBASE — Migracao 0010 (Etapa 9):
-- Farmacologia Brasileira Oficial, Proveniencia, Ingestao Auditavel,
-- Teto Regulatorio CMED (PF/PMC/PMVG), RENAME e Integracao com Biblioteca Clinica.
--
-- Garantias obrigatorias:
-- - 100% retrocompativel (Expand/Contract) com 0000–0009.
-- - ZERO funcoes SECURITY DEFINER.
-- - ENABLE + FORCE ROW LEVEL SECURITY em 100% das novas tabelas.
-- - Separacao rigorosa: dado regulatorio oficial (ANVISA/CMED/DCB/RENAME)
--   NAO equivale a ficha clinica revisada/publicada (`public.medications`).
-- - `disease_active_ingredient_links` jamais expoe capitulos em draft para anon/reader.
-- ============================================================================

-- 1. Execucoes auditaveis do pipeline de ingestao farmacologica
CREATE TABLE IF NOT EXISTS public.pharmacology_ingestion_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_key text NOT NULL,
  source_name text NOT NULL,
  source_url text NOT NULL,
  competence_label text,
  file_name text,
  file_sha256 text,
  file_encoding text,
  file_delimiter text,
  expected_columns jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'running',
  rows_read integer NOT NULL DEFAULT 0,
  rows_normalized integer NOT NULL DEFAULT 0,
  confirmed_count integer NOT NULL DEFAULT 0,
  probable_count integer NOT NULL DEFAULT 0,
  conflicting_count integer NOT NULL DEFAULT 0,
  rejected_count integer NOT NULL DEFAULT 0,
  duplicates_skipped integer NOT NULL DEFAULT 0,
  inconsistencies jsonb NOT NULL DEFAULT '[]'::jsonb,
  triggered_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CONSTRAINT pharma_ingestion_runs_status_chk CHECK (
    status IN ('running', 'completed', 'completed_with_warnings', 'failed', 'aborted_critical')
  )
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS pharma_ingestion_runs_source_started_idx
  ON public.pharmacology_ingestion_runs (source_key, started_at DESC);--> statement-breakpoint

-- 2. Principios Ativos / Substancias (DCB / ANVISA)
CREATE TABLE IF NOT EXISTS public.active_ingredients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  normalized_name text NOT NULL UNIQUE,
  display_name text NOT NULL,
  dcb_name text,
  dcb_code text,
  synonyms text[] NOT NULL DEFAULT '{}'::text[],
  therapeutic_classes text[] NOT NULL DEFAULT '{}'::text[],
  is_combination boolean NOT NULL DEFAULT false,
  is_high_risk_medication boolean NOT NULL DEFAULT false,
  high_risk_category text,
  medication_id uuid REFERENCES public.medications(id) ON DELETE SET NULL,
  match_confidence text NOT NULL DEFAULT 'official_id_confirmed',
  clinical_review_status text NOT NULL DEFAULT 'unreviewed_regulatory_only',
  ingestion_run_id uuid REFERENCES public.pharmacology_ingestion_runs(id) ON DELETE SET NULL,
  source_provenance jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT active_ingredients_match_confidence_chk CHECK (
    match_confidence IN (
      'official_id_confirmed',
      'strong_documentary_match',
      'probable_text_match',
      'unconfirmed',
      'conflicting'
    )
  ),
  CONSTRAINT active_ingredients_review_status_chk CHECK (
    clinical_review_status IN (
      'unreviewed_regulatory_only',
      'in_editorial_review',
      'clinically_reviewed'
    )
  )
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS active_ingredients_dcb_idx
  ON public.active_ingredients (dcb_name);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS active_ingredients_medication_idx
  ON public.active_ingredients (medication_id);--> statement-breakpoint

-- 3. Produtos, Apresentacoes, Registros ANVISA, Restricoes e Tetos CMED (PF/PMC/PMVG)
CREATE TABLE IF NOT EXISTS public.anvisa_regulatory_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedup_key text NOT NULL UNIQUE,
  active_ingredient_id uuid NOT NULL REFERENCES public.active_ingredients(id) ON DELETE CASCADE,
  commercial_name text NOT NULL,
  product_type text,
  holder_name text NOT NULL,
  holder_cnpj text,
  anvisa_registration_9 text,
  anvisa_registration_13 text,
  ggrem_code text,
  ean_1 text,
  registration_status text,
  registration_expires_at text,
  therapeutic_class text,
  presentation_raw text NOT NULL,
  concentration_text text,
  pharmaceutical_form text,
  route_hint text,
  stripe_classification text,
  dispensing_restriction text,
  hospital_restricted boolean NOT NULL DEFAULT false,
  use_restriction text,
  price_regime text,
  cap_applicable boolean NOT NULL DEFAULT false,
  confaz_87 boolean NOT NULL DEFAULT false,
  icms_0 boolean NOT NULL DEFAULT false,
  commercialized_recently boolean,
  pf_sem_impostos_cents integer,
  pf_18_cents integer,
  pmc_sem_impostos_cents integer,
  pmc_18_cents integer,
  pmc_20_cents integer,
  pmvg_sem_impostos_cents integer,
  pmvg_18_cents integer,
  cmed_competence text,
  match_confidence text NOT NULL DEFAULT 'official_id_confirmed',
  ingestion_run_id uuid REFERENCES public.pharmacology_ingestion_runs(id) ON DELETE SET NULL,
  source_provenance jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT anvisa_reg_products_match_confidence_chk CHECK (
    match_confidence IN (
      'official_id_confirmed',
      'strong_documentary_match',
      'probable_text_match',
      'unconfirmed',
      'conflicting'
    )
  )
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS anvisa_reg_products_ingredient_idx
  ON public.anvisa_regulatory_products (active_ingredient_id);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS anvisa_reg_products_reg9_idx
  ON public.anvisa_regulatory_products (anvisa_registration_9);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS anvisa_reg_products_reg13_idx
  ON public.anvisa_regulatory_products (anvisa_registration_13);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS anvisa_reg_products_commercial_idx
  ON public.anvisa_regulatory_products (commercial_name);--> statement-breakpoint

-- 4. Relacao explicita e rastreavel: Capitulo Clinico <-> Principio Ativo
CREATE TABLE IF NOT EXISTS public.disease_active_ingredient_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_id uuid NOT NULL REFERENCES public.diseases(id) ON DELETE CASCADE,
  therapeutic_line_id uuid REFERENCES public.therapeutic_lines(id) ON DELETE SET NULL,
  active_ingredient_id uuid NOT NULL REFERENCES public.active_ingredients(id) ON DELETE CASCADE,
  source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  role_summary text NOT NULL,
  indication_context text,
  source_location_note text,
  clinical_review_status text NOT NULL DEFAULT 'source_backed_draft',
  created_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT disease_active_ingredient_unique UNIQUE (disease_id, active_ingredient_id),
  CONSTRAINT disease_active_ing_review_chk CHECK (
    clinical_review_status IN ('source_backed_draft', 'clinically_reviewed')
  )
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS disease_active_ingredient_disease_idx
  ON public.disease_active_ingredient_links (disease_id);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS disease_active_ingredient_ing_idx
  ON public.disease_active_ingredient_links (active_ingredient_id);--> statement-breakpoint

-- 5. Evolucao retrocompativel em rename_entries e medication_dosages
ALTER TABLE public.rename_entries
  ADD COLUMN IF NOT EXISTS active_ingredient_id uuid REFERENCES public.active_ingredients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS match_confidence text NOT NULL DEFAULT 'strong_documentary_match',
  ADD COLUMN IF NOT EXISTS ingestion_run_id uuid REFERENCES public.pharmacology_ingestion_runs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS dedup_key text,
  ADD COLUMN IF NOT EXISTS source_provenance jsonb;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rename_entries_dedup_key_uq'
  ) THEN
    ALTER TABLE public.rename_entries
      ADD CONSTRAINT rename_entries_dedup_key_uq UNIQUE (dedup_key);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'rename_entries_match_confidence_chk'
  ) THEN
    ALTER TABLE public.rename_entries
      ADD CONSTRAINT rename_entries_match_confidence_chk CHECK (
        match_confidence IN (
          'official_id_confirmed',
          'strong_documentary_match',
          'probable_text_match',
          'unconfirmed',
          'conflicting'
        )
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS rename_entries_active_ingredient_id_idx
  ON public.rename_entries (active_ingredient_id);--> statement-breakpoint

ALTER TABLE public.medication_dosages
  ADD COLUMN IF NOT EXISTS active_ingredient_id uuid REFERENCES public.active_ingredients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_location text,
  ADD COLUMN IF NOT EXISTS clinical_review_status text NOT NULL DEFAULT 'unreviewed';--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_dosages_review_status_chk'
  ) THEN
    ALTER TABLE public.medication_dosages
      ADD CONSTRAINT medication_dosages_review_status_chk CHECK (
        clinical_review_status IN ('unreviewed', 'draft_extracted', 'clinically_reviewed')
      );
  END IF;
END
$$;--> statement-breakpoint

-- 6. Privilegios explicitos para clinbase_app (menor privilegio; sem acesso a clinbase_auth)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.pharmacology_ingestion_runs,
  public.active_ingredients,
  public.anvisa_regulatory_products,
  public.disease_active_ingredient_links
TO clinbase_app;--> statement-breakpoint

-- 7. ENABLE + FORCE ROW LEVEL SECURITY obrigatorios nas 4 novas tabelas
ALTER TABLE public.pharmacology_ingestion_runs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.pharmacology_ingestion_runs FORCE ROW LEVEL SECURITY;--> statement-breakpoint

ALTER TABLE public.active_ingredients ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.active_ingredients FORCE ROW LEVEL SECURITY;--> statement-breakpoint

ALTER TABLE public.anvisa_regulatory_products ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.anvisa_regulatory_products FORCE ROW LEVEL SECURITY;--> statement-breakpoint

ALTER TABLE public.disease_active_ingredient_links ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.disease_active_ingredient_links FORCE ROW LEVEL SECURITY;--> statement-breakpoint

-- 8. Politicas RLS explicitas (TO clinbase_app — default-deny)
DO $$
BEGIN
  -- pharmacology_ingestion_runs
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pharmacology_ingestion_runs' AND policyname = 'pharma_ingestion_runs_select_editorial'
  ) THEN
    CREATE POLICY pharma_ingestion_runs_select_editorial
      ON public.pharmacology_ingestion_runs FOR SELECT TO clinbase_app
      USING (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin', 'system_monitor'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'pharmacology_ingestion_runs' AND policyname = 'pharma_ingestion_runs_write_publishers'
  ) THEN
    CREATE POLICY pharma_ingestion_runs_write_publishers
      ON public.pharmacology_ingestion_runs FOR ALL TO clinbase_app
      USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
      WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
  END IF;

  -- active_ingredients (leitura publica SOMENTE de registros oficiais ativos e confirmados/fortes)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'active_ingredients' AND policyname = 'active_ingredients_select_policy'
  ) THEN
    CREATE POLICY active_ingredients_select_policy
      ON public.active_ingredients FOR SELECT TO clinbase_app
      USING (
        public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin', 'system_monitor')
        OR (
          public.current_actor_role() IN ('anon', 'reader')
          AND is_active = true
          AND match_confidence IN ('official_id_confirmed', 'strong_documentary_match')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'active_ingredients' AND policyname = 'active_ingredients_write_publishers'
  ) THEN
    CREATE POLICY active_ingredients_write_publishers
      ON public.active_ingredients FOR ALL TO clinbase_app
      USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
      WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
  END IF;

  -- anvisa_regulatory_products (leitura publica SOMENTE de apresentacoes oficiais ativas com vinculo confirmado/forte)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'anvisa_regulatory_products' AND policyname = 'anvisa_reg_products_select_policy'
  ) THEN
    CREATE POLICY anvisa_reg_products_select_policy
      ON public.anvisa_regulatory_products FOR SELECT TO clinbase_app
      USING (
        public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin', 'system_monitor')
        OR (
          public.current_actor_role() IN ('anon', 'reader')
          AND is_active = true
          AND match_confidence IN ('official_id_confirmed', 'strong_documentary_match')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'anvisa_regulatory_products' AND policyname = 'anvisa_reg_products_write_publishers'
  ) THEN
    CREATE POLICY anvisa_reg_products_write_publishers
      ON public.anvisa_regulatory_products FOR ALL TO clinbase_app
      USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
      WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
  END IF;

  -- disease_active_ingredient_links (JAMAIS vaza capitulos em draft para anon/reader!)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'disease_active_ingredient_links' AND policyname = 'disease_active_ing_select_policy'
  ) THEN
    CREATE POLICY disease_active_ing_select_policy
      ON public.disease_active_ingredient_links FOR SELECT TO clinbase_app
      USING (
        public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin', 'system_monitor')
        OR EXISTS (
          SELECT 1 FROM public.diseases d
          WHERE d.id = disease_active_ingredient_links.disease_id
            AND d.published_version_id IS NOT NULL
            AND d.is_demo_placeholder = false
            AND (
              public.current_actor_role() = 'reader'
              OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'disease_active_ingredient_links' AND policyname = 'disease_active_ing_write_editor_drafts'
  ) THEN
    CREATE POLICY disease_active_ing_write_editor_drafts
      ON public.disease_active_ingredient_links FOR ALL TO clinbase_app
      USING (
        public.current_actor_role() = 'editor'
        AND EXISTS (
          SELECT 1 FROM public.diseases d
          WHERE d.id = disease_active_ingredient_links.disease_id
            AND d.published_version_id IS NULL
            AND d.editorial_status IN ('draft', 'in_review')
        )
      )
      WITH CHECK (
        public.current_actor_role() = 'editor'
        AND EXISTS (
          SELECT 1 FROM public.diseases d
          WHERE d.id = disease_active_ingredient_links.disease_id
            AND d.published_version_id IS NULL
            AND d.editorial_status IN ('draft', 'in_review')
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'disease_active_ingredient_links' AND policyname = 'disease_active_ing_write_publishers'
  ) THEN
    CREATE POLICY disease_active_ing_write_publishers
      ON public.disease_active_ingredient_links FOR ALL TO clinbase_app
      USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
      WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
  END IF;
END
$$;--> statement-breakpoint
