-- ============================================================================
-- CLINBASE v1.3 — Migracao SQL Explicita Hardened (PostgreSQL 16+ / Neon aws-sa-east-1)
-- Extensoes, funcoes SECURITY INVOKER com search_path controlado, indices GIN/pg_trgm,
-- validacao obrigatoria de roles (sem falha silenciosa), privilegios minimos,
-- triggers de imutabilidade/integridade editorial e FORCE ROW LEVEL SECURITY
-- com principio default-deny.
--
-- IMPORTANTE:
-- - Executar EXCLUSIVAMENTE via DIRECT_DATABASE_URL (role clinbase_migrator).
-- - Em Neon PostgreSQL, provisionar clinbase_auth e clinbase_app (NOSUPERUSER,
--   NOBYPASSRLS) antes de executar esta migracao. Nenhuma senha fica neste arquivo.
-- ============================================================================

-- 1. Extensoes PostgreSQL
CREATE EXTENSION IF NOT EXISTS pgcrypto;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS unaccent;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint

-- 2. Funcoes auxiliares (SECURITY INVOKER, search_path fixo e sem EXECUTE para PUBLIC)
CREATE OR REPLACE FUNCTION public.immutable_unaccent(input_text text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
STRICT
SET search_path = pg_catalog, public
AS $$
  SELECT public.unaccent('public.unaccent', input_text);
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.current_actor_role()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.actor_role', true), '');
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.current_actor_id()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.actor_id', true), '');
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.current_auth_subject_id()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = pg_catalog, public
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.auth_subject_id', true), '');
$$;
--> statement-breakpoint

-- 3. Indices e trigger de vetorizacao da Busca Medica Hibrida (search_documents)
CREATE OR REPLACE FUNCTION public.sync_search_document_vectors()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  combined_text text;
BEGIN
  combined_text := pg_catalog.concat_ws(
    ' ',
    NEW.title,
    COALESCE(NEW.subtitle, ''),
    COALESCE(NEW.active_ingredient_name, ''),
    pg_catalog.array_to_string(COALESCE(NEW.brand_names, '{}'::text[]), ' '),
    pg_catalog.array_to_string(COALESCE(NEW.exact_aliases, '{}'::text[]), ' '),
    pg_catalog.array_to_string(COALESCE(NEW.popular_terms, '{}'::text[]), ' '),
    NEW.body_text
  );

  NEW.search_vector_pt := pg_catalog.to_tsvector('pg_catalog.portuguese', public.immutable_unaccent(combined_text));
  NEW.search_vector_simple := pg_catalog.to_tsvector('pg_catalog.simple', public.immutable_unaccent(combined_text));
  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_search_documents_vectors
BEFORE INSERT OR UPDATE ON public.search_documents
FOR EACH ROW
EXECUTE FUNCTION public.sync_search_document_vectors();
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS search_documents_vector_pt_gin_idx
  ON public.search_documents USING gin (search_vector_pt);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_documents_vector_simple_gin_idx
  ON public.search_documents USING gin (search_vector_simple);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_documents_exact_aliases_gin_idx
  ON public.search_documents USING gin (exact_aliases);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_documents_popular_terms_gin_idx
  ON public.search_documents USING gin (popular_terms);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_documents_brand_names_gin_idx
  ON public.search_documents USING gin (brand_names);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_documents_title_trgm_idx
  ON public.search_documents USING gin (title gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS search_documents_active_ingredient_trgm_idx
  ON public.search_documents USING gin (active_ingredient_name gin_trgm_ops);
--> statement-breakpoint

-- 4. Triggers de integridade, imutabilidade, governanca editorial e protecao do ultimo admin
CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'Immutability violation: % on %.% is forbidden by database policy.',
    TG_OP, TG_TABLE_SCHEMA, TG_TABLE_NAME
    USING ERRCODE = '42501';
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_content_versions_immutable
BEFORE UPDATE OR DELETE ON public.content_versions
FOR EACH ROW
EXECUTE FUNCTION public.prevent_immutable_mutation();
--> statement-breakpoint

CREATE TRIGGER trg_audit_logs_immutable
BEFORE UPDATE OR DELETE ON public.audit_logs
FOR EACH ROW
EXECUTE FUNCTION public.prevent_immutable_mutation();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.lock_profiles_admin_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Adquire advisory lock transacional em BEFORE ... FOR EACH STATEMENT (ANTES de qualquer
  -- row lock da instrucao externa), eliminando deadlocks entre admins concorrentes sem
  -- gerar contencao para leitores/editores atualizando preferencias proprias.
  IF TG_OP = 'DELETE'
     OR public.current_actor_role() IS NULL
     OR public.current_actor_role() = 'admin' THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('clinbase:public.profiles:last_admin_guard', 0)
    );
  END IF;

  RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_profiles_lock_admin_guard
BEFORE UPDATE OR DELETE ON public.profiles
FOR EACH STATEMENT
EXECUTE FUNCTION public.lock_profiles_admin_guard();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.protect_profile_role_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF public.current_actor_role() IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'Forbidden: only admin actor may change profiles.role.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF OLD.role = 'admin'
     AND OLD.anonymized_at IS NULL
     AND NEW.anonymized_at IS NOT NULL
     AND public.current_actor_role() IS NOT NULL
     AND public.current_actor_role() IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Forbidden: only admin actor may anonymize an active admin profile.'
      USING ERRCODE = '42501';
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_profiles_protect_role
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.protect_profile_role_change();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.verify_active_admin_remains()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Executa em AFTER ... FOR EACH STATEMENT com transition table (old_rows), cobrindo
  -- instrucoes single-row, multi-row, rebaixamento, anonimizacao e ON DELETE CASCADE.
  IF NOT EXISTS (
    SELECT 1
    FROM old_rows
    WHERE role = 'admin'
      AND anonymized_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE role = 'admin'
      AND anonymized_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Forbidden: cannot remove, demote, or anonymize the last active admin.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NULL;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_profiles_verify_last_admin_after_update
AFTER UPDATE ON public.profiles
REFERENCING OLD TABLE AS old_rows
FOR EACH STATEMENT
EXECUTE FUNCTION public.verify_active_admin_remains();
--> statement-breakpoint

CREATE TRIGGER trg_profiles_verify_last_admin_after_delete
AFTER DELETE ON public.profiles
REFERENCING OLD TABLE AS old_rows
FOR EACH STATEMENT
EXECUTE FUNCTION public.verify_active_admin_remains();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.protect_published_version_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  actor_role text := public.current_actor_role();
  is_publisher boolean := actor_role IN ('clinical_reviewer', 'admin');
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT is_publisher THEN
      IF NEW.published_version_id IS NOT NULL
         OR NEW.editorial_status IN ('published', 'archived')
         OR NEW.visibility = 'public_selected'
         OR NEW.is_demo_placeholder = true
         OR NEW.current_version <> 0
         OR NEW.last_reviewed_at IS NOT NULL
         OR NEW.last_reviewed_by IS NOT NULL THEN
        RAISE EXCEPTION 'Forbidden: only clinical_reviewer or admin may set publication or review attributes on insert.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NOT is_publisher THEN
      IF OLD.published_version_id IS NOT NULL
         OR OLD.editorial_status IN ('published', 'archived') THEN
        RAISE EXCEPTION 'Forbidden: editors cannot directly modify published or archived clinical entities.'
          USING ERRCODE = '42501';
      END IF;

      IF NEW.published_version_id IS DISTINCT FROM OLD.published_version_id
         OR NEW.visibility IS DISTINCT FROM OLD.visibility
         OR NEW.is_demo_placeholder IS DISTINCT FROM OLD.is_demo_placeholder
         OR NEW.current_version IS DISTINCT FROM OLD.current_version
         OR NEW.last_reviewed_at IS DISTINCT FROM OLD.last_reviewed_at
         OR NEW.last_reviewed_by IS DISTINCT FROM OLD.last_reviewed_by
         OR NEW.editorial_status IN ('published', 'archived') THEN
        RAISE EXCEPTION 'Forbidden: only clinical_reviewer or admin may publish, archive, or change publication metadata.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := pg_catalog.now();
  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_diseases_protect_publish
BEFORE INSERT OR UPDATE ON public.diseases
FOR EACH ROW
EXECUTE FUNCTION public.protect_published_version_mutation();
--> statement-breakpoint

CREATE TRIGGER trg_medications_protect_publish
BEFORE INSERT OR UPDATE ON public.medications
FOR EACH ROW
EXECUTE FUNCTION public.protect_published_version_mutation();
--> statement-breakpoint

CREATE TRIGGER trg_prescription_templates_protect_publish
BEFORE INSERT OR UPDATE ON public.prescription_templates
FOR EACH ROW
EXECUTE FUNCTION public.protect_published_version_mutation();
--> statement-breakpoint

CREATE TRIGGER trg_medical_document_guides_protect_publish
BEFORE INSERT OR UPDATE ON public.medical_document_guides
FOR EACH ROW
EXECUTE FUNCTION public.protect_published_version_mutation();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION public.prevent_disease_hierarchy_cycle()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  ancestor_id uuid;
  ancestor_depth integer := 1;
  descendant_depth integer := 0;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.parent_id = NEW.id THEN
    RAISE EXCEPTION 'Hierarchy violation: disease cannot reference itself as parent.'
      USING ERRCODE = '23514';
  END IF;

  ancestor_id := NEW.parent_id;
  WHILE ancestor_id IS NOT NULL LOOP
    ancestor_depth := ancestor_depth + 1;
    IF ancestor_depth > 4 THEN
      RAISE EXCEPTION 'Hierarchy violation: disease tree exceeds maximum depth of 4 levels.'
        USING ERRCODE = '23514';
    END IF;

    IF ancestor_id = NEW.id THEN
      RAISE EXCEPTION 'Hierarchy violation: cycle detected in diseases.parent_id.'
        USING ERRCODE = '23514';
    END IF;

    SELECT d.parent_id INTO ancestor_id
    FROM public.diseases d
    WHERE d.id = ancestor_id;
  END LOOP;

  -- Em UPDATE, tambem verifica a profundidade da subarvore descendente abaixo de NEW.id
  IF TG_OP = 'UPDATE' THEN
    WITH RECURSIVE descendants AS (
      SELECT d.id, 1 AS rel_depth
      FROM public.diseases d
      WHERE d.parent_id = NEW.id
      UNION ALL
      SELECT child.id, desc_tree.rel_depth + 1
      FROM public.diseases child
      JOIN descendants desc_tree ON child.parent_id = desc_tree.id
      WHERE desc_tree.rel_depth < 5
    )
    SELECT COALESCE(pg_catalog.max(rel_depth), 0) INTO descendant_depth
    FROM descendants;

    IF (ancestor_depth + descendant_depth) > 4 THEN
      RAISE EXCEPTION 'Hierarchy violation: moving disease subtree exceeds maximum depth of 4 levels.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint

CREATE TRIGGER trg_diseases_prevent_cycle
BEFORE INSERT OR UPDATE OF parent_id ON public.diseases
FOR EACH ROW
EXECUTE FUNCTION public.prevent_disease_hierarchy_cycle();
--> statement-breakpoint

-- 5. Validacao obrigatoria das roles (ZERO falha silenciosa) e separacao de privilegios
-- Em PostgreSQL local com CREATEROLE, tenta criar as roles se ainda nao existirem.
-- Em Neon PostgreSQL, as roles LOGIN (clinbase_auth, clinbase_app) devem ser provisionadas
-- previamente no console/API do Neon sem SUPERUSER e sem BYPASSRLS.
-- Se qualquer role estiver ausente ou configurada com SUPERUSER/BYPASSRLS, a migracao ABORTA.
DO $$
DECLARE
  auth_role_rec record;
  app_role_rec record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'clinbase_auth') THEN
    BEGIN
      CREATE ROLE clinbase_auth NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
    EXCEPTION WHEN insufficient_privilege THEN
      -- Tratado imediatamente pela verificacao obrigatoria abaixo (RAISE EXCEPTION)
      NULL;
    END;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'clinbase_app') THEN
    BEGIN
      CREATE ROLE clinbase_app NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS NOREPLICATION;
    EXCEPTION WHEN insufficient_privilege THEN
      -- Tratado imediatamente pela verificacao obrigatoria abaixo (RAISE EXCEPTION)
      NULL;
    END;
  END IF;

  SELECT rolsuper, rolbypassrls INTO auth_role_rec
  FROM pg_catalog.pg_roles
  WHERE rolname = 'clinbase_auth';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Migration aborted: required PostgreSQL role "clinbase_auth" does not exist. Provision it in Neon (NOSUPERUSER NOBYPASSRLS) before running migrations.';
  END IF;

  IF auth_role_rec.rolsuper OR auth_role_rec.rolbypassrls THEN
    RAISE EXCEPTION 'Migration aborted: role "clinbase_auth" must not have SUPERUSER or BYPASSRLS privileges.';
  END IF;

  SELECT rolsuper, rolbypassrls INTO app_role_rec
  FROM pg_catalog.pg_roles
  WHERE rolname = 'clinbase_app';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Migration aborted: required PostgreSQL role "clinbase_app" does not exist. Provision it in Neon (NOSUPERUSER NOBYPASSRLS) before running migrations.';
  END IF;

  IF app_role_rec.rolsuper OR app_role_rec.rolbypassrls THEN
    RAISE EXCEPTION 'Migration aborted: role "clinbase_app" must not have SUPERUSER or BYPASSRLS privileges.';
  END IF;
END;
$$;
--> statement-breakpoint

-- Revogacao global de PUBLIC em schemas/tabelas + revogacao EXPLICITA por assinatura nas funcoes
-- proprias da CLINBASE (preservando intactas as permissoes das extensoes unaccent, pg_trgm e pgcrypto).
REVOKE ALL ON SCHEMA auth FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON SCHEMA public FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION
  public.immutable_unaccent(text),
  public.current_actor_role(),
  public.current_actor_id(),
  public.current_auth_subject_id(),
  public.sync_search_document_vectors(),
  public.prevent_immutable_mutation(),
  public.lock_profiles_admin_guard(),
  public.protect_profile_role_change(),
  public.verify_active_admin_remains(),
  public.protect_published_version_mutation(),
  public.prevent_disease_hierarchy_cycle()
FROM PUBLIC, clinbase_auth, clinbase_app;
--> statement-breakpoint
-- DEFAULT PRIVILEGES aplica-se apenas a objetos FUTUROS criados por clinbase_migrator (nao afeta extensoes ja instaladas)
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM PUBLIC;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM PUBLIC;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE ALL ON TABLES FROM PUBLIC;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE ALL ON SEQUENCES FROM PUBLIC;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE ALL ON FUNCTIONS FROM PUBLIC;
--> statement-breakpoint

-- Privilegios estritamente isolados para clinbase_auth (execucao incondicional)
REVOKE ALL ON SCHEMA public FROM clinbase_auth;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM clinbase_auth;
--> statement-breakpoint
GRANT USAGE ON SCHEMA auth TO clinbase_auth;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  auth.auth_users,
  auth.auth_sessions,
  auth.auth_accounts,
  auth.auth_verifications
TO clinbase_auth;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO clinbase_auth;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.current_auth_subject_id() TO clinbase_auth;
--> statement-breakpoint
-- Acesso minimo por coluna em public.profiles: somente colunas necessarias ao bootstrap de sessao e signUp
GRANT SELECT (id, role, anonymized_at) ON public.profiles TO clinbase_auth;
--> statement-breakpoint
GRANT INSERT (
  id,
  full_name,
  role,
  professional_category,
  specialty_interest,
  state_uf,
  city_name,
  ibge_city_code,
  theme_preference,
  accepted_terms_at
) ON public.profiles TO clinbase_auth;
--> statement-breakpoint

-- Privilegios controlados por FORCE RLS para clinbase_app (execucao incondicional; zero acesso ao schema auth)
REVOKE ALL ON SCHEMA auth FROM clinbase_app;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA auth FROM clinbase_app;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO clinbase_app;
--> statement-breakpoint
-- Concede EXECUTE apenas nas funcoes auxiliares necessarias; extensoes (unaccent, pg_trgm, pgcrypto)
-- permanecem utilizaveis sem revogacao indiscriminada e sem GRANT amplo a PUBLIC.
GRANT EXECUTE ON FUNCTION
  public.immutable_unaccent(text),
  public.current_actor_role(),
  public.current_actor_id()
TO clinbase_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.profiles,
  public.specialties,
  public.diseases,
  public.disease_sections,
  public.medications,
  public.medication_presentations,
  public.medication_dosages,
  public.medication_interactions,
  public.medication_dispensing_rules,
  public.prescription_templates,
  public.prescription_items,
  public.therapeutic_lines,
  public.therapeutic_line_medications,
  public.medication_sus_status,
  public.medication_price_quotes,
  public.sources,
  public.content_sources,
  public.editorial_impact_alerts,
  public.user_favorites,
  public.user_history,
  public.medical_document_guides,
  public.medical_document_fields,
  public.search_documents
TO clinbase_app;
--> statement-breakpoint
-- Imutabilidade por privilegio + trigger: clinbase_app NUNCA recebe UPDATE/DELETE em tabelas append-only
GRANT SELECT, INSERT ON public.content_versions TO clinbase_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE ON public.content_versions FROM clinbase_app;
--> statement-breakpoint
GRANT SELECT, INSERT ON public.audit_logs TO clinbase_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE ON public.audit_logs FROM clinbase_app;
--> statement-breakpoint

-- 6. Ativacao de ENABLE + FORCE ROW LEVEL SECURITY em TODAS as 25 tabelas do schema public
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.specialties ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.specialties FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.diseases ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.diseases FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.disease_sections ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.disease_sections FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_presentations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_presentations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_dosages ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_dosages FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_interactions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_interactions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_dispensing_rules ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_dispensing_rules FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.prescription_templates ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.prescription_templates FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.prescription_items ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.prescription_items FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.therapeutic_lines ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.therapeutic_lines FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.therapeutic_line_medications ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.therapeutic_line_medications FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_sus_status ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_sus_status FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_price_quotes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medication_price_quotes FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.sources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.sources FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.content_sources ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.content_sources FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.content_versions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.content_versions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.editorial_impact_alerts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.editorial_impact_alerts FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_favorites FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_history ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.user_history FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medical_document_guides ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medical_document_guides FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medical_document_fields ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.medical_document_fields FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.search_documents ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.search_documents FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-- 7. Politicas RLS explicitamente escopadas (TO clinbase_app / TO clinbase_auth / TO CURRENT_USER)
-- Principio default-deny: sem contexto transacional valido -> zero linhas e zero escritas.

-- 7.1 profiles
CREATE POLICY profiles_select_self_or_admin
  ON public.profiles
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
      AND id = public.current_actor_id())
    OR public.current_actor_role() = 'admin'
  );
--> statement-breakpoint

CREATE POLICY profiles_update_self_or_admin
  ON public.profiles
  FOR UPDATE
  TO clinbase_app
  USING (
    (public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
      AND id = public.current_actor_id())
    OR public.current_actor_role() = 'admin'
  )
  WITH CHECK (
    (public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
      AND id = public.current_actor_id())
    OR public.current_actor_role() = 'admin'
  );
--> statement-breakpoint

CREATE POLICY profiles_insert_admin_only
  ON public.profiles
  FOR INSERT
  TO clinbase_app
  WITH CHECK (public.current_actor_role() = 'admin');
--> statement-breakpoint

CREATE POLICY profiles_auth_insert_reader_only
  ON public.profiles
  FOR INSERT
  TO clinbase_auth
  WITH CHECK (
    role = 'reader'
    AND id = public.current_auth_subject_id()
  );
--> statement-breakpoint

CREATE POLICY profiles_auth_select_subject_only
  ON public.profiles
  FOR SELECT
  TO clinbase_auth
  USING (id = public.current_auth_subject_id());
--> statement-breakpoint

-- Permite exclusivamente ao owner de migracao (clinbase_migrator) verificar a existencia de
-- pelo menos 1 admin ativo durante triggers de integridade (ex.: ON DELETE CASCADE sob FORCE RLS),
-- mantendo todas as funcoes em SECURITY INVOKER e sem qualquer acesso a clinbase_app ou clinbase_auth.
CREATE POLICY profiles_migrator_admin_integrity_check
  ON public.profiles
  FOR SELECT
  TO CURRENT_USER
  USING (role = 'admin' AND anonymized_at IS NULL);
--> statement-breakpoint

-- 7.2 specialties (inclui politica isolada TO CURRENT_USER somente para seed estrutural de migracao)
CREATE POLICY specialties_select_policy
  ON public.specialties
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() IN ('anon', 'reader') AND is_active = true)
    OR public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY specialties_write_admin_only
  ON public.specialties
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() = 'admin')
  WITH CHECK (public.current_actor_role() = 'admin');
--> statement-breakpoint

CREATE POLICY specialties_migrator_structural_seed
  ON public.specialties
  FOR ALL
  TO CURRENT_USER
  USING (pg_catalog.current_setting('app.migration_seed', true) = 'specialties')
  WITH CHECK (pg_catalog.current_setting('app.migration_seed', true) = 'specialties');
--> statement-breakpoint

-- 7.3 Entidades versionadas raiz: diseases, medications, prescription_templates, medical_document_guides
CREATE POLICY diseases_select_policy
  ON public.diseases
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'anon'
      AND published_version_id IS NOT NULL
      AND visibility = 'public_selected'
      AND is_demo_placeholder = false)
    OR (public.current_actor_role() = 'reader'
      AND published_version_id IS NOT NULL
      AND is_demo_placeholder = false)
    OR public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY diseases_insert_editorial
  ON public.diseases
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY diseases_update_editorial
  ON public.diseases
  FOR UPDATE
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review'))
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  )
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY diseases_delete_admin_only
  ON public.diseases
  FOR DELETE
  TO clinbase_app
  USING (public.current_actor_role() = 'admin');
--> statement-breakpoint

CREATE POLICY medications_select_policy
  ON public.medications
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'anon'
      AND published_version_id IS NOT NULL
      AND visibility = 'public_selected'
      AND is_demo_placeholder = false)
    OR (public.current_actor_role() = 'reader'
      AND published_version_id IS NOT NULL
      AND is_demo_placeholder = false)
    OR public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY medications_insert_editorial
  ON public.medications
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY medications_update_editorial
  ON public.medications
  FOR UPDATE
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review'))
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  )
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY medications_delete_admin_only
  ON public.medications
  FOR DELETE
  TO clinbase_app
  USING (public.current_actor_role() = 'admin');
--> statement-breakpoint

CREATE POLICY prescription_templates_select_policy
  ON public.prescription_templates
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'anon'
      AND published_version_id IS NOT NULL
      AND visibility = 'public_selected'
      AND is_demo_placeholder = false)
    OR (public.current_actor_role() = 'reader'
      AND published_version_id IS NOT NULL
      AND is_demo_placeholder = false)
    OR public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY prescription_templates_insert_editorial
  ON public.prescription_templates
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY prescription_templates_update_editorial
  ON public.prescription_templates
  FOR UPDATE
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review'))
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  )
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY prescription_templates_delete_admin_only
  ON public.prescription_templates
  FOR DELETE
  TO clinbase_app
  USING (public.current_actor_role() = 'admin');
--> statement-breakpoint

CREATE POLICY medical_document_guides_select_policy
  ON public.medical_document_guides
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'anon'
      AND published_version_id IS NOT NULL
      AND visibility = 'public_selected'
      AND is_demo_placeholder = false)
    OR (public.current_actor_role() = 'reader'
      AND published_version_id IS NOT NULL
      AND is_demo_placeholder = false)
    OR public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY medical_document_guides_insert_editorial
  ON public.medical_document_guides
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY medical_document_guides_update_editorial
  ON public.medical_document_guides
  FOR UPDATE
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review'))
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  )
  WITH CHECK (
    (public.current_actor_role() = 'editor'
      AND published_version_id IS NULL
      AND editorial_status IN ('draft', 'in_review')
      AND visibility = 'authenticated_only'
      AND is_demo_placeholder = false
      AND current_version = 0
      AND last_reviewed_at IS NULL
      AND last_reviewed_by IS NULL)
    OR public.current_actor_role() IN ('clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY medical_document_guides_delete_admin_only
  ON public.medical_document_guides
  FOR DELETE
  TO clinbase_app
  USING (public.current_actor_role() = 'admin');
--> statement-breakpoint

-- 7.4 Tabelas filhas de entidades versionadas
-- Editores manipulam livremente rascunhos (entidade pai com published_version_id IS NULL e status draft/in_review),
-- mas NAO podem alterar nem excluir componentes de entidades ja publicadas; clinical_reviewer/admin tem controle completo.

CREATE POLICY disease_sections_select_policy
  ON public.disease_sections
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = disease_sections.disease_id
        AND d.published_version_id IS NOT NULL
        AND d.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY disease_sections_write_publishers
  ON public.disease_sections
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY disease_sections_write_editor_drafts_only
  ON public.disease_sections
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = disease_sections.disease_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = disease_sections.disease_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY therapeutic_lines_select_policy
  ON public.therapeutic_lines
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = therapeutic_lines.disease_id
        AND d.published_version_id IS NOT NULL
        AND d.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY therapeutic_lines_write_publishers
  ON public.therapeutic_lines
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY therapeutic_lines_write_editor_drafts_only
  ON public.therapeutic_lines
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = therapeutic_lines.disease_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = therapeutic_lines.disease_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY therapeutic_line_medications_select_policy
  ON public.therapeutic_line_medications
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.therapeutic_lines tl
      JOIN public.diseases d ON d.id = tl.disease_id
      WHERE tl.id = therapeutic_line_medications.therapeutic_line_id
        AND d.published_version_id IS NOT NULL
        AND d.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY therapeutic_line_medications_write_publishers
  ON public.therapeutic_line_medications
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY therapeutic_line_medications_write_editor_drafts_only
  ON public.therapeutic_line_medications
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1
      FROM public.therapeutic_lines tl
      JOIN public.diseases d ON d.id = tl.disease_id
      WHERE tl.id = therapeutic_line_medications.therapeutic_line_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1
      FROM public.therapeutic_lines tl
      JOIN public.diseases d ON d.id = tl.disease_id
      WHERE tl.id = therapeutic_line_medications.therapeutic_line_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY medication_presentations_select_policy
  ON public.medication_presentations
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_presentations.medication_id
        AND m.published_version_id IS NOT NULL
        AND m.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY medication_presentations_write_publishers
  ON public.medication_presentations
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY medication_presentations_write_editor_drafts_only
  ON public.medication_presentations
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_presentations.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_presentations.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY medication_dosages_select_policy
  ON public.medication_dosages
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_dosages.medication_id
        AND m.published_version_id IS NOT NULL
        AND m.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY medication_dosages_write_publishers
  ON public.medication_dosages
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY medication_dosages_write_editor_drafts_only
  ON public.medication_dosages
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_dosages.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_dosages.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY medication_interactions_select_policy
  ON public.medication_interactions
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_interactions.medication_a_id
        AND m.published_version_id IS NOT NULL
        AND m.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY medication_interactions_write_publishers
  ON public.medication_interactions
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY medication_interactions_write_editor_drafts_only
  ON public.medication_interactions
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_interactions.medication_a_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_interactions.medication_a_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY medication_dispensing_rules_select_policy
  ON public.medication_dispensing_rules
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_dispensing_rules.medication_id
        AND m.published_version_id IS NOT NULL
        AND m.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY medication_dispensing_rules_write_publishers
  ON public.medication_dispensing_rules
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY medication_dispensing_rules_write_editor_drafts_only
  ON public.medication_dispensing_rules
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_dispensing_rules.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_dispensing_rules.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY medication_sus_status_select_policy
  ON public.medication_sus_status
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_sus_status.medication_id
        AND m.published_version_id IS NOT NULL
        AND m.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY medication_sus_status_write_publishers
  ON public.medication_sus_status
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY medication_sus_status_write_editor_drafts_only
  ON public.medication_sus_status
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_sus_status.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medications m
      WHERE m.id = medication_sus_status.medication_id
        AND m.published_version_id IS NULL
        AND m.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY medication_price_quotes_select_policy
  ON public.medication_price_quotes
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.medication_presentations mp
      JOIN public.medications m ON m.id = mp.medication_id
      WHERE mp.id = medication_price_quotes.presentation_id
        AND m.published_version_id IS NOT NULL
        AND m.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND m.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY medication_price_quotes_write_publishers
  ON public.medication_price_quotes
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY prescription_items_select_policy
  ON public.prescription_items
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.prescription_templates pt
      WHERE pt.id = prescription_items.prescription_template_id
        AND pt.published_version_id IS NOT NULL
        AND pt.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND pt.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY prescription_items_write_publishers
  ON public.prescription_items
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY prescription_items_write_editor_drafts_only
  ON public.prescription_items
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.prescription_templates pt
      WHERE pt.id = prescription_items.prescription_template_id
        AND pt.published_version_id IS NULL
        AND pt.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.prescription_templates pt
      WHERE pt.id = prescription_items.prescription_template_id
        AND pt.published_version_id IS NULL
        AND pt.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

CREATE POLICY medical_document_fields_select_policy
  ON public.medical_document_fields
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.medical_document_guides g
      WHERE g.id = medical_document_fields.document_guide_id
        AND g.published_version_id IS NOT NULL
        AND g.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND g.visibility = 'public_selected')
        )
    )
  );
--> statement-breakpoint

CREATE POLICY medical_document_fields_write_publishers
  ON public.medical_document_fields
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY medical_document_fields_write_editor_drafts_only
  ON public.medical_document_fields
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medical_document_guides g
      WHERE g.id = medical_document_fields.document_guide_id
        AND g.published_version_id IS NULL
        AND g.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.medical_document_guides g
      WHERE g.id = medical_document_fields.document_guide_id
        AND g.published_version_id IS NULL
        AND g.editorial_status IN ('draft', 'in_review')
    )
  );
--> statement-breakpoint

-- 7.5 sources e content_sources (leitura de content_sources filtrada por publicacao e visibilidade)
CREATE POLICY sources_select_policy
  ON public.sources
  FOR SELECT
  TO clinbase_app
  USING (public.current_actor_role() IN ('anon', 'reader', 'editor', 'clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY sources_insert_update_editorial
  ON public.sources
  FOR INSERT
  TO clinbase_app
  WITH CHECK (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY sources_update_publishers
  ON public.sources
  FOR UPDATE
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

-- Editores podem alterar apenas fontes que NAO estejam vinculadas a nenhum conteudo publicado
-- (cobrindo todas as 8 variantes de content_source_entity_type).
CREATE POLICY sources_update_editor_unpublished_only
  ON public.sources
  FOR UPDATE
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND NOT EXISTS (
      SELECT 1
      FROM public.content_sources cs
      WHERE cs.source_id = sources.id
        AND (
          (cs.entity_type = 'disease' AND EXISTS (
            SELECT 1 FROM public.diseases d
            WHERE d.id = cs.entity_id AND d.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'disease_section' AND EXISTS (
            SELECT 1 FROM public.disease_sections ds
            JOIN public.diseases d ON d.id = ds.disease_id
            WHERE ds.id = cs.entity_id AND d.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'therapeutic_line' AND EXISTS (
            SELECT 1 FROM public.therapeutic_lines tl
            JOIN public.diseases d ON d.id = tl.disease_id
            WHERE tl.id = cs.entity_id AND d.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medication' AND EXISTS (
            SELECT 1 FROM public.medications m
            WHERE m.id = cs.entity_id AND m.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medication_dispensing_rule' AND EXISTS (
            SELECT 1 FROM public.medication_dispensing_rules r
            JOIN public.medications m ON m.id = r.medication_id
            WHERE r.id = cs.entity_id AND m.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medication_sus_status' AND EXISTS (
            SELECT 1 FROM public.medication_sus_status s
            JOIN public.medications m ON m.id = s.medication_id
            WHERE s.id = cs.entity_id AND m.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'prescription_template' AND EXISTS (
            SELECT 1 FROM public.prescription_templates pt
            WHERE pt.id = cs.entity_id AND pt.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medical_document_guide' AND EXISTS (
            SELECT 1 FROM public.medical_document_guides g
            WHERE g.id = cs.entity_id AND g.published_version_id IS NOT NULL
          ))
        )
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND NOT EXISTS (
      SELECT 1
      FROM public.content_sources cs
      WHERE cs.source_id = sources.id
        AND (
          (cs.entity_type = 'disease' AND EXISTS (
            SELECT 1 FROM public.diseases d
            WHERE d.id = cs.entity_id AND d.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'disease_section' AND EXISTS (
            SELECT 1 FROM public.disease_sections ds
            JOIN public.diseases d ON d.id = ds.disease_id
            WHERE ds.id = cs.entity_id AND d.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'therapeutic_line' AND EXISTS (
            SELECT 1 FROM public.therapeutic_lines tl
            JOIN public.diseases d ON d.id = tl.disease_id
            WHERE tl.id = cs.entity_id AND d.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medication' AND EXISTS (
            SELECT 1 FROM public.medications m
            WHERE m.id = cs.entity_id AND m.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medication_dispensing_rule' AND EXISTS (
            SELECT 1 FROM public.medication_dispensing_rules r
            JOIN public.medications m ON m.id = r.medication_id
            WHERE r.id = cs.entity_id AND m.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medication_sus_status' AND EXISTS (
            SELECT 1 FROM public.medication_sus_status s
            JOIN public.medications m ON m.id = s.medication_id
            WHERE s.id = cs.entity_id AND m.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'prescription_template' AND EXISTS (
            SELECT 1 FROM public.prescription_templates pt
            WHERE pt.id = cs.entity_id AND pt.published_version_id IS NOT NULL
          ))
          OR (cs.entity_type = 'medical_document_guide' AND EXISTS (
            SELECT 1 FROM public.medical_document_guides g
            WHERE g.id = cs.entity_id AND g.published_version_id IS NOT NULL
          ))
        )
    )
  );
--> statement-breakpoint

CREATE POLICY sources_delete_publishers_only
  ON public.sources
  FOR DELETE
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY content_sources_select_policy
  ON public.content_sources
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      public.current_actor_role() IN ('anon', 'reader')
      AND (
        (entity_type = 'disease' AND EXISTS (
          SELECT 1 FROM public.diseases d
          WHERE d.id = content_sources.entity_id
            AND d.published_version_id IS NOT NULL
            AND d.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR d.visibility = 'public_selected')
        ))
        OR (entity_type = 'disease_section' AND EXISTS (
          SELECT 1
          FROM public.disease_sections ds
          JOIN public.diseases d ON d.id = ds.disease_id
          WHERE ds.id = content_sources.entity_id
            AND d.published_version_id IS NOT NULL
            AND d.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR d.visibility = 'public_selected')
        ))
        OR (entity_type = 'therapeutic_line' AND EXISTS (
          SELECT 1
          FROM public.therapeutic_lines tl
          JOIN public.diseases d ON d.id = tl.disease_id
          WHERE tl.id = content_sources.entity_id
            AND d.published_version_id IS NOT NULL
            AND d.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR d.visibility = 'public_selected')
        ))
        OR (entity_type = 'medication' AND EXISTS (
          SELECT 1 FROM public.medications m
          WHERE m.id = content_sources.entity_id
            AND m.published_version_id IS NOT NULL
            AND m.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR m.visibility = 'public_selected')
        ))
        OR (entity_type = 'medication_dispensing_rule' AND EXISTS (
          SELECT 1
          FROM public.medication_dispensing_rules r
          JOIN public.medications m ON m.id = r.medication_id
          WHERE r.id = content_sources.entity_id
            AND m.published_version_id IS NOT NULL
            AND m.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR m.visibility = 'public_selected')
        ))
        OR (entity_type = 'medication_sus_status' AND EXISTS (
          SELECT 1
          FROM public.medication_sus_status s
          JOIN public.medications m ON m.id = s.medication_id
          WHERE s.id = content_sources.entity_id
            AND m.published_version_id IS NOT NULL
            AND m.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR m.visibility = 'public_selected')
        ))
        OR (entity_type = 'prescription_template' AND EXISTS (
          SELECT 1 FROM public.prescription_templates pt
          WHERE pt.id = content_sources.entity_id
            AND pt.published_version_id IS NOT NULL
            AND pt.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR pt.visibility = 'public_selected')
        ))
        OR (entity_type = 'medical_document_guide' AND EXISTS (
          SELECT 1 FROM public.medical_document_guides g
          WHERE g.id = content_sources.entity_id
            AND g.published_version_id IS NOT NULL
            AND g.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR g.visibility = 'public_selected')
        ))
      )
    )
  );
--> statement-breakpoint

CREATE POLICY content_sources_write_publishers
  ON public.content_sources
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY content_sources_write_editor_drafts_only
  ON public.content_sources
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND (
      (entity_type = 'disease' AND EXISTS (
        SELECT 1 FROM public.diseases d
        WHERE d.id = content_sources.entity_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'disease_section' AND EXISTS (
        SELECT 1
        FROM public.disease_sections ds
        JOIN public.diseases d ON d.id = ds.disease_id
        WHERE ds.id = content_sources.entity_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'therapeutic_line' AND EXISTS (
        SELECT 1
        FROM public.therapeutic_lines tl
        JOIN public.diseases d ON d.id = tl.disease_id
        WHERE tl.id = content_sources.entity_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medication' AND EXISTS (
        SELECT 1 FROM public.medications m
        WHERE m.id = content_sources.entity_id
          AND m.published_version_id IS NULL
          AND m.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medication_dispensing_rule' AND EXISTS (
        SELECT 1
        FROM public.medication_dispensing_rules r
        JOIN public.medications m ON m.id = r.medication_id
        WHERE r.id = content_sources.entity_id
          AND m.published_version_id IS NULL
          AND m.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medication_sus_status' AND EXISTS (
        SELECT 1
        FROM public.medication_sus_status s
        JOIN public.medications m ON m.id = s.medication_id
        WHERE s.id = content_sources.entity_id
          AND m.published_version_id IS NULL
          AND m.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'prescription_template' AND EXISTS (
        SELECT 1 FROM public.prescription_templates pt
        WHERE pt.id = content_sources.entity_id
          AND pt.published_version_id IS NULL
          AND pt.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medical_document_guide' AND EXISTS (
        SELECT 1 FROM public.medical_document_guides g
        WHERE g.id = content_sources.entity_id
          AND g.published_version_id IS NULL
          AND g.editorial_status IN ('draft', 'in_review')
      ))
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND (
      (entity_type = 'disease' AND EXISTS (
        SELECT 1 FROM public.diseases d
        WHERE d.id = content_sources.entity_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'disease_section' AND EXISTS (
        SELECT 1
        FROM public.disease_sections ds
        JOIN public.diseases d ON d.id = ds.disease_id
        WHERE ds.id = content_sources.entity_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'therapeutic_line' AND EXISTS (
        SELECT 1
        FROM public.therapeutic_lines tl
        JOIN public.diseases d ON d.id = tl.disease_id
        WHERE tl.id = content_sources.entity_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medication' AND EXISTS (
        SELECT 1 FROM public.medications m
        WHERE m.id = content_sources.entity_id
          AND m.published_version_id IS NULL
          AND m.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medication_dispensing_rule' AND EXISTS (
        SELECT 1
        FROM public.medication_dispensing_rules r
        JOIN public.medications m ON m.id = r.medication_id
        WHERE r.id = content_sources.entity_id
          AND m.published_version_id IS NULL
          AND m.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medication_sus_status' AND EXISTS (
        SELECT 1
        FROM public.medication_sus_status s
        JOIN public.medications m ON m.id = s.medication_id
        WHERE s.id = content_sources.entity_id
          AND m.published_version_id IS NULL
          AND m.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'prescription_template' AND EXISTS (
        SELECT 1 FROM public.prescription_templates pt
        WHERE pt.id = content_sources.entity_id
          AND pt.published_version_id IS NULL
          AND pt.editorial_status IN ('draft', 'in_review')
      ))
      OR (entity_type = 'medical_document_guide' AND EXISTS (
        SELECT 1 FROM public.medical_document_guides g
        WHERE g.id = content_sources.entity_id
          AND g.published_version_id IS NULL
          AND g.editorial_status IN ('draft', 'in_review')
      ))
    )
  );
--> statement-breakpoint

-- 7.6 content_versions (imutavel; INSERT restrito a clinical_reviewer e admin)
CREATE POLICY content_versions_select_policy
  ON public.content_versions
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      public.current_actor_role() IN ('anon', 'reader')
      AND (
        (entity_type = 'disease' AND EXISTS (
          SELECT 1 FROM public.diseases d
          WHERE d.id = content_versions.entity_id
            AND d.published_version_id IS NOT NULL
            AND d.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR d.visibility = 'public_selected')
        ))
        OR (entity_type = 'medication' AND EXISTS (
          SELECT 1 FROM public.medications m
          WHERE m.id = content_versions.entity_id
            AND m.published_version_id IS NOT NULL
            AND m.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR m.visibility = 'public_selected')
        ))
        OR (entity_type = 'prescription_template' AND EXISTS (
          SELECT 1 FROM public.prescription_templates pt
          WHERE pt.id = content_versions.entity_id
            AND pt.published_version_id IS NOT NULL
            AND pt.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR pt.visibility = 'public_selected')
        ))
        OR (entity_type = 'medical_document_guide' AND EXISTS (
          SELECT 1 FROM public.medical_document_guides g
          WHERE g.id = content_versions.entity_id
            AND g.published_version_id IS NOT NULL
            AND g.is_demo_placeholder = false
            AND (public.current_actor_role() = 'reader' OR g.visibility = 'public_selected')
        ))
      )
    )
  );
--> statement-breakpoint

CREATE POLICY content_versions_insert_publishers_only
  ON public.content_versions
  FOR INSERT
  TO clinbase_app
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

-- 7.7 search_documents
CREATE POLICY search_documents_select_policy
  ON public.search_documents
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() = 'anon' AND visibility = 'public_selected')
    OR public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
  );
--> statement-breakpoint

CREATE POLICY search_documents_write_publishers_only
  ON public.search_documents
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

-- 7.8 user_favorites e user_history (isolamento estrito por titular)
CREATE POLICY user_favorites_owner_policy
  ON public.user_favorites
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
    AND user_id = public.current_actor_id()
  )
  WITH CHECK (
    public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
    AND user_id = public.current_actor_id()
  );
--> statement-breakpoint

CREATE POLICY user_history_owner_policy
  ON public.user_history
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
    AND user_id = public.current_actor_id()
  )
  WITH CHECK (
    public.current_actor_role() IN ('reader', 'editor', 'clinical_reviewer', 'admin')
    AND user_id = public.current_actor_id()
  );
--> statement-breakpoint

-- 7.9 editorial_impact_alerts e audit_logs (validacao de autoria em audit_logs)
CREATE POLICY editorial_impact_alerts_select_editorial
  ON public.editorial_impact_alerts
  FOR SELECT
  TO clinbase_app
  USING (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY editorial_impact_alerts_write_publishers
  ON public.editorial_impact_alerts
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY audit_logs_select_reviewers_and_admin
  ON public.audit_logs
  FOR SELECT
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'));
--> statement-breakpoint

CREATE POLICY audit_logs_insert_authenticated_actor_only
  ON public.audit_logs
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    AND actor_id = public.current_actor_id()
  );
