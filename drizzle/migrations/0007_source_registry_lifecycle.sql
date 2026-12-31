-- CLINBASE — Migracao 0007: Ciclo de vida do catalogo de fontes (guidelines_url e desativacao sem exclusao de historico)
-- Retrocompativel, reversivel, preservando ENABLE + FORCE ROW LEVEL SECURITY e zero SECURITY DEFINER.

ALTER TABLE public.source_organizations
  ADD COLUMN IF NOT EXISTS guidelines_url text;--> statement-breakpoint

ALTER TABLE public.sources
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS sources_is_active_idx
  ON public.sources (is_active);--> statement-breakpoint
