-- ============================================================================
-- CLINBASE v1.3.2 — Migracao 0005 (Expand/Contract):
-- Suporte ao Nucleo Editorial (Bloco C):
-- 1. Adiciona `authors` e `doi` em `public.sources` (SOURCE_POLICY.md).
-- 2. Adiciona metadados de revisao independente, justificativas e restauracao
--    pendente em `public.diseases`, preservando 100% de retrocompatibilidade
--    com `editorial_status` e politicas RLS de 0001.
-- 3. Trigger `trg_diseases_protect_review_fields` impede no PostgreSQL que
--    `editor` falsifique aprovacao (`review_decision = 'approved'`,
--    `approved_by`, `approved_at`) ou `pending_restored_from_version_id`.
-- ============================================================================

ALTER TABLE public.sources
  ADD COLUMN IF NOT EXISTS authors text,
  ADD COLUMN IF NOT EXISTS doi text;--> statement-breakpoint

ALTER TABLE public.diseases
  ADD COLUMN IF NOT EXISTS last_edited_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS submitted_for_review_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS submitted_for_review_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS review_decision text,
  ADD COLUMN IF NOT EXISTS review_notes text,
  ADD COLUMN IF NOT EXISTS approved_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS approved_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS pending_restored_from_version_id uuid REFERENCES public.content_versions(id) ON DELETE RESTRICT;--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'diseases_review_decision_chk'
  ) THEN
    ALTER TABLE public.diseases
      ADD CONSTRAINT diseases_review_decision_chk
      CHECK (
        review_decision IS NULL
        OR review_decision IN ('changes_requested', 'approved')
      );
  END IF;
END
$$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS diseases_editorial_status_idx
  ON public.diseases (editorial_status, updated_at DESC);--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.protect_disease_review_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor_role text := public.current_actor_role();
  is_reviewer boolean := actor_role IN ('clinical_reviewer', 'admin');
BEGIN
  IF NOT is_reviewer THEN
    IF NEW.review_decision = 'approved'
       OR NEW.approved_by IS NOT NULL
       OR NEW.approved_at IS NOT NULL
       OR NEW.pending_restored_from_version_id IS NOT NULL THEN
      RAISE EXCEPTION 'Forbidden: only clinical_reviewer or admin may approve or stage formal version restoration.'
        USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'UPDATE' THEN
      IF NEW.review_decision IS DISTINCT FROM OLD.review_decision
         AND NEW.review_decision IS NOT NULL THEN
        RAISE EXCEPTION 'Forbidden: editors cannot set review_decision.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.review_notes IS DISTINCT FROM OLD.review_notes
         AND NEW.review_notes IS NOT NULL THEN
        RAISE EXCEPTION 'Forbidden: editors cannot forge review_notes.'
          USING ERRCODE = '42501';
      END IF;
    ELSIF TG_OP = 'INSERT' THEN
      IF NEW.review_decision IS NOT NULL OR NEW.review_notes IS NOT NULL THEN
        RAISE EXCEPTION 'Forbidden: editors cannot set review fields on insert.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;--> statement-breakpoint

DROP TRIGGER IF EXISTS trg_diseases_protect_review_fields ON public.diseases;--> statement-breakpoint

CREATE TRIGGER trg_diseases_protect_review_fields
BEFORE INSERT OR UPDATE ON public.diseases
FOR EACH ROW
EXECUTE FUNCTION public.protect_disease_review_fields();--> statement-breakpoint

REVOKE ALL ON FUNCTION public.protect_disease_review_fields()
FROM PUBLIC, clinbase_auth, clinbase_app;
