# Local Development

## Architecture

```
┌──────────────┐     ┌────────────────────────┐
│  Expo app    │────>│  Django API            │
│  (port 8081) │     │  (port 8000)           │
└──────────────┘     │  settings_local.py     │
                     └───────────┬────────────┘
                                 │
                     ┌───────────▼────────────┐
                     │  Docker Postgres       │
                     │  localhost:5433        │
                     │  DB: app_dev           │
                     └────────────────────────┘
```

Local dev runs Django against a **Docker Postgres** container on
`localhost:5433`, completely separate from Supabase production. This gives
you a real Postgres instance that matches production behavior (constraints,
triggers, JSON, etc.) without touching production data.

## Prerequisites

- Docker Desktop (or Docker Engine + Compose plugin)
- Python 3.10+ with the API virtualenv set up (`apps/api/.venv/`)
- Node.js 18+ for the Expo app

## Quick start

```bash
# One-time setup: starts Docker Postgres, runs migrations, checks schema
make setup-dev

# Then in separate terminals:
make api        # Django on 0.0.0.0:8000
make app        # Expo dev server
```

## How it works

### Three Django settings files

| File | Used by | Database | Migrations |
|---|---|---|---|
| `settings.py` | Production / Supabase | `DB_HOST` from `.env` | Disabled for Supabase hosts |
| `settings_local.py` | `make api`, `make migrate` | Docker Postgres `localhost:5433` | Enabled |
| `settings_test.py` | `make test-api` (pytest) | Docker Postgres `localhost:5433` | Enabled |

- `settings_local.py` and `settings_test.py` both use the same Docker Postgres
  container. Tests create an ephemeral `test_app_dev` database automatically.
- The Supabase migration guard in `settings.py` is never triggered for local
  dev because the host is `localhost`, not `*.supabase.co`.

### Docker Compose

The `docker-compose.yml` at the repo root runs:

- **postgres** — `postgres:16-alpine` on port `5433`
  - Database: `app_dev`
  - User: `postgres` / Password: `postgres`
  - Data persisted in a named `pgdata` volume (survives `docker compose down`)

### Make targets

| Target | What it does |
|---|---|
| `make setup-dev` | `docker compose up`, wait for Postgres, `migrate`, `check-schema` |
| `make api` | Start Django with `settings_local.py` |
| `make migrate` | Run Django migrations against Docker Postgres |
| `make reset-dev-db` | Drop + recreate Docker Postgres volume (destroys all local data) |
| `make test-api` | Run pytest (uses `settings_test.py`, creates `test_app_dev` DB) |

## Supabase auth vs. local database

Supabase Auth identity is **independent** from which database Django uses.
When you sign in via the Expo app, Supabase issues a JWT. Django validates
that JWT against Supabase's `/auth/v1/user` endpoint regardless of whether
Django is connected to the production Supabase DB or the local Docker Postgres.

The difference is where the **account row** lives:

| Scenario | Auth (JWT) | Account row |
|---|---|---|
| Production (`settings.py`) | Supabase Auth | Supabase Postgres |
| Local dev (`settings_local.py`) | Supabase Auth | Docker Postgres |

On local dev, the first authenticated request auto-creates an account in
the local DB. You can also pre-seed it explicitly:

### Confirming which database you're hitting

```bash
curl http://localhost:8000/api/health
```

```json
{
  "ok": true,
  "template_version": "2026.02.15",
  "db_host": "localhost",
  "db_name": "app_dev",
  "db_is_local": true
}
```

If `db_is_local` is `true`, you're on Docker Postgres. If it shows a
`*.supabase.co` host, you're on production — check your settings module.

### Seeding your Supabase user into the local DB

If you want to pre-populate the local DB with your Supabase auth user
(instead of waiting for the first authenticated request):

```bash
# Find your auth user UUID in Supabase Dashboard -> Authentication -> Users
make seed-dev ACCOUNT_ID=<your-uuid> EMAIL=you@example.com

# Optionally set a different role (default is owner)
make seed-dev ACCOUNT_ID=<your-uuid> EMAIL=you@example.com ROLE=admin
```

The command refuses to run against non-local databases. It creates a default
workspace if one doesn't exist, then creates or updates the account.

## Resetting the local database

If you need a clean slate:

```bash
make reset-dev-db
```

This stops the container, removes the volume, recreates it, and re-runs
migrations. All local data is lost.

## Connecting to the local database

```bash
# Via Docker
docker compose exec postgres psql -U postgres -d app_dev

# Via local psql (if installed)
psql -h localhost -p 5433 -U postgres -d app_dev
```

## Troubleshooting

### "connection refused" on port 5433

Docker Postgres isn't running. Start it:

```bash
docker compose up -d
```

### Migrations fail with "relation does not exist"

The local DB is empty or stale. Run migrations:

```bash
make migrate
```

Or reset entirely:

```bash
make reset-dev-db
```

### Tests fail with "relation does not exist"

Same as above — the Docker Postgres must be running for tests. pytest-django
creates and destroys its own `test_app_dev` database, but it needs the
container to be up.

```bash
docker compose up -d
make test-api
```
