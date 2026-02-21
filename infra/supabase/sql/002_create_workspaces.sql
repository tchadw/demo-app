-- ---------------------------------------------------------------------------
-- 002_create_workspaces.sql
-- Creates the public.workspaces table — one row per client business.
--
-- In single-workspace-per-DB mode there will be exactly one row, but we
-- model it as a real table (with UUID PK) so expanding to multi-workspace
-- or org/team hierarchies later requires zero schema changes.
--
-- Depends on: 001 (for public.set_updated_at trigger function)
-- Safe to re-run: uses IF NOT EXISTS throughout.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.workspaces (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL,
    slug        TEXT NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supabase Data API hardening: deny-all posture.
-- Django is the sole gatekeeper — no direct PostgREST access.
ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workspaces FORCE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.workspaces FROM anon, authenticated;

-- Auto-update updated_at (reuses function from 001)
DROP TRIGGER IF EXISTS workspaces_set_updated_at ON public.workspaces;
CREATE TRIGGER workspaces_set_updated_at
    BEFORE UPDATE ON public.workspaces
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_workspaces_slug ON public.workspaces (slug);

COMMENT ON TABLE public.workspaces IS
    'Business / workspace record. One row per client in single-tenant mode.';
