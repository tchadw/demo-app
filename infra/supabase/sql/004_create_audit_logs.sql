-- ---------------------------------------------------------------------------
-- 004_create_audit_logs.sql
-- Creates the public.audit_logs table for tracking privileged actions.
--
-- Every significant action (role change, tier upgrade, account
-- deactivation, etc.) is recorded here for compliance and debugging.
--
-- Depends on: 002 (workspaces), 003 (accounts)
-- Safe to re-run: uses IF NOT EXISTS throughout.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.audit_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id        UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    actor_account_id    UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
    action              TEXT NOT NULL,
    entity_type         TEXT NOT NULL,
    entity_id           TEXT NOT NULL,
    metadata            JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supabase Data API hardening: deny-all posture.
-- Django is the sole gatekeeper — no direct PostgREST access.
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.audit_logs FROM anon, authenticated;

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_audit_logs_workspace
    ON public.audit_logs (workspace_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
    ON public.audit_logs (actor_account_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
    ON public.audit_logs (entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
    ON public.audit_logs (created_at DESC);

COMMENT ON TABLE public.audit_logs IS
    'Immutable audit trail for privileged actions (role changes, tier upgrades, etc.).';
