-- ============================================================================
-- CLINBASE v1.4 — Migracao 0006 (Expand/Contract):
-- Projeto de Inteligencia Cientifica, Evidencias, Rastreabilidade Exata,
-- Aplicabilidade Brasileira, Integracao SUS/RENAME, Algoritmos e Monitoramento.
--
-- Garantias obrigatorias:
-- - 100% retrocompatível com 0000–0005 (reutiliza public.sources, content_versions,
--   editorial_impact_alerts, audit_logs, specialties, diseases e medications).
-- - Zero SECURITY DEFINER.
-- - ENABLE + FORCE ROW LEVEL SECURITY em TODAS as novas tabelas.
-- - Principio default-deny e menor privilegio (clinbase_app / clinbase_auth).
-- - Trilha append-only imutavel em source_verification_logs (REVOKE UPDATE/DELETE + trigger).
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'source_organization_kind') THEN
    CREATE TYPE public.source_organization_kind AS ENUM (
      'medical_society',
      'journal',
      'government_agency',
      'regulatory_agency',
      'database_index',
      'research_institute',
      'sus_network'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'source_scope') THEN
    CREATE TYPE public.source_scope AS ENUM (
      'national_br',
      'international',
      'global'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'evidence_category') THEN
    CREATE TYPE public.evidence_category AS ENUM (
      'evidence_based_guideline',
      'official_clinical_protocol',
      'society_consensus',
      'systematic_review',
      'meta_analysis',
      'randomized_controlled_trial',
      'observational_study',
      'diagnostic_study',
      'prognostic_study',
      'narrative_review',
      'editorial_commentary',
      'scientific_letter',
      'preprint',
      'regulatory_document',
      'institutional_technical_document'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'source_verification_status') THEN
    CREATE TYPE public.source_verification_status AS ENUM (
      'verified',
      'pending_verification',
      'verification_failed',
      'incomplete_metadata',
      'corrected',
      'retracted',
      'superseded',
      'in_review'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'brazilian_alignment_status') THEN
    CREATE TYPE public.brazilian_alignment_status AS ENUM (
      'aligned',
      'divergent',
      'no_national_equivalent',
      'under_national_evaluation',
      'outdated_national_document',
      'regulatory_pending_verification',
      'sus_incorporation_unidentified',
      'not_incorporated_sus'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'algorithm_origin_type') THEN
    CREATE TYPE public.algorithm_origin_type AS ENUM (
      'authorized_original',
      'external_link',
      'clinbase_editorial_adaptation',
      'didactic_flowchart'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'monitoring_impact_level') THEN
    CREATE TYPE public.monitoring_impact_level AS ENUM (
      'informative',
      'low',
      'moderate',
      'high',
      'critical'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'monitoring_event_status') THEN
    CREATE TYPE public.monitoring_event_status AS ENUM (
      'detected',
      'verified',
      'impact_assessed',
      'alert_opened',
      'resolved',
      'dismissed'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'location_precision') THEN
    CREATE TYPE public.location_precision AS ENUM (
      'exact',
      'partial',
      'unverified'
    );
  END IF;
END
$$;--> statement-breakpoint

-- 1. Catalogo de organizacoes cientificas, sociedades medicas, periodicos, orgaos oficiais e bases
CREATE TABLE IF NOT EXISTS public.source_organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  acronym text,
  name text NOT NULL,
  kind public.source_organization_kind NOT NULL,
  scope public.source_scope NOT NULL,
  country_code char(2),
  official_url text,
  issn text,
  description text,
  verification_status public.source_verification_status NOT NULL DEFAULT 'pending_verification',
  last_verified_at timestamp with time zone,
  http_status_code integer,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS source_organizations_kind_scope_idx
  ON public.source_organizations (kind, scope);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS public.source_organization_specialties (
  organization_id uuid NOT NULL REFERENCES public.source_organizations(id) ON DELETE CASCADE,
  specialty_id uuid NOT NULL REFERENCES public.specialties(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT source_organization_specialties_pk PRIMARY KEY (organization_id, specialty_id)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS source_org_specialties_specialty_idx
  ON public.source_organization_specialties (specialty_id);--> statement-breakpoint

-- 2. Expansao retrocompativel de public.sources (metadados ABNT/Vancouver, identificadores, verificacao e avaliacao metodologica)
ALTER TABLE public.sources
  ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.source_organizations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS scope public.source_scope NOT NULL DEFAULT 'international',
  ADD COLUMN IF NOT EXISTS evidence_category public.evidence_category,
  ADD COLUMN IF NOT EXISTS journal_or_publisher text,
  ADD COLUMN IF NOT EXISTS volume text,
  ADD COLUMN IF NOT EXISTS issue text,
  ADD COLUMN IF NOT EXISTS pages text,
  ADD COLUMN IF NOT EXISTS pmid text,
  ADD COLUMN IF NOT EXISTS pmcid text,
  ADD COLUMN IF NOT EXISTS nct_id text,
  ADD COLUMN IF NOT EXISTS issn text,
  ADD COLUMN IF NOT EXISTS isbn text,
  ADD COLUMN IF NOT EXISTS published_date date,
  ADD COLUMN IF NOT EXISTS last_updated_date date,
  ADD COLUMN IF NOT EXISTS verification_status public.source_verification_status NOT NULL DEFAULT 'pending_verification',
  ADD COLUMN IF NOT EXISTS last_verified_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS last_verified_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS superseded_by_source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS retraction_note text,
  ADD COLUMN IF NOT EXISTS evidence_appraisal jsonb;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS sources_organization_id_idx ON public.sources (organization_id);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sources_verification_status_idx ON public.sources (verification_status);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sources_doi_idx ON public.sources (doi) WHERE doi IS NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sources_pmid_idx ON public.sources (pmid) WHERE pmid IS NOT NULL;--> statement-breakpoint

-- 3. Afirmacoes clinicas e rastreabilidade exata ate a passagem da fonte
CREATE TABLE IF NOT EXISTS public.clinical_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_id uuid NOT NULL REFERENCES public.diseases(id) ON DELETE CASCADE,
  section_id uuid REFERENCES public.disease_sections(id) ON DELETE SET NULL,
  statement_text text NOT NULL,
  recommendation_summary text,
  original_scale_label text,
  evidence_quality_label text,
  strength_label text,
  sort_order integer NOT NULL DEFAULT 0,
  created_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS clinical_claims_disease_order_idx
  ON public.clinical_claims (disease_id, sort_order);--> statement-breakpoint

CREATE TABLE IF NOT EXISTS public.claim_source_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL REFERENCES public.clinical_claims(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES public.sources(id) ON DELETE RESTRICT,
  precision public.location_precision NOT NULL DEFAULT 'partial',
  document_page text,
  viewer_page text,
  section_label text,
  subsection_label text,
  paragraph_label text,
  recommendation_number text,
  table_label text,
  figure_label text,
  supplement_label text,
  line_reference text,
  deep_link_url text,
  locator_instructions text,
  excerpt_note text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS claim_source_links_claim_idx ON public.claim_source_links (claim_id);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS claim_source_links_source_idx ON public.claim_source_links (source_id);--> statement-breakpoint

-- 4. Camada dedicada de aplicabilidade brasileira e alinhamento SUS/ANVISA/CONITEC
CREATE TABLE IF NOT EXISTS public.brazilian_applicability_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_id uuid REFERENCES public.diseases(id) ON DELETE CASCADE,
  claim_id uuid REFERENCES public.clinical_claims(id) ON DELETE CASCADE,
  alignment_status public.brazilian_alignment_status NOT NULL,
  international_evidence_note text,
  international_recommendation_note text,
  brazilian_society_note text,
  ms_protocol_note text,
  anvisa_regulatory_status text,
  sus_incorporation_status text,
  sus_availability_note text,
  divergence_summary text,
  national_source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  last_verified_at timestamp with time zone,
  verified_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT brazilian_applicability_target_chk CHECK (disease_id IS NOT NULL OR claim_id IS NOT NULL)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS br_applicability_disease_idx ON public.brazilian_applicability_assessments (disease_id);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS br_applicability_claim_idx ON public.brazilian_applicability_assessments (claim_id);--> statement-breakpoint

-- 5. Consulta estruturada da RENAME / Componentes SUS (CBAF, CESAF, CEAF)
CREATE TABLE IF NOT EXISTS public.rename_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medication_id uuid REFERENCES public.medications(id) ON DELETE SET NULL,
  active_ingredient text NOT NULL,
  presentation text NOT NULL,
  concentration text,
  pharmaceutical_form text NOT NULL,
  financing_component public.sus_access_component NOT NULL,
  classification_code text,
  planned_indication text,
  dispensing_restrictions text,
  pcdt_reference text,
  reference_source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  rename_version text NOT NULL,
  effective_date date,
  verification_status public.source_verification_status NOT NULL DEFAULT 'pending_verification',
  last_verified_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS rename_entries_active_ingredient_idx ON public.rename_entries (active_ingredient);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS rename_entries_component_idx ON public.rename_entries (financing_component);--> statement-breakpoint

-- 6. Algoritmos clinicos, fluxogramas e protocolos visuais com governanca de direitos autorais
CREATE TABLE IF NOT EXISTS public.guideline_algorithms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  disease_id uuid REFERENCES public.diseases(id) ON DELETE CASCADE,
  specialty_id uuid NOT NULL REFERENCES public.specialties(id) ON DELETE RESTRICT,
  title text NOT NULL,
  description text,
  origin_type public.algorithm_origin_type NOT NULL,
  source_id uuid NOT NULL REFERENCES public.sources(id) ON DELETE RESTRICT,
  source_location_note text,
  version_label text,
  published_date date,
  last_verified_at timestamp with time zone,
  license_note text,
  allow_download_print boolean NOT NULL DEFAULT false,
  external_url text,
  diagram_definition text,
  is_clinically_reviewed boolean NOT NULL DEFAULT false,
  reviewed_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS guideline_algorithms_disease_idx ON public.guideline_algorithms (disease_id);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS guideline_algorithms_specialty_idx ON public.guideline_algorithms (specialty_id);--> statement-breakpoint

-- 7. Historico append-only de verificacao documental (imutavel para clinbase_app)
CREATE TABLE IF NOT EXISTS public.source_verification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid REFERENCES public.sources(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.source_organizations(id) ON DELETE CASCADE,
  previous_status public.source_verification_status,
  new_status public.source_verification_status NOT NULL,
  http_status_code integer,
  verification_method text NOT NULL,
  notes text,
  verified_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  verified_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT source_verification_logs_target_chk CHECK (source_id IS NOT NULL OR organization_id IS NOT NULL)
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS source_verification_logs_source_idx ON public.source_verification_logs (source_id, verified_at DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS source_verification_logs_org_idx ON public.source_verification_logs (organization_id, verified_at DESC);--> statement-breakpoint

CREATE TRIGGER trg_source_verification_logs_immutable
BEFORE UPDATE OR DELETE ON public.source_verification_logs
FOR EACH ROW
EXECUTE FUNCTION public.prevent_immutable_mutation();--> statement-breakpoint

-- 8. Monitoramento de atualizacoes, erratas, retratacoes, ANVISA, CONITEC e RENAME (nunca publica automaticamente)
CREATE TABLE IF NOT EXISTS public.scientific_monitoring_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id uuid REFERENCES public.sources(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.source_organizations(id) ON DELETE SET NULL,
  specialty_id uuid REFERENCES public.specialties(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  impact_level public.monitoring_impact_level NOT NULL,
  status public.monitoring_event_status NOT NULL DEFAULT 'detected',
  title text NOT NULL,
  summary text NOT NULL,
  external_reference_url text,
  external_identifier text,
  dedup_key text UNIQUE,
  impacted_disease_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  detected_at timestamp with time zone NOT NULL DEFAULT now(),
  verified_at timestamp with time zone,
  resolved_by text REFERENCES public.profiles(id) ON DELETE RESTRICT,
  resolved_at timestamp with time zone,
  resolution_notes text
);--> statement-breakpoint

CREATE INDEX IF NOT EXISTS scientific_monitoring_status_impact_idx
  ON public.scientific_monitoring_events (status, impact_level, detected_at DESC);--> statement-breakpoint

-- 9. Privilegios minimos (ZERO acesso a PUBLIC e clinbase_auth; append-only em source_verification_logs)
REVOKE ALL ON TABLE
  public.source_organizations,
  public.source_organization_specialties,
  public.clinical_claims,
  public.claim_source_links,
  public.brazilian_applicability_assessments,
  public.rename_entries,
  public.guideline_algorithms,
  public.source_verification_logs,
  public.scientific_monitoring_events
FROM PUBLIC, clinbase_auth;--> statement-breakpoint

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.source_organizations,
  public.source_organization_specialties,
  public.clinical_claims,
  public.claim_source_links,
  public.brazilian_applicability_assessments,
  public.rename_entries,
  public.guideline_algorithms,
  public.scientific_monitoring_events
TO clinbase_app;--> statement-breakpoint

GRANT SELECT, INSERT ON TABLE public.source_verification_logs TO clinbase_app;--> statement-breakpoint
REVOKE UPDATE, DELETE ON TABLE public.source_verification_logs FROM clinbase_app;--> statement-breakpoint

-- 10. ENABLE + FORCE ROW LEVEL SECURITY em TODAS as 9 novas tabelas
ALTER TABLE public.source_organizations ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.source_organizations FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.source_organization_specialties ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.source_organization_specialties FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.clinical_claims ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.clinical_claims FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.claim_source_links ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.claim_source_links FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.brazilian_applicability_assessments ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.brazilian_applicability_assessments FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.rename_entries ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.rename_entries FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.guideline_algorithms ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.guideline_algorithms FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.source_verification_logs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.source_verification_logs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.scientific_monitoring_events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE public.scientific_monitoring_events FORCE ROW LEVEL SECURITY;--> statement-breakpoint

-- 11. Politicas RLS explicitamente escopadas (TO clinbase_app / TO CURRENT_USER apenas para seed estrutural)

-- source_organizations & source_organization_specialties
CREATE POLICY source_organizations_select_policy
  ON public.source_organizations
  FOR SELECT
  TO clinbase_app
  USING (
    (public.current_actor_role() IN ('anon', 'reader') AND is_active = true)
    OR public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
  );--> statement-breakpoint

CREATE POLICY source_organizations_write_editorial
  ON public.source_organizations
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY source_organizations_insert_editor
  ON public.source_organizations
  FOR INSERT
  TO clinbase_app
  WITH CHECK (public.current_actor_role() = 'editor');--> statement-breakpoint

CREATE POLICY source_organizations_migrator_seed
  ON public.source_organizations
  FOR ALL
  TO CURRENT_USER
  USING (pg_catalog.current_setting('app.migration_seed', true) = 'scientific_catalog')
  WITH CHECK (pg_catalog.current_setting('app.migration_seed', true) = 'scientific_catalog');--> statement-breakpoint

CREATE POLICY source_org_specialties_select_policy
  ON public.source_organization_specialties
  FOR SELECT
  TO clinbase_app
  USING (public.current_actor_role() IN ('anon', 'reader', 'editor', 'clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY source_org_specialties_write_editorial
  ON public.source_organization_specialties
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY source_org_specialties_migrator_seed
  ON public.source_organization_specialties
  FOR ALL
  TO CURRENT_USER
  USING (pg_catalog.current_setting('app.migration_seed', true) = 'scientific_catalog')
  WITH CHECK (pg_catalog.current_setting('app.migration_seed', true) = 'scientific_catalog');--> statement-breakpoint

-- clinical_claims (mesmo modelo de protecao editorial de disease_sections: editor so manipula rascunhos)
CREATE POLICY clinical_claims_select_policy
  ON public.clinical_claims
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = clinical_claims.disease_id
        AND d.published_version_id IS NOT NULL
        AND d.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
        )
    )
  );--> statement-breakpoint

CREATE POLICY clinical_claims_write_publishers
  ON public.clinical_claims
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY clinical_claims_write_editor_drafts_only
  ON public.clinical_claims
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = clinical_claims.disease_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = clinical_claims.disease_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  );--> statement-breakpoint

-- claim_source_links
CREATE POLICY claim_source_links_select_policy
  ON public.claim_source_links
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.clinical_claims c
      JOIN public.diseases d ON d.id = c.disease_id
      WHERE c.id = claim_source_links.claim_id
        AND d.published_version_id IS NOT NULL
        AND d.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
        )
    )
  );--> statement-breakpoint

CREATE POLICY claim_source_links_write_publishers
  ON public.claim_source_links
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY claim_source_links_write_editor_drafts_only
  ON public.claim_source_links
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1
      FROM public.clinical_claims c
      JOIN public.diseases d ON d.id = c.disease_id
      WHERE c.id = claim_source_links.claim_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND EXISTS (
      SELECT 1
      FROM public.clinical_claims c
      JOIN public.diseases d ON d.id = c.disease_id
      WHERE c.id = claim_source_links.claim_id
        AND d.published_version_id IS NULL
        AND d.editorial_status IN ('draft', 'in_review')
    )
  );--> statement-breakpoint

-- brazilian_applicability_assessments
CREATE POLICY br_applicability_select_policy
  ON public.brazilian_applicability_assessments
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.diseases d
      WHERE d.id = brazilian_applicability_assessments.disease_id
        AND d.published_version_id IS NOT NULL
        AND d.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.clinical_claims c
      JOIN public.diseases d ON d.id = c.disease_id
      WHERE c.id = brazilian_applicability_assessments.claim_id
        AND d.published_version_id IS NOT NULL
        AND d.is_demo_placeholder = false
        AND (
          public.current_actor_role() = 'reader'
          OR (public.current_actor_role() = 'anon' AND d.visibility = 'public_selected')
        )
    )
  );--> statement-breakpoint

CREATE POLICY br_applicability_write_publishers
  ON public.brazilian_applicability_assessments
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY br_applicability_write_editor_drafts_only
  ON public.brazilian_applicability_assessments
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND (
      (disease_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.diseases d
        WHERE d.id = brazilian_applicability_assessments.disease_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (claim_id IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.clinical_claims c
        JOIN public.diseases d ON d.id = c.disease_id
        WHERE c.id = brazilian_applicability_assessments.claim_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
    )
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND (
      (disease_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.diseases d
        WHERE d.id = brazilian_applicability_assessments.disease_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
      OR (claim_id IS NOT NULL AND EXISTS (
        SELECT 1
        FROM public.clinical_claims c
        JOIN public.diseases d ON d.id = c.disease_id
        WHERE c.id = brazilian_applicability_assessments.claim_id
          AND d.published_version_id IS NULL
          AND d.editorial_status IN ('draft', 'in_review')
      ))
    )
  );--> statement-breakpoint

-- rename_entries (leitura publica apenas para entradas verificadas; escrita restrita a revisores/admin)
CREATE POLICY rename_entries_select_policy
  ON public.rename_entries
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      public.current_actor_role() IN ('anon', 'reader')
      AND verification_status = 'verified'
    )
  );--> statement-breakpoint

CREATE POLICY rename_entries_write_publishers
  ON public.rename_entries
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY rename_entries_insert_editor
  ON public.rename_entries
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND verification_status = 'pending_verification'
  );--> statement-breakpoint

-- guideline_algorithms (leitura publica apenas quando clinicamente revisado; editor cria apenas nao revisado)
CREATE POLICY guideline_algorithms_select_policy
  ON public.guideline_algorithms
  FOR SELECT
  TO clinbase_app
  USING (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    OR (
      public.current_actor_role() IN ('anon', 'reader')
      AND is_clinically_reviewed = true
    )
  );--> statement-breakpoint

CREATE POLICY guideline_algorithms_write_publishers
  ON public.guideline_algorithms
  FOR ALL
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY guideline_algorithms_write_editor_unreviewed
  ON public.guideline_algorithms
  FOR ALL
  TO clinbase_app
  USING (
    public.current_actor_role() = 'editor'
    AND is_clinically_reviewed = false
  )
  WITH CHECK (
    public.current_actor_role() = 'editor'
    AND is_clinically_reviewed = false
    AND reviewed_by IS NULL
  );--> statement-breakpoint

-- source_verification_logs (append-only; leitura publica para transparencia documental; insert autenticado editorial)
CREATE POLICY source_verification_logs_select_policy
  ON public.source_verification_logs
  FOR SELECT
  TO clinbase_app
  USING (public.current_actor_role() IN ('anon', 'reader', 'editor', 'clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY source_verification_logs_insert_editorial
  ON public.source_verification_logs
  FOR INSERT
  TO clinbase_app
  WITH CHECK (
    public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin')
    AND (verified_by IS NULL OR verified_by = public.current_actor_id())
  );--> statement-breakpoint

CREATE POLICY source_verification_logs_migrator_seed
  ON public.source_verification_logs
  FOR INSERT
  TO CURRENT_USER
  WITH CHECK (pg_catalog.current_setting('app.migration_seed', true) = 'scientific_catalog');--> statement-breakpoint

-- scientific_monitoring_events (restrito ao nucleo editorial; apenas revisores/admin resolvem/fecham alertas)
CREATE POLICY scientific_monitoring_select_editorial
  ON public.scientific_monitoring_events
  FOR SELECT
  TO clinbase_app
  USING (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY scientific_monitoring_insert_editorial
  ON public.scientific_monitoring_events
  FOR INSERT
  TO clinbase_app
  WITH CHECK (public.current_actor_role() IN ('editor', 'clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY scientific_monitoring_write_publishers
  ON public.scientific_monitoring_events
  FOR UPDATE
  TO clinbase_app
  USING (public.current_actor_role() IN ('clinical_reviewer', 'admin'))
  WITH CHECK (public.current_actor_role() IN ('clinical_reviewer', 'admin'));--> statement-breakpoint

CREATE POLICY scientific_monitoring_delete_admin
  ON public.scientific_monitoring_events
  FOR DELETE
  TO clinbase_app
  USING (public.current_actor_role() = 'admin');
