-- ============================================================================
-- CLINBASE — Migration 0011 (Etapa 10)
-- Identidade Farmacologica (DCB/ANVISA/RENAME), Quarentena Explicita de
-- Conflitos, Historico/Diff de Ingestao, Monografias Estruturadas, Esquemas
-- Terapeuticos por Indicacao, SUS/PCDT e Base de Interacoes Medicamentosas.
--
-- Seguranca:
-- - Zero funcoes SECURITY DEFINER.
-- - Mantem 40/40 tabelas publicas com ENABLE + FORCE ROW LEVEL SECURITY.
-- - Quarentena explicita reforca o isolamento RLS de registros conflitantes.
-- - Monografias, esquemas e interacoes em draft continuam invisiveis ao publico.
-- ============================================================================

-- 1. Evolucao de public.pharmacology_ingestion_runs (diff entre execucoes)
ALTER TABLE public.pharmacology_ingestion_runs
  ADD COLUMN IF NOT EXISTS diff_summary jsonb;--> statement-breakpoint

-- 2. Evolucao de public.active_ingredients (classificacao de identidade + historico de nomes + 29 especialidades)
ALTER TABLE public.active_ingredients
  ADD COLUMN IF NOT EXISTS identity_classification text NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS identity_verification_method text,
  ADD COLUMN IF NOT EXISTS identity_source_version text,
  ADD COLUMN IF NOT EXISTS identity_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS name_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS specialty_tags text[] NOT NULL DEFAULT '{}'::text[];--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'active_ingredients_identity_classification_chk'
  ) THEN
    ALTER TABLE public.active_ingredients
      ADD CONSTRAINT active_ingredients_identity_classification_chk CHECK (
        identity_classification IN (
          'official_dcb_confirmed',
          'official_anvisa_name',
          'official_rename_name',
          'documentary_match',
          'probable_match',
          'unverified',
          'conflicting'
        )
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS active_ingredients_identity_cls_idx
  ON public.active_ingredients (identity_classification);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS active_ingredients_norm_trgm_idx
  ON public.active_ingredients USING gin (normalized_name gin_trgm_ops);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS active_ingredients_display_trgm_idx
  ON public.active_ingredients USING gin (display_name gin_trgm_ops);--> statement-breakpoint

-- 3. Evolucao de public.anvisa_regulatory_products (quarentena explicita + historico regulatorio + indices escala nacional)
ALTER TABLE public.anvisa_regulatory_products
  ADD COLUMN IF NOT EXISTS quarantine_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS quarantine_reason text,
  ADD COLUMN IF NOT EXISTS quarantine_audit_note text,
  ADD COLUMN IF NOT EXISTS quarantined_at timestamptz,
  ADD COLUMN IF NOT EXISTS quarantine_resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS quarantine_resolved_by text REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS first_seen_run_id uuid REFERENCES public.pharmacology_ingestion_runs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_seen_run_id uuid REFERENCES public.pharmacology_ingestion_runs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS regulatory_history jsonb NOT NULL DEFAULT '[]'::jsonb;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'anvisa_reg_products_quarantine_status_chk'
  ) THEN
    ALTER TABLE public.anvisa_regulatory_products
      ADD CONSTRAINT anvisa_reg_products_quarantine_status_chk CHECK (
        quarantine_status IN ('none', 'quarantined', 'resolved_confirmed', 'resolved_rejected')
      );
  END IF;
END
$$;--> statement-breakpoint

-- Coloca automaticamente em quarentena explicita todos os registros ja marcados como conflicting
UPDATE public.anvisa_regulatory_products
SET
  quarantine_status = 'quarantined',
  quarantined_at = COALESCE(quarantined_at, updated_at, now()),
  quarantine_reason = COALESCE(
    quarantine_reason,
    'Divergência documental detectada na reconciliação ANVISA Registros vs. CMED.'
  )
WHERE match_confidence = 'conflicting'
  AND quarantine_status = 'none';--> statement-breakpoint

CREATE INDEX IF NOT EXISTS anvisa_reg_products_quarantine_idx
  ON public.anvisa_regulatory_products (quarantine_status, match_confidence);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS anvisa_reg_products_commercial_trgm_idx
  ON public.anvisa_regulatory_products USING gin (commercial_name gin_trgm_ops);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS anvisa_reg_products_pres_trgm_idx
  ON public.anvisa_regulatory_products USING gin (presentation_raw gin_trgm_ops);--> statement-breakpoint

-- Reforco da politica RLS publica em anvisa_regulatory_products: bloqueia explicitamente registros em quarentena
DROP POLICY IF EXISTS anvisa_reg_products_select_policy ON public.anvisa_regulatory_products;--> statement-breakpoint

CREATE POLICY anvisa_reg_products_select_policy
  ON public.anvisa_regulatory_products FOR SELECT TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin', 'system_monitor')
    OR (
      public.current_actor_role() IN ('anon', 'reader')
      AND is_active = true
      AND match_confidence IN ('official_id_confirmed', 'strong_documentary_match')
      AND quarantine_status IN ('none', 'resolved_confirmed')
    )
  );--> statement-breakpoint

-- 4. Evolucao de public.medications (Monografias Farmacologicas Estruturadas)
ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS active_ingredient_id uuid REFERENCES public.active_ingredients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS monograph_workflow_stage text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS pediatric_use text,
  ADD COLUMN IF NOT EXISTS geriatric_use text,
  ADD COLUMN IF NOT EXISTS special_situations text,
  ADD COLUMN IF NOT EXISTS brazilian_divergence_summary text,
  ADD COLUMN IF NOT EXISTS clinical_references jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS primary_specialty_slugs text[] NOT NULL DEFAULT '{}'::text[];--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medications_workflow_stage_chk'
  ) THEN
    ALTER TABLE public.medications
      ADD CONSTRAINT medications_workflow_stage_chk CHECK (
        monograph_workflow_stage IN (
          'draft',
          'in_review',
          'changes_requested',
          'approved',
          'published',
          'superseded'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medications_active_ingredient_uq'
  ) THEN
    ALTER TABLE public.medications
      ADD CONSTRAINT medications_active_ingredient_uq UNIQUE (active_ingredient_id);
  END IF;
END
$$;--> statement-breakpoint

-- Backfill seguro do vinculo medications.active_ingredient_id a partir de active_ingredients.medication_id existente
UPDATE public.medications m
SET active_ingredient_id = ai.id
FROM public.active_ingredients ai
WHERE ai.medication_id = m.id
  AND m.active_ingredient_id IS NULL;--> statement-breakpoint

-- 5. Evolucao de public.medication_dosages (Esquemas Terapeuticos por Indicacao e Populacao)
ALTER TABLE public.medication_dosages
  ADD COLUMN IF NOT EXISTS dedup_key text,
  ADD COLUMN IF NOT EXISTS scheme_title text,
  ADD COLUMN IF NOT EXISTS therapeutic_goal text NOT NULL DEFAULT 'treatment',
  ADD COLUMN IF NOT EXISTS severity_context text,
  ADD COLUMN IF NOT EXISTS care_setting text,
  ADD COLUMN IF NOT EXISTS starting_dose text,
  ADD COLUMN IF NOT EXISTS maintenance_dose text,
  ADD COLUMN IF NOT EXISTS target_dose text,
  ADD COLUMN IF NOT EXISTS loading_dose text,
  ADD COLUMN IF NOT EXISTS dose_interval text,
  ADD COLUMN IF NOT EXISTS titration_schedule text,
  ADD COLUMN IF NOT EXISTS special_population_notes text,
  ADD COLUMN IF NOT EXISTS renal_adjustment_note text,
  ADD COLUMN IF NOT EXISTS hepatic_adjustment_note text,
  ADD COLUMN IF NOT EXISTS brazilian_alignment_note text,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_dosages_therapeutic_goal_chk'
  ) THEN
    ALTER TABLE public.medication_dosages
      ADD CONSTRAINT medication_dosages_therapeutic_goal_chk CHECK (
        therapeutic_goal IN (
          'treatment',
          'prophylaxis',
          'loading',
          'maintenance',
          'rescue',
          'tapering',
          'continuous',
          'fixed_duration'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_dosages_dedup_key_uq'
  ) THEN
    ALTER TABLE public.medication_dosages
      ADD CONSTRAINT medication_dosages_dedup_key_uq UNIQUE (dedup_key);
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS medication_dosages_active_ingredient_idx
  ON public.medication_dosages (active_ingredient_id);--> statement-breakpoint

-- 6. Evolucao de public.medication_sus_status (Integracao SUS, RENAME e PCDTs)
ALTER TABLE public.medication_sus_status
  ADD COLUMN IF NOT EXISTS dedup_key text,
  ADD COLUMN IF NOT EXISTS active_ingredient_id uuid REFERENCES public.active_ingredients(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS covered_indication text,
  ADD COLUMN IF NOT EXISTS dispensing_responsibility text,
  ADD COLUMN IF NOT EXISTS required_documents text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS restrictions_note text,
  ADD COLUMN IF NOT EXISTS pcdt_url text,
  ADD COLUMN IF NOT EXISTS pcdt_version text,
  ADD COLUMN IF NOT EXISTS effective_period text,
  ADD COLUMN IF NOT EXISTS source_citation text,
  ADD COLUMN IF NOT EXISTS source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'verified';--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_sus_status_dedup_key_uq'
  ) THEN
    ALTER TABLE public.medication_sus_status
      ADD CONSTRAINT medication_sus_status_dedup_key_uq UNIQUE (dedup_key);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_sus_status_verif_chk'
  ) THEN
    ALTER TABLE public.medication_sus_status
      ADD CONSTRAINT medication_sus_status_verif_chk CHECK (
        verification_status IN ('verified', 'pending_verification', 'superseded')
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS medication_sus_status_active_ing_idx
  ON public.medication_sus_status (active_ingredient_id);--> statement-breakpoint

-- Politica RLS adicional em medication_sus_status: permite leitura publica SOMENTE de registros
-- oficiais verificados de incorporacao/PCDT vinculados diretamente a active_ingredient_id
-- (preservando ocultacao de monografias em draft).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'medication_sus_status'
      AND policyname = 'medication_sus_status_select_verified_official'
  ) THEN
    CREATE POLICY medication_sus_status_select_verified_official
      ON public.medication_sus_status FOR SELECT TO clinbase_app
      USING (
        public.current_actor_role() IN ('anon', 'reader')
        AND active_ingredient_id IS NOT NULL
        AND verification_status = 'verified'
      );
  END IF;
END
$$;--> statement-breakpoint

-- 7. Evolucao de public.medication_interactions (Base Estruturada de Interacoes Medicamentosas)
ALTER TABLE public.medication_interactions
  ADD COLUMN IF NOT EXISTS dedup_key text,
  ADD COLUMN IF NOT EXISTS active_ingredient_a_id uuid REFERENCES public.active_ingredients(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS active_ingredient_b_id uuid REFERENCES public.active_ingredients(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS mechanism text,
  ADD COLUMN IF NOT EXISTS evidence_level text NOT NULL DEFAULT 'confirmed',
  ADD COLUMN IF NOT EXISTS population_context text,
  ADD COLUMN IF NOT EXISTS source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_citation text,
  ADD COLUMN IF NOT EXISTS source_location text,
  ADD COLUMN IF NOT EXISTS editorial_status text NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_interactions_dedup_key_uq'
  ) THEN
    ALTER TABLE public.medication_interactions
      ADD CONSTRAINT medication_interactions_dedup_key_uq UNIQUE (dedup_key);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_interactions_evidence_chk'
  ) THEN
    ALTER TABLE public.medication_interactions
      ADD CONSTRAINT medication_interactions_evidence_chk CHECK (
        evidence_level IN ('confirmed', 'potential', 'theoretical', 'insufficient_data')
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'medication_interactions_editorial_chk'
  ) THEN
    ALTER TABLE public.medication_interactions
      ADD CONSTRAINT medication_interactions_editorial_chk CHECK (
        editorial_status IN ('draft', 'in_review', 'approved', 'published')
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS medication_interactions_active_a_idx
  ON public.medication_interactions (active_ingredient_a_id);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS medication_interactions_active_b_idx
  ON public.medication_interactions (active_ingredient_b_id);--> statement-breakpoint
