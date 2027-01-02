-- CLINBASE — Etapa 12A: Hardening de Seguranca Editorial (F-01 e F-03)
-- Impede exposicao publica (anon/reader) de esquemas posologicos nao revisados,
-- interacoes medicamentosas em rascunho/revisao e registros SUS nao verificados,
-- mesmo quando a monografia pai em public.medications ja estiver publicada.
-- Sem SECURITY DEFINER. Preserva ENABLE + FORCE ROW LEVEL SECURITY e fluxos editoriais.

-- ============================================================================
-- 1. F-01 — public.medication_dosages
--    Publico (anon/reader) exige: clinical_review_status = 'clinically_reviewed'
--    E monografia pai publicada (editorial_status = 'published' AND published_version_id IS NOT NULL).
-- ============================================================================

ALTER TABLE public.medication_dosages ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_dosages FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS medication_dosages_select_policy ON public.medication_dosages;
--> statement-breakpoint
CREATE POLICY medication_dosages_select_policy ON public.medication_dosages
  AS PERMISSIVE FOR SELECT TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      clinical_review_status = 'clinically_reviewed'
      AND EXISTS (
        SELECT 1
        FROM public.medications m
        WHERE m.id = medication_dosages.medication_id
          AND m.published_version_id IS NOT NULL
          AND m.editorial_status = 'published'
          AND m.is_demo_placeholder = false
          AND (
            public.current_actor_role() = 'reader'
            OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
          )
      )
    )
  );
--> statement-breakpoint
DROP POLICY IF EXISTS medication_dosages_restrict_public_reviewed ON public.medication_dosages;
--> statement-breakpoint
CREATE POLICY medication_dosages_restrict_public_reviewed ON public.medication_dosages
  AS RESTRICTIVE FOR SELECT TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      clinical_review_status = 'clinically_reviewed'
      AND EXISTS (
        SELECT 1
        FROM public.medications m
        WHERE m.id = medication_dosages.medication_id
          AND m.published_version_id IS NOT NULL
          AND m.editorial_status = 'published'
          AND m.is_demo_placeholder = false
          AND (
            public.current_actor_role() = 'reader'
            OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
          )
      )
    )
  );
--> statement-breakpoint

-- ============================================================================
-- 2. F-01 — public.medication_interactions
--    Publico (anon/reader) exige: editorial_status = 'published'
--    E monografia pai (medication_a_id) publicada.
-- ============================================================================

ALTER TABLE public.medication_interactions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_interactions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS medication_interactions_select_policy ON public.medication_interactions;
--> statement-breakpoint
CREATE POLICY medication_interactions_select_policy ON public.medication_interactions
  AS PERMISSIVE FOR SELECT TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      editorial_status = 'published'
      AND EXISTS (
        SELECT 1
        FROM public.medications m
        WHERE m.id = medication_interactions.medication_a_id
          AND m.published_version_id IS NOT NULL
          AND m.editorial_status = 'published'
          AND m.is_demo_placeholder = false
          AND (
            public.current_actor_role() = 'reader'
            OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
          )
      )
    )
  );
--> statement-breakpoint
DROP POLICY IF EXISTS medication_interactions_restrict_public_published ON public.medication_interactions;
--> statement-breakpoint
CREATE POLICY medication_interactions_restrict_public_published ON public.medication_interactions
  AS RESTRICTIVE FOR SELECT TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      editorial_status = 'published'
      AND EXISTS (
        SELECT 1
        FROM public.medications m
        WHERE m.id = medication_interactions.medication_a_id
          AND m.published_version_id IS NOT NULL
          AND m.editorial_status = 'published'
          AND m.is_demo_placeholder = false
          AND (
            public.current_actor_role() = 'reader'
            OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
          )
      )
    )
  );
--> statement-breakpoint

-- ============================================================================
-- 3. F-03 — public.medication_sus_status
--    Publico (anon/reader) exige obrigatoriamente: verification_status = 'verified'
--    Elimina contorno via OR da policy permissiva legada (0001) e adiciona
--    barreira RESTRICTIVE (AND) impedindo exposicao de pending_verification/superseded.
-- ============================================================================

ALTER TABLE public.medication_sus_status ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_sus_status FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS medication_sus_status_select_policy ON public.medication_sus_status;
--> statement-breakpoint
CREATE POLICY medication_sus_status_select_policy ON public.medication_sus_status
  AS PERMISSIVE FOR SELECT TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      verification_status = 'verified'
      AND EXISTS (
        SELECT 1
        FROM public.medications m
        WHERE m.id = medication_sus_status.medication_id
          AND m.published_version_id IS NOT NULL
          AND m.editorial_status = 'published'
          AND m.is_demo_placeholder = false
          AND (
            public.current_actor_role() = 'reader'
            OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
          )
      )
    )
  );
--> statement-breakpoint
DROP POLICY IF EXISTS medication_sus_status_restrict_public_verified ON public.medication_sus_status;
--> statement-breakpoint
CREATE POLICY medication_sus_status_restrict_public_verified ON public.medication_sus_status
  AS RESTRICTIVE FOR SELECT TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR verification_status = 'verified'
  );
