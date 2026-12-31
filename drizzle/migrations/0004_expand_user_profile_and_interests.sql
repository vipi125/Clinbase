-- ============================================================================
-- CLINBASE v1.3.1 — Migracao 0004 (Expand/Contract):
-- Expansao do perfil do usuario (pessoais, localizacao, formacao/atuacao,
-- interesses em modulos e especialidades) mantendo 100% de retrocompatibilidade,
-- integridade referencial, menor privilegio e FORCE ROW LEVEL SECURITY.
-- ============================================================================

ALTER TYPE public.professional_category ADD VALUE IF NOT EXISTS 'specialist_physician';--> statement-breakpoint
ALTER TYPE public.professional_category ADD VALUE IF NOT EXISTS 'other_health_professional';--> statement-breakpoint
ALTER TYPE public.professional_category ADD VALUE IF NOT EXISTS 'other';--> statement-breakpoint

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS display_name text,
  ADD COLUMN IF NOT EXISTS country_code char(2) NOT NULL DEFAULT 'BR',
  ADD COLUMN IF NOT EXISTS preferred_language varchar(16) NOT NULL DEFAULT 'pt-BR',
  ADD COLUMN IF NOT EXISTS postal_code varchar(8),
  ADD COLUMN IF NOT EXISTS neighborhood text,
  ADD COLUMN IF NOT EXISTS education_institution text,
  ADD COLUMN IF NOT EXISTS course_name text,
  ADD COLUMN IF NOT EXISTS education_stage text,
  ADD COLUMN IF NOT EXISTS residency_institution text,
  ADD COLUMN IF NOT EXISTS primary_specialty_id uuid REFERENCES public.specialties(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS crm_uf char(2),
  ADD COLUMN IF NOT EXISTS crm_number varchar(20),
  ADD COLUMN IF NOT EXISTS interested_modules text[] NOT NULL DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamp with time zone;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_country_code_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_country_code_chk
      CHECK (country_code ~ '^[A-Z]{2}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_postal_code_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_postal_code_chk
      CHECK (postal_code IS NULL OR postal_code ~ '^[0-9]{8}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_state_uf_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_state_uf_chk
      CHECK (state_uf IS NULL OR state_uf ~ '^[A-Z]{2}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_crm_uf_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_crm_uf_chk
      CHECK (crm_uf IS NULL OR crm_uf ~ '^[A-Z]{2}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'profiles_interested_modules_chk'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_interested_modules_chk
      CHECK (
        interested_modules <@ ARRAY[
          'clinical_library',
          'pharmacology',
          'medical_prescription',
          'protocols_guidelines',
          'sus_access',
          'regional_pricing',
          'medical_documents'
        ]::text[]
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS profiles_primary_specialty_id_idx
  ON public.profiles (primary_specialty_id);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS public.profile_specialty_interests (
  profile_id text NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  specialty_id uuid NOT NULL REFERENCES public.specialties(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT profile_specialty_interests_pk PRIMARY KEY (profile_id, specialty_id)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS profile_specialty_interests_specialty_idx
  ON public.profile_specialty_interests (specialty_id);--> statement-breakpoint

REVOKE ALL ON TABLE public.profile_specialty_interests FROM PUBLIC, clinbase_auth;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON TABLE public.profile_specialty_interests TO clinbase_app;--> statement-breakpoint

ALTER TABLE public.profile_specialty_interests ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.profile_specialty_interests FORCE ROW LEVEL SECURITY;--> statement-breakpoint

CREATE POLICY profile_specialty_interests_select_self_or_admin
  ON public.profile_specialty_interests
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
      AND profile_id = public.current_actor_id())
    OR public.current_actor_role() = 'admin'
  );--> statement-breakpoint

CREATE POLICY profile_specialty_interests_insert_self_or_admin
  ON public.profile_specialty_interests
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    (public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
      AND profile_id = public.current_actor_id())
    OR public.current_actor_role() = 'admin'
  );--> statement-breakpoint

CREATE POLICY profile_specialty_interests_delete_self_or_admin
  ON public.profile_specialty_interests
  FOR DELETE
  TO clinbase_app
  USING (
    (public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
      AND profile_id = public.current_actor_id())
    OR public.current_actor_role() = 'admin'
  );
