-- ============================================================================
-- CLINBASE — Migracao 0009 (Etapa 7):
-- Expansao da Inteligencia Cientifica, Precisao de Correspondencia,
-- Cobertura Nacional e Ator de Sistema Dedicado (Cloudflare Cron Triggers).
--
-- Garantias obrigatorias:
-- - 100% retrocompativel com 0000–0008.
-- - Zero funcoes privilegiadas (sem definidor elevado).
-- - ENABLE + FORCE ROW LEVEL SECURITY preservado em todas as tabelas.
-- - Ator de sistema 'system_monitor' com privilegio minimo estrito:
--   somente leitura do catalogo clinico/cientifico + escrita restrita em
--   scientific_monitoring_runs (trigger_mode = 'scheduled', triggered_by IS NULL),
--   scientific_monitoring_events (sem resolver/descartar alertas humanos) e
--   audit_logs (actor_id IS NULL, monitoramento apenas).
-- - ZERO escrita em diseases, clinical_claims, sources, content_versions ou profiles.
-- ============================================================================

-- 1. Colunas de precisao, hierarquia de evidencia, estagio brasileiro e impacto farmacologico
ALTER TABLE public.scientific_monitoring_events
  ADD COLUMN IF NOT EXISTS match_confidence text NOT NULL DEFAULT 'uncertain_match',
  ADD COLUMN IF NOT EXISTS evidence_tier text NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS national_stage text,
  ADD COLUMN IF NOT EXISTS pharmacology_impact boolean NOT NULL DEFAULT false;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'scientific_monitoring_match_confidence_chk'
  ) THEN
    ALTER TABLE public.scientific_monitoring_events
      ADD CONSTRAINT scientific_monitoring_match_confidence_chk
      CHECK (
        match_confidence IN (
          'direct_match',
          'strong_clinical_match',
          'probable_clinical_match',
          'weak_thematic_match',
          'uncertain_match'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'scientific_monitoring_evidence_tier_chk'
  ) THEN
    ALTER TABLE public.scientific_monitoring_events
      ADD CONSTRAINT scientific_monitoring_evidence_tier_chk
      CHECK (
        evidence_tier IN (
          'guideline_consensus',
          'official_protocol_regulatory',
          'systematic_review_meta',
          'randomized_trial',
          'observational_study',
          'preliminary_preprint',
          'other'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'scientific_monitoring_national_stage_chk'
  ) THEN
    ALTER TABLE public.scientific_monitoring_events
      ADD CONSTRAINT scientific_monitoring_national_stage_chk
      CHECK (
        national_stage IS NULL
        OR national_stage IN (
          'new_pcdt',
          'pcdt_update',
          'public_consultation',
          'preliminary_report',
          'final_report',
          'incorporation_recommendation',
          'incorporation_decision',
          'non_incorporation_decision',
          'access_criteria_change',
          'anvisa_registration',
          'anvisa_indication_label_change',
          'anvisa_restriction',
          'anvisa_pharmacovigilance',
          'brazilian_society_guideline',
          'ms_official_communication'
        )
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_confidence_tier_idx
  ON public.scientific_monitoring_events (match_confidence, evidence_tier, detected_at DESC);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_national_stage_idx
  ON public.scientific_monitoring_events (national_stage)
  WHERE national_stage IS NOT NULL;--> statement-breakpoint

-- 2. Politicas RLS de menor privilegio para o ator dedicado 'system_monitor'
-- (uso exclusivo do handler scheduled / Cloudflare Cron Triggers — nunca identidade humana)

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'specialties' AND policyname = 'specialties_select_system_monitor'
  ) THEN
    CREATE POLICY specialties_select_system_monitor
      ON public.specialties FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'source_organizations' AND policyname = 'source_organizations_select_system_monitor'
  ) THEN
    CREATE POLICY source_organizations_select_system_monitor
      ON public.source_organizations FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'source_organization_specialties' AND policyname = 'source_org_specialties_select_system_monitor'
  ) THEN
    CREATE POLICY source_org_specialties_select_system_monitor
      ON public.source_organization_specialties FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'sources' AND policyname = 'sources_select_system_monitor'
  ) THEN
    CREATE POLICY sources_select_system_monitor
      ON public.sources FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'content_sources' AND policyname = 'content_sources_select_system_monitor'
  ) THEN
    CREATE POLICY content_sources_select_system_monitor
      ON public.content_sources FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'diseases' AND policyname = 'diseases_select_system_monitor'
  ) THEN
    CREATE POLICY diseases_select_system_monitor
      ON public.diseases FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'clinical_claims' AND policyname = 'clinical_claims_select_system_monitor'
  ) THEN
    CREATE POLICY clinical_claims_select_system_monitor
      ON public.clinical_claims FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'claim_source_links' AND policyname = 'claim_source_links_select_system_monitor'
  ) THEN
    CREATE POLICY claim_source_links_select_system_monitor
      ON public.claim_source_links FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'brazilian_applicability_assessments' AND policyname = 'br_applicability_select_system_monitor'
  ) THEN
    CREATE POLICY br_applicability_select_system_monitor
      ON public.brazilian_applicability_assessments FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'content_versions' AND policyname = 'content_versions_select_system_monitor'
  ) THEN
    CREATE POLICY content_versions_select_system_monitor
      ON public.content_versions FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'medications' AND policyname = 'medications_select_system_monitor'
  ) THEN
    CREATE POLICY medications_select_system_monitor
      ON public.medications FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'scientific_monitoring_runs' AND policyname = 'scientific_monitoring_runs_system_monitor'
  ) THEN
    CREATE POLICY scientific_monitoring_runs_system_monitor
      ON public.scientific_monitoring_runs
      FOR ALL TO clinbase_app
      USING (
        public.current_actor_role() = 'system_monitor'
        AND trigger_mode = 'scheduled'
        AND triggered_by IS NULL
      )
      WITH CHECK (
        public.current_actor_role() = 'system_monitor'
        AND trigger_mode = 'scheduled'
        AND triggered_by IS NULL
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'scientific_monitoring_events' AND policyname = 'scientific_monitoring_events_select_system_monitor'
  ) THEN
    CREATE POLICY scientific_monitoring_events_select_system_monitor
      ON public.scientific_monitoring_events
      FOR SELECT TO clinbase_app
      USING (public.current_actor_role() = 'system_monitor');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'scientific_monitoring_events' AND policyname = 'scientific_monitoring_events_insert_system_monitor'
  ) THEN
    CREATE POLICY scientific_monitoring_events_insert_system_monitor
      ON public.scientific_monitoring_events
      FOR INSERT TO clinbase_app
      WITH CHECK (
        public.current_actor_role() = 'system_monitor'
        AND status IN ('detected', 'alert_opened')
        AND resolved_by IS NULL
        AND resolved_at IS NULL
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'scientific_monitoring_events' AND policyname = 'scientific_monitoring_events_update_system_monitor'
  ) THEN
    CREATE POLICY scientific_monitoring_events_update_system_monitor
      ON public.scientific_monitoring_events
      FOR UPDATE TO clinbase_app
      USING (
        public.current_actor_role() = 'system_monitor'
        AND status NOT IN ('resolved', 'dismissed')
      )
      WITH CHECK (
        public.current_actor_role() = 'system_monitor'
        AND status NOT IN ('resolved', 'dismissed')
        AND resolved_by IS NULL
        AND resolved_at IS NULL
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'audit_logs' AND policyname = 'audit_logs_insert_system_monitor'
  ) THEN
    CREATE POLICY audit_logs_insert_system_monitor
      ON public.audit_logs
      FOR INSERT TO clinbase_app
      WITH CHECK (
        public.current_actor_role() = 'system_monitor'
        AND actor_id IS NULL
        AND entity_type IN ('scientific_monitoring_run', 'scientific_monitoring_event')
      );
  END IF;
END
$$;--> statement-breakpoint
