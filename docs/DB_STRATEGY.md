# Database Strategy

## Overview

This project uses **two separate database concerns**:

| Concern | System | Where |
|---|---|---|
| **User authentication** | Supabase Auth | `auth.users` (managed by Supabase) |
| **Application data** | Django ORM (reads/writes) | `public.workspaces`, `public.accounts`, `public.audit_logs`, future app tables |
| **Schema creation** | Supabase SQL migrations | `infra/supabase/sql/*.sql` |

Supabase Postgres is the **single production database**. Django connects to it at
runtime to read/write application data, but Django does **not** own the schema.

## Domain model

```
┌─────────────┐       ┌─────────────┐       ┌──────────────┐
│  workspaces │──1:N──│  accounts   │──1:N──│  audit_logs  │
│  (business) │       │ (staff/cust)│       │ (immutable)  │
└─────────────┘       └─────────────┘       └──────────────┘
                            │
                       FK to auth.users
```

- **workspaces** — one row per client business (single-tenant by default,
  multi-workspace ready via `workspace_id` FK).
- **accounts** — every Supabase auth user has a corresponding account.
  `account_type` is either `staff` or `customer`.
  - Staff accounts have a required `staff_role` (`owner`/`admin`/`staff`).
  - Customer accounts have a required `membership_tier` (`free`/`premium`).
- **audit_logs** — immutable log of privileged actions for compliance.

## Source of truth for production schema

Production schema changes are made exclusively through **numbered SQL migration
files** in:

```
infra/supabase/sql/
├── 001_create_profiles.sql        ← original (superseded by 003)
├── 002_create_workspaces.sql      ← workspace table
├── 003_create_accounts.sql        ← accounts (replaces profiles) + data migration
├── 004_create_audit_logs.sql      ← audit trail
└── ...
```

These files are applied to the Supabase project via the Supabase Dashboard SQL
Editor, the Supabase CLI (`supabase db push`), or the Supabase MCP tooling.

**Important:** Migrations 001-004 must be applied in order. Migration 003
migrates data from the old `profiles` table into `accounts` and then drops
`profiles`.

## Django's role

Django is used **only** for:

1. **Runtime ORM access** — reading and writing rows in tables that already exist.
2. **Local/test database** — `manage.py migrate` may be run against a local
   SQLite or local Postgres for development and testing.

Django models that map to Supabase-managed tables use `managed = False` in their
`Meta` class (see `users/models.py`). This tells Django "the table already
exists; don't try to CREATE or ALTER it."

The Django migration (`users/migrations/0001_initial.py`) uses `managed = True`
so that `manage.py migrate` creates the tables in the local/test database.

## Supabase Data API hardening (RLS + grant revocation)

All business tables in `public` have **RLS forced** and **anon/authenticated
privileges revoked** by default. This means:

- The Supabase Data API (PostgREST) cannot read or write these tables, even
  with a valid JWT. Queries via `supabase.from('workspaces').select()` etc.
  will return zero rows / permission errors.
- **Django is the sole gatekeeper** for business data. It connects to Postgres
  with the `postgres` role (or a dedicated service role), which bypasses RLS.
- The Supabase Security Advisor will show **INFO `rls_enabled_no_policy`** for
  these tables — this is expected and intentional (deny-all posture).

The hardening is applied in each migration file immediately after `CREATE TABLE`:

```sql
ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.<table> FORCE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.<table> FROM anon, authenticated;
```

**If you later need client-side (PostgREST) access** for a specific table,
add explicit RLS policies intentionally and grant only the minimum required
privileges. Do not remove the `FORCE ROW LEVEL SECURITY` — it ensures the
table owner also respects policies, preventing accidental leaks.

## Rules

### NEVER run `manage.py migrate` against the Supabase production database

Running Django migrations against Supabase will create unwanted tables
(`auth_user`, `django_migrations`, etc.) in the `public` schema. These tables:

- Are exposed to the PostgREST API by default (security risk).
- Contain sensitive columns (e.g., password hashes).
- Have nothing to do with our application logic.

A safety guard in `core/management/commands/migrate.py` will **block** the
`migrate` command when the database host contains `supabase` in its name. To
bypass in an emergency, set `ALLOW_SUPABASE_MIGRATE=true`.

### Adding a new table (e.g., `products`)

1. **Create a Supabase SQL migration:**

   ```
   infra/supabase/sql/005_create_products.sql
   ```

2. **Apply it** to the Supabase project (Dashboard, CLI, or MCP).

3. **Create a Django model** with `managed = False`:

   ```python
   class Product(models.Model):
       id = models.UUIDField(primary_key=True, ...)
       workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE)
       name = models.CharField(max_length=255)
       # ...

       class Meta:
           db_table = "products"
           managed = False
   ```

4. **Add the model to the Django migration** (`0001_initial.py` or a new
   migration) with `managed = True` for the test database.

5. **Write tests** using Django's test framework against the local DB.

### Altering an existing table

1. Create a new numbered SQL migration (e.g., `006_add_price_to_products.sql`).
2. Apply it to Supabase.
3. Update the Django model to match.

## What happened with `auth_user`

Django's `contrib.auth` app was in `INSTALLED_APPS`, and at some point
`manage.py migrate` was run against the Supabase database. This created 8
Django-internal tables (`auth_user`, `auth_group`, `django_migrations`, etc.)
in the `public` schema, fully exposed to the PostgREST API with no RLS.

These tables have been:

1. **Locked down** — all privileges revoked from `anon`/`authenticated`, RLS
   enabled with deny-all (no policies).
2. **Renamed** — appended `_old` suffix for quarantine.
3. **Scheduled for removal** — safe to `DROP` once confirmed no breakage.

The safety guard described above prevents this from happening again.
