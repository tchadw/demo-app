# Starter Kit — Expo + Django + Supabase

A production-ready monorepo template for building mobile and web apps with
**Expo (React Native)**, a **Django REST API**, and **Supabase** for auth and
Postgres hosting.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Mobile / Web | Expo SDK 54, React Native 0.81, React 19, TypeScript |
| API | Django 5, Django REST Framework, Gunicorn |
| Auth | Supabase Auth (email OTP + Google OAuth) |
| Database | Supabase Postgres (production), Docker Postgres (local dev) |
| Testing | Jest + React Testing Library (app), pytest (API) |

## Project Structure

```
├── apps/
│   ├── app/          # Expo app (React Native + expo-router)
│   └── api/          # Django REST API
├── infra/
│   └── supabase/sql/ # SQL migrations (source of truth)
├── modules/          # Business-specific feature modules
├── scripts/          # Bootstrap and schema-check scripts
├── docs/             # Architecture and workflow guides
├── Makefile          # Developer workflow commands
└── docker-compose.yml
```

## Quick Start

### 1. Create your project

```bash
# Clone the template
git clone <template-url> my-project
cd my-project
rm -rf .git && git init

# Run the interactive bootstrapper
make init
```

`make init` prompts for your app name, URL scheme, and bundle identifiers,
then rewrites config files and copies `.env.example` files.

### 2. Set up Supabase

1. Create a project at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Fill in credentials in `apps/api/.env` and `apps/app/.env.local`.
3. Apply SQL migrations in order:

```bash
make supabase-migrate
```

### 3. Start developing

```bash
# One-time setup: starts Docker Postgres, runs migrations, checks schema
make setup-dev

# In separate terminals:
make api        # Django on port 8000
make app        # Expo dev server
```

### 4. Connect to EAS (optional)

```bash
cd apps/app
npx eas init
```

## Key Commands

| Command | Description |
|---------|-------------|
| `make init` | Bootstrap a new project from this template |
| `make setup-dev` | First-time local setup (Docker, migrations, schema check) |
| `make api` | Run Django dev server |
| `make app` | Start Expo dev server |
| `make test` | Run all tests (Django + Expo) |
| `make check-schema` | Verify SQL/Django/model consistency |
| `make supabase-migrate` | Show SQL migration files and instructions |
| `make help` | Show all available targets |

## Documentation

- **[Template Checklist](docs/TEMPLATE_CHECKLIST.md)** — Step-by-step guide for setting up a new project
- **[Local Development](docs/LOCAL_DEV.md)** — Architecture, Docker Postgres, seeding, troubleshooting
- **[Database Strategy](docs/DB_STRATEGY.md)** — SQL-first migrations, dual-migration approach, RLS policy
- **[Module Convention](modules/README.md)** — How to add business-specific feature modules

## Domain Model

```
┌─────────────┐       ┌─────────────┐       ┌──────────────┐
│  workspaces │──1:N──│  accounts   │──1:N──│  audit_logs  │
│  (business) │       │ (staff/cust)│       │ (immutable)  │
└─────────────┘       └─────────────┘       └──────────────┘
                            │
                       FK to auth.users
```

All business tables FK to `workspaces` for multi-tenant support.
See [Database Strategy](docs/DB_STRATEGY.md) for details.

## License

This project is licensed under the [MIT License](LICENSE).
