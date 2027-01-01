-- ============================================================================
-- CLINBASE — Migracao 0008 (Etapa 6):
-- Inteligencia Cientifica e Monitoramento Continuo.
--
-- Garantias obrigatorias:
-- - 100% retrocompativel com 0000–0007 (evolui public.scientific_monitoring_events
--   e adiciona apenas public.scientific_monitoring_runs).
-- - Zero SECURITY DEFINER.
-- - ENABLE + FORCE ROW LEVEL SECURITY na nova tabela.
-- - Principio default-deny e menor privilegio (clinbase_app / clinbase_auth).
-- - Historico de decisoes e execucoes preservado (sem DELETE em runs;
--   descartar alerta preserva registro e trilha de auditoria).
-- ============================================================================

ALTER TYPE public.monitoring_event_status ADD VALUE IF NOT EXISTS 'under_review';--> statement-breakpoint
ALTER TYPE public.monitoring_event_status ADD VALUE IF NOT EXISTS 'action_required';--> statement-breakpoint
ALTER TYPE public.monitoring_event_status ADD VALUE IF NOT EXISTS 'no_content_change';--> statement-breakpoint

-- 1. Registro auditavel de execucoes do motor de monitoramento cientifico
CREATE TABLE IF NOT EXISTS public.scientific_monitoring_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger_mode text NOT NULL,
  triggered_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  providers text[] NOT NULL DEFAULT '{}'::text[],
  scope_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'running',
  discovered_count integer NOT NULL DEFAULT 0,
  deduplicated_count integer NOT NULL DEFAULT 0,
  alerts_created_count integer NOT NULL DEFAULT 0,
  alerts_updated_count integer NOT NULL DEFAULT 0,
  provider_diagnostics jsonb NOT NULL DEFAULT '[]'::jsonb,
  started_at timestamp with time zone NOT NULL DEFAULT now(),
  finished_at timestamp with time zone,
  CONSTRAINT scientific_monitoring_runs_trigger_chk
    CHECK (trigger_mode IN ('manual', 'scheduled', 'retraction_audit')),
  CONSTRAINT scientific_monitoring_runs_status_chk
    CHECK (status IN ('running', 'completed', 'partial_failure', 'failed'))
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_runs_started_idx
  ON public.scientific_monitoring_runs (started_at DESC);--> statement-breakpoint

REVOKE ALL ON TABLE public.scientific_monitoring_runs FROM PUBLIC, clinbase_auth;--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON TABLE public.scientific_monitoring_runs TO clinbase_app;--> statement-breakpoint

ALTER TABLE public.scientific_monitoring_runs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.scientific_monitoring_runs FORCE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY scientific_monitoring_runs_select_editorial
  ON public.scientific_monitoring_runs
  FOR SELECT
  TO clinbase_app
  USING (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY scientific_monitoring_runs_insert_editorial
  ON public.scientific_monitoring_runs
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    AND (triggered_by IS NULL OR triggered_by = public.current_actor_id())
  );--> statement-breakpoint

CREATE POLICY scientific_monitoring_runs_update_editorial
  ON public.scientific_monitoring_runs
  FOR UPDATE
  TO clinbase_app
  USING (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'));--> statement-breakpoint

-- 2. Evolucao retrocompativel de public.scientific_monitoring_events
ALTER TABLE public.scientific_monitoring_events
  ADD COLUMN IF NOT EXISTS run_id uuid REFERENCES public.scientific_monitoring_runs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS discovery_provider text,
  ADD COLUMN IF NOT EXISTS document_type text,
  ADD COLUMN IF NOT EXISTS discovered_title text,
  ADD COLUMN IF NOT EXISTS discovered_doi text,
  ADD COLUMN IF NOT EXISTS discovered_pmid text,
  ADD COLUMN IF NOT EXISTS discovered_version text,
  ADD COLUMN IF NOT EXISTS discovered_published_date date,
  ADD COLUMN IF NOT EXISTS discovered_updated_date date,
  ADD COLUMN IF NOT EXISTS previous_source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS impacted_claim_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  ADD COLUMN IF NOT EXISTS comparison_availability text NOT NULL DEFAULT 'metadata_only',
  ADD COLUMN IF NOT EXISTS assigned_to text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS match_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at timestamp with time zone NOT NULL DEFAULT now();--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'scientific_monitoring_comparison_availability_chk'
  ) THEN
    ALTER TABLE public.scientific_monitoring_events
      ADD CONSTRAINT scientific_monitoring_comparison_availability_chk
      CHECK (
        comparison_availability IN (
          'full_text_available',
          'partial_document',
          'metadata_only',
          'inaccessible'
        )
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_org_idx
  ON public.scientific_monitoring_events (organization_id, detected_at DESC);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_specialty_idx
  ON public.scientific_monitoring_events (specialty_id, detected_at DESC);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_doc_type_idx
  ON public.scientific_monitoring_events (document_type, impact_level);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_run_idx
  ON public.scientific_monitoring_events (run_id);--> statement-breakpoint

-- Politica adicional para triagem editorial por 'editor' (sem fechar/descartar definitivamente;
-- apenas clinical_reviewer e admin podem marcar como resolved ou dismissed).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'scientific_monitoring_events'
      AND policyname = 'scientific_monitoring_triage_editor'
  ) THEN
    CREATE POLICY scientific_monitoring_triage_editor
      ON public.scientific_monitoring_events
      FOR UPDATE
      TO clinbase_app
      USING (
        public.current_actor_role() = 'editor'
        AND status NOT IN ('resolved', 'dismissed')
      )
      WITH CHECK (
        public.current_actor_role() = 'editor'
        AND status NOT IN ('resolved', 'dismissed')
        AND resolved_by IS NULL
        AND resolved_at IS NULL
      );
  END IF;
END
$$;--> statement-breakpoint
