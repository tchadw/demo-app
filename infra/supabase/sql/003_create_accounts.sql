-- ---------------------------------------------------------------------------
-- 003_create_accounts.sql
-- Replaces the old public.profiles table with public.accounts.
--
-- An account is the app-level representation of a Supabase auth.users row.
-- It supports two account types:
--   - staff    — internal users with a required staff_role
--   - customer — end-user customers with a membership_tier
--
-- The PK is auth.users.id so there is a 1-to-1 mapping.
--
-- Depends on: 001 (set_updated_at), 002 (workspaces)
-- Safe to re-run: uses IF NOT EXISTS, IF EXISTS, ON CONFLICT throughout.
-- Works on fresh DBs (no profiles table) and upgrades (profiles exists).
-- ---------------------------------------------------------------------------

-- 1. Create the accounts table ------------------------------------------------

CREATE TABLE IF NOT EXISTS public.accounts (
    id                  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    workspace_id        UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    email               TEXT,
    account_type        TEXT NOT NULL DEFAULT 'staff'
                            CHECK (account_type IN ('staff', 'customer')),
    staff_role          TEXT CHECK (staff_role IN ('owner', 'admin', 'staff')),
    membership_tier     TEXT CHECK (membership_tier IN ('free', 'premium')),
    premium_expires_at  TIMESTAMPTZ,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Supabase Data API hardening: deny-all posture.
-- Django is the sole gatekeeper — no direct PostgREST access.
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts FORCE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.accounts FROM anon, authenticated;

-- 2. Named constraints (idempotent via DROP IF EXISTS + ADD) ------------------

ALTER TABLE public.accounts DROP CONSTRAINT IF EXISTS chk_staff_role_required;
ALTER TABLE public.accounts
    ADD CONSTRAINT chk_staff_role_required
    CHECK (
        (account_type = 'staff'    AND staff_role IS NOT NULL)
        OR
        (account_type = 'customer' AND staff_role IS NULL)
    );

ALTER TABLE public.accounts DROP CONSTRAINT IF EXISTS chk_membership_tier_required;
ALTER TABLE public.accounts
    ADD CONSTRAINT chk_membership_tier_required
    CHECK (
        (account_type = 'customer' AND membership_tier IS NOT NULL)
        OR
        (account_type = 'staff'    AND membership_tier IS NULL)
    );

-- 3. Indexes ------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_accounts_workspace
    ON public.accounts (workspace_id);

CREATE INDEX IF NOT EXISTS idx_accounts_type
    ON public.accounts (account_type);

CREATE INDEX IF NOT EXISTS idx_accounts_staff_role
    ON public.accounts (staff_role)
    WHERE staff_role IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_accounts_membership_tier
    ON public.accounts (membership_tier)
    WHERE membership_tier IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_accounts_is_active
    ON public.accounts (is_active)
    WHERE is_active = TRUE;

-- 4. Auto-update updated_at --------------------------------------------------

DROP TRIGGER IF EXISTS accounts_set_updated_at ON public.accounts;
CREATE TRIGGER accounts_set_updated_at
    BEFORE UPDATE ON public.accounts
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 5. Migrate data from profiles (if the table exists) ------------------------
--    On a FRESH install profiles won't exist — this block is skipped entirely.
--    On an UPGRADE it copies rows into accounts as staff/owner, then drops
--    the old table.  Safe to re-run: ON CONFLICT DO NOTHING + IF EXISTS.

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'profiles'
    ) THEN
        -- Ensure at least one workspace exists for the data migration
        INSERT INTO public.workspaces (name, slug)
        SELECT 'Default Workspace', 'default'
        WHERE NOT EXISTS (SELECT 1 FROM public.workspaces LIMIT 1);

        INSERT INTO public.accounts
            (id, workspace_id, email, account_type, staff_role, is_active)
        SELECT
            p.id,
            (SELECT w.id FROM public.workspaces w LIMIT 1),
            NULLIF(p.email, ''),
            'staff',
            'owner',
            TRUE
        FROM public.profiles p
        ON CONFLICT (id) DO NOTHING;

        -- Drop the legacy table now that data is migrated
        DROP TABLE IF EXISTS public.profiles CASCADE;
    END IF;
END;
$$;

COMMENT ON TABLE public.accounts IS
    'App-level user record (1-to-1 with auth.users). Supports staff and customer account types.';
