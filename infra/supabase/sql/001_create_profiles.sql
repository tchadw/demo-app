-- ---------------------------------------------------------------------------
-- 001_create_profiles.sql  (LEGACY — superseded by 003_create_accounts.sql)
--
-- Creates the public.profiles table and the shared set_updated_at() trigger
-- function.  On fresh installs this table will be immediately replaced by
-- migration 003, but the trigger function persists and is reused by all
-- subsequent tables.
--
-- Safe to re-run: uses IF NOT EXISTS / CREATE OR REPLACE throughout.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.profiles (
    id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email       TEXT NOT NULL DEFAULT '',
    role        VARCHAR(32) NOT NULL DEFAULT 'user',
    plan        VARCHAR(32) NOT NULL DEFAULT 'free',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Shared trigger function — used by workspaces, accounts, etc.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = pg_catalog.now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.profiles IS
    'LEGACY — replaced by public.accounts in migration 003.';
