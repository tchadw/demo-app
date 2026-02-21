# Template Checklist

How to create a new client project from this starter kit, connect it to
Supabase, and build on top of the canonical domain model.

---

## 1. Create a new repo from the template

**Option A — GitHub "Use this template" button:**

1. Click **Use this template** on the GitHub repo page.
2. Name your new repository (e.g. `acme-rentals`).
3. Clone it locally.

**Option B — Manual clone:**

```bash
git clone <template-url> acme-rentals
cd acme-rentals
rm -rf .git && git init
```

Then run the interactive bootstrap:

```bash
make init
```

This prompts for your app name, URL scheme, and optional bundle identifiers,
then rewrites `apps/app/app.json` and copies `.env.example` files.

---

## 2. Create a Supabase project

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard).
2. Create a new project. Note the:
   - **Project URL** (e.g. `https://abc123.supabase.co`)
   - **Anon key** (public, for the Expo app)
   - **Service role key** (secret, for the Django API)
   - **Database password** and **host** (for direct Postgres access)

3. Fill in credentials:

| File | Keys to set |
|---|---|
| `apps/api/.env` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DB_HOST`, `DB_PASSWORD` |
| `apps/app/.env.local` | `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` |

---

## 3. Apply SQL migrations

Migrations must be applied **in order** to the Supabase project:

```
infra/supabase/sql/
├── 001_create_profiles.sql       # shared trigger function + legacy profiles
├── 002_create_workspaces.sql     # workspace table
├── 003_create_accounts.sql       # accounts (replaces profiles) + data migration
├── 004_create_audit_logs.sql     # audit trail
```

**How to apply:**

```bash
make supabase-migrate              # shows files + instructions
```

Or paste each file into the **Supabase Dashboard → SQL Editor** and run them
in order. On a fresh database, migration 003 will skip the data migration
(no profiles to migrate) and just create the accounts table.

---

## 4. Local development setup

```bash
# Start the test Postgres (for running tests locally)
docker compose up -d

# Migrate local DB + start Django API
make setup-dev

# In another terminal — start Expo
make app
```

Key commands:

| Command | What it does |
|---|---|
| `make api` | Run Django dev server |
| `make app` | Start Expo dev server |
| `make test` | Run all tests (Django + Expo) |
| `make test-api` | Run Django tests only |
| `make check-schema` | Verify SQL/Django/model consistency |
| `make supabase-migrate` | Show SQL migration files + instructions |
| `make supabase-migrate-guide` | Step-by-step guide for applying migrations |
| `make help` | Show all available targets |

---

## 5. Enable Google OAuth (social login)

The template supports Google social login alongside the existing email OTP
flow. Both methods produce a Supabase session that the Django API validates
via the same `Authorization: Bearer <token>` handshake (`/api/me`).

### Step 1: Google Cloud — OAuth consent & credentials

1. Open the [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. **Configure the OAuth consent screen** (External, add scopes `email` and `profile`).
3. **Create an OAuth 2.0 Client ID** (type: Web application).
4. Under **Authorized redirect URIs**, add:
   ```
   https://<your-project-ref>.supabase.co/auth/v1/callback
   ```
5. Note the **Client ID** and **Client Secret**.

### Step 2: Supabase — enable Google provider

1. Go to **Supabase Dashboard → Authentication → Providers → Google**.
2. Toggle **Enable Google** on.
3. Paste the **Client ID** and **Client Secret** from Step 1.
4. Under **Authentication → URL Configuration → Redirect URLs**, add all
   origins/schemes that your app will redirect back to:

   | Environment | Redirect URL |
   |---|---|
   | Web (local dev) | `http://localhost:8081/auth/callback` |
   | Web (production) | `https://<your-domain>/auth/callback` |
   | Native (deep link) | `<scheme>://auth/callback` (e.g. `expotemplatev1://auth/callback`) |

### Step 3: Verify the Expo app scheme

The deep-link scheme is set in `apps/app/app.json` under `expo.scheme`.
After running `make init` it matches your project. Confirm it is present:

```jsonc
{
  "expo": {
    "scheme": "expotemplatev1"   // ← must match the Supabase redirect URL
  }
}
```

### Step 4: Test

- **Web**: run `make app`, open in a browser, tap "Continue with Google".
- **Native (dev build recommended)**: `npx expo run:ios` / `npx expo run:android`.
  Expo Go may not reliably handle custom-scheme redirects for OAuth.
- Check the console for `[OAuth]` log lines to trace the flow:
  `OAuth start → browser open → redirect → session established`.

> No Django changes are needed — the existing `/api/me` endpoint validates
> the Supabase JWT regardless of whether it was issued via OTP or Google.

---

## 6. Adding a new business module

The canonical model provides `workspaces`, `accounts`, and `audit_logs`.
To build a vertical (rentals, store, taxi, etc.) on top of this:

### Security posture

Every business table in `public` **must** include the following hardening
immediately after `CREATE TABLE`:

```sql
ALTER TABLE public.<table> ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.<table> FORCE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.<table> FROM anon, authenticated;
```

This ensures deny-all at the Supabase Data API layer. All data access goes
through Django. If client-side access is needed later, add explicit RLS
policies intentionally.

### Step 1: Design your tables

Every business table should include a `workspace_id` FK for future
multi-tenant support. Example for a rentals module:

```sql
-- infra/supabase/sql/005_create_vehicles.sql

CREATE TABLE IF NOT EXISTS public.vehicles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id    UUID NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    plate_number    TEXT,
    status          TEXT NOT NULL DEFAULT 'available'
                        CHECK (status IN ('available', 'rented', 'maintenance')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS vehicles_set_updated_at ON public.vehicles;
CREATE TRIGGER vehicles_set_updated_at
    BEFORE UPDATE ON public.vehicles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_vehicles_workspace ON public.vehicles (workspace_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_status ON public.vehicles (status);
```

### Step 2: Apply to Supabase

```bash
make supabase-migrate   # shows the new file
# Then paste into Supabase Dashboard SQL Editor
```

### Step 3: Create the Django model

Add to `apps/api/users/models.py` (or create a new Django app):

```python
class Vehicle(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(
        Workspace, on_delete=models.CASCADE,
        related_name="vehicles", db_column="workspace_id",
    )
    name = models.TextField()
    plate_number = models.TextField(null=True, blank=True)
    status = models.CharField(max_length=32, default="available")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "vehicles"
        managed = False
```

### Step 4: Update the Django test migration

Add a `CreateModel` operation to `apps/api/users/migrations/0001_initial.py`
with `managed = True` so the test database gets the table.

### Step 5: Verify consistency

```bash
make check-schema   # should still pass
make test-api       # run tests
```

---

## 7. Adding new tables (general pattern)

This is the same pattern used for every schema change:

| Step | What | Where |
|---|---|---|
| 1 | Write SQL migration | `infra/supabase/sql/NNN_description.sql` |
| 2 | Apply to Supabase | Dashboard SQL Editor or CLI |
| 3 | Add Django model | `apps/api/.../models.py` with `managed = False` |
| 4 | Add to test migration | `0001_initial.py` with `managed = True` |
| 5 | Write serializer + views | `apps/api/.../serializers.py`, `views.py` |
| 6 | Run checks | `make check-schema && make test-api` |

See `docs/DB_STRATEGY.md` for the full rationale behind this dual-migration
approach.

---

## 8. Altering existing tables

1. Write a new SQL file: `infra/supabase/sql/NNN_alter_description.sql`
2. Apply to Supabase.
3. Update the Django model fields to match.
4. Update `0001_initial.py` to match (for test DB).
5. Run `make check-schema && make test-api`.

---

## Domain model reference

```
┌─────────────┐       ┌─────────────┐       ┌──────────────┐
│  workspaces │──1:N──│  accounts   │──1:N──│  audit_logs  │
│  (business) │       │ (staff/cust)│       │ (immutable)  │
└─────────────┘       └─────────────┘       └──────────────┘
                            │
                       FK to auth.users
```

- **workspaces** — one row per client business.
- **accounts** — staff (`owner`/`admin`/`staff`) or customer (`free`/`premium`).
- **audit_logs** — immutable log of privileged actions.

All business tables should FK to `workspaces(id)` for future multi-tenant
support.

---

## 9. Template versioning

The template ships with a `TEMPLATE_VERSION` file at the repo root
(format: `YYYY.MM.DD`). The health endpoint at `GET /api/health` returns:

```json
{
  "ok": true,
  "template_version": "2026.02.15",
  "git_sha": "a1b2c3d"
}
```

- `template_version` — read from `TEMPLATE_VERSION` at startup.
- `env` — included only if `ENVIRONMENT` is set in Django settings.
- `git_sha` — included only when running inside a git repository.

This endpoint requires no authentication and is useful for deploy verification
and monitoring.

When you fork the template, bump `TEMPLATE_VERSION` to track your own release
cadence.

---

## 10. Module convention

Business-specific features (rentals, store, bookings, etc.) live in the
`modules/` directory:

```
modules/<module_name>/
├── sql/     ← Supabase SQL migrations
├── api/     ← Django models, serializers, views
└── app/     ← Expo screens, hooks, components
```

See `modules/README.md` for the full convention, rules, and a worked example.
No modules are implemented yet — this is a structure placeholder for when you
build your first vertical feature.
