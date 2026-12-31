-- ============================================================================
-- CLINBASE v1.3 — Migracao 0003: Criacao Atomica de Perfil no Cadastro
-- Garante que todo INSERT em auth.auth_users crie o registro correspondente em
-- public.profiles na MESMA transacao PostgreSQL, com role = 'reader' fixo,
-- respeitando FORCE ROW LEVEL SECURITY e sem utilizar SECURITY DEFINER.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_initial_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  previous_subject_id text;
  resolved_full_name text;
BEGIN
  -- Preserva eventual app.auth_subject_id anterior na transacao e escopa
  -- o contexto local (SET LOCAL) exclusivamente ao INSERT de public.profiles.
  previous_subject_id := pg_catalog.current_setting('app.auth_subject_id', true);
  resolved_full_name := COALESCE(NULLIF(pg_catalog.btrim(NEW.name), ''), NEW.email);

  PERFORM pg_catalog.set_config('app.auth_subject_id', NEW.id, true);

  INSERT INTO public.profiles (id, full_name, role)
  VALUES (NEW.id, resolved_full_name, 'reader');

  PERFORM pg_catalog.set_config(
    'app.auth_subject_id',
    COALESCE(previous_subject_id, ''),
    true
  );

  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_auth_users_create_initial_profile
AFTER INSERT ON auth.auth_users
FOR EACH ROW
EXECUTE FUNCTION public.create_initial_profile_for_auth_user();
--> statement-breakpoint

-- Principio de menor privilegio: funcoes de trigger nao precisam de EXECUTE direto
-- por PUBLIC, clinbase_auth ou clinbase_app; o motor de trigger do PostgreSQL as invoca.
REVOKE ALL ON FUNCTION public.create_initial_profile_for_auth_user()
FROM PUBLIC, clinbase_auth, clinbase_app;
--> statement-breakpoint

-- Reafirma privilegios completos da role clinbase_auth sobre auth.auth_accounts
-- apos adicao das colunas Better Auth na migracao 0002 (idempotente).
GRANT SELECT, INSERT, UPDATE, DELETE ON auth.auth_accounts TO clinbase_auth;
