# ============================================================================
# Makefile — Developer workflow helpers
#
# Philosophy:
#   - Supabase Postgres is the production database.
#   - Schema changes are SQL-first: write a numbered .sql file in
#     infra/supabase/sql/, apply it to Supabase, then update the Django
#     model (managed = False) to match.
#   - Django migrations are for LOCAL / TEST databases only.
#   - A safety guard in core/management/commands/migrate.py blocks
#     accidental migrations against Supabase-hosted databases.
#
# Local dev uses Docker Postgres on localhost:5433 (see docker-compose.yml).
# See docs/DB_STRATEGY.md and docs/LOCAL_DEV.md for the full policy.
# ============================================================================

SHELL := /bin/bash

# Paths
API_DIR   := apps/api
APP_DIR   := apps/app
SQL_DIR   := infra/supabase/sql
VENV_BIN  := .venv/bin

# Local dev settings (Docker Postgres, migrations enabled)
LOCAL_SETTINGS := DJANGO_SETTINGS_MODULE=core.settings_local

# ── Quick Start ────────────────────────────────────────────────────────────

.PHONY: setup-dev
setup-dev: ## First-time local setup: docker up, wait for DB, migrate, check schema
	@echo ""
	@echo "Setting up local development environment..."
	@echo ""
	@echo "Starting Docker Postgres..."
	@docker compose up -d
	@echo ""
	@echo "Waiting for Postgres to be ready..."
	@for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do \
		if docker compose exec -T postgres pg_isready -U postgres >/dev/null 2>&1; then \
			echo "  Postgres is ready."; \
			break; \
		fi; \
		if [ "$$i" = "15" ]; then \
			echo "  ERROR: Postgres did not become ready in time."; \
			echo "  Check: docker compose logs postgres"; \
			exit 1; \
		fi; \
		echo "  Waiting... ($$i)"; \
		sleep 1; \
	done
	@echo ""
	@echo "Running local Django migrations..."
	cd $(API_DIR) && $(LOCAL_SETTINGS) $(VENV_BIN)/python manage.py migrate
	@echo ""
	@$(MAKE) --no-print-directory check-schema
	@echo ""
	@echo "Local dev environment is ready!"
	@echo ""
	@echo "  make api    — start Django dev server"
	@echo "  make app    — start Expo dev server"
	@echo "  make test   — run all tests"
	@echo ""

.PHONY: init
init: ## Bootstrap a new project from this template (interactive)
	@bash scripts/init.sh

# ── Django API ─────────────────────────────────────────────────────────────

.PHONY: api
api: ## Run Django dev server against local Docker Postgres
	cd $(API_DIR) && $(LOCAL_SETTINGS) $(VENV_BIN)/python manage.py runserver 0.0.0.0:8000

.PHONY: migrate
migrate: ## Run Django migrations against local Docker Postgres
	@echo ""
	@echo "  Reminder: For PRODUCTION schema changes, use 'make supabase-migrate'."
	@echo "  This command targets your LOCAL Docker Postgres only."
	@echo ""
	cd $(API_DIR) && $(LOCAL_SETTINGS) $(VENV_BIN)/python manage.py migrate

# ── Expo App ───────────────────────────────────────────────────────────────

.PHONY: app
app: ## Start the Expo dev server
	cd $(APP_DIR) && npx expo start

.PHONY: app-ios
app-ios: ## Start Expo on iOS simulator
	cd $(APP_DIR) && npx expo start --ios

.PHONY: app-android
app-android: ## Start Expo on Android emulator
	cd $(APP_DIR) && npx expo start --android

.PHONY: app-web
app-web: ## Start Expo for web
	cd $(APP_DIR) && npx expo start --web

# ── Testing ────────────────────────────────────────────────────────────────

.PHONY: test
test: ## Run all tests (Django + Expo)
	@echo ""
	@echo "── Django API tests ──"
	cd $(API_DIR) && $(VENV_BIN)/pytest
	@echo ""
	@echo "── Expo app tests ──"
	cd $(APP_DIR) && npx jest
	@echo ""

.PHONY: test-api
test-api: ## Run Django API tests only
	cd $(API_DIR) && $(VENV_BIN)/pytest

.PHONY: test-app
test-app: ## Run Expo app tests only
	cd $(APP_DIR) && npx jest

# ── Linting ────────────────────────────────────────────────────────────────

.PHONY: lint
lint: ## Run linters (Expo)
	@echo ""
	@echo "── Expo app lint ──"
	cd $(APP_DIR) && npm run lint
	@echo ""

# ── Local Database ─────────────────────────────────────────────────────────

.PHONY: seed-dev
seed-dev: ## Seed local DB with workspace + account (ACCOUNT_ID=<uuid> EMAIL=<email> ROLE=owner)
	@if [ -z "$(ACCOUNT_ID)" ]; then \
		echo ""; \
		echo "Usage:  make seed-dev ACCOUNT_ID=<uuid> EMAIL=<email> [ROLE=owner|admin|staff]"; \
		echo ""; \
		echo "  ACCOUNT_ID  Your Supabase auth user UUID (required)"; \
		echo "              Find it: Supabase Dashboard -> Authentication -> Users"; \
		echo "  EMAIL       Email address (optional, synced from Supabase on login)"; \
		echo "  ROLE        Staff role: owner, admin, or staff (default: owner)"; \
		echo ""; \
		exit 1; \
	fi
	cd $(API_DIR) && $(LOCAL_SETTINGS) $(VENV_BIN)/python manage.py seed_dev \
		--account-id "$(ACCOUNT_ID)" \
		$(if $(EMAIL),--email "$(EMAIL)") \
		$(if $(ROLE),--staff-role "$(ROLE)")

.PHONY: reset-dev-db
reset-dev-db: ## Drop and recreate the local Docker Postgres (destroys all local data)
	@echo ""
	@echo "This will DESTROY all data in the local Docker Postgres."
	@read -p "Are you sure? [y/N] " confirm; \
	if [ "$$confirm" != "y" ] && [ "$$confirm" != "Y" ]; then \
		echo "Aborted."; \
		exit 0; \
	fi
	@echo ""
	@echo "Stopping containers and removing volume..."
	docker compose down -v
	@echo ""
	@echo "Recreating fresh database..."
	docker compose up -d
	@echo ""
	@echo "Waiting for Postgres to be ready..."
	@for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do \
		if docker compose exec -T postgres pg_isready -U postgres >/dev/null 2>&1; then \
			echo "  Postgres is ready."; \
			break; \
		fi; \
		if [ "$$i" = "15" ]; then \
			echo "  ERROR: Postgres did not become ready in time."; \
			exit 1; \
		fi; \
		echo "  Waiting... ($$i)"; \
		sleep 1; \
	done
	@echo ""
	@echo "Running Django migrations..."
	cd $(API_DIR) && $(LOCAL_SETTINGS) $(VENV_BIN)/python manage.py migrate
	@echo ""
	@echo "Local database has been reset."
	@echo ""

# ── Schema & Migrations ───────────────────────────────────────────────────

.PHONY: check-schema
check-schema: ## Verify SQL migrations, Django models, and Django migration mirror are in sync
	@bash scripts/check_schema_drift.sh

.PHONY: supabase-migrate
supabase-migrate: ## List Supabase SQL migrations + instructions to apply them
	@echo ""
	@echo "╔══════════════════════════════════════════════════════════════╗"
	@echo "║  Supabase SQL Migrations                                    ║"
	@echo "╚══════════════════════════════════════════════════════════════╝"
	@echo ""
	@echo "Source of truth: $(SQL_DIR)/"
	@echo ""
	@echo "SQL migration files (apply in order):"
	@ls -1 $(SQL_DIR)/*.sql 2>/dev/null || echo "  (none found)"
	@echo ""
	@if command -v supabase >/dev/null 2>&1; then \
		echo "Supabase CLI detected. To apply migrations:"; \
		echo "  supabase db push --db-url \$$DATABASE_URL"; \
		echo "  — or —"; \
		echo "  Paste each .sql file into the Supabase Dashboard SQL Editor."; \
	else \
		echo "Supabase CLI not found. To apply migrations:"; \
		echo "  1. Open the Supabase Dashboard -> SQL Editor"; \
		echo "  2. Paste the contents of each .sql file (in order)"; \
		echo "  3. Run them"; \
		echo ""; \
		echo "  Or install the CLI: https://supabase.com/docs/guides/cli"; \
	fi
	@echo ""

.PHONY: supabase-migrate-guide
supabase-migrate-guide: ## Step-by-step guide to apply SQL migrations to Supabase
	@echo ""
	@echo "╔══════════════════════════════════════════════════════════════╗"
	@echo "║  Supabase Migration Guide — Step by Step                    ║"
	@echo "╚══════════════════════════════════════════════════════════════╝"
	@echo ""
	@echo "The following SQL files must be applied IN ORDER to your"
	@echo "Supabase project.  Each file is idempotent (safe to re-run)."
	@echo ""
	@n=1; for f in $$(ls -1 $(SQL_DIR)/*.sql 2>/dev/null | sort); do \
		echo "  $$n. $$(basename $$f)"; \
		n=$$((n + 1)); \
	done
	@echo ""
	@echo "─── Option A: Supabase Dashboard (recommended for first time) ──"
	@echo ""
	@echo "  1. Open https://supabase.com/dashboard → your project → SQL Editor"
	@echo "  2. For EACH file above (in order):"
	@echo "     a. Open the file locally:  $(SQL_DIR)/<filename>"
	@echo "     b. Copy the full contents"
	@echo "     c. Paste into the SQL Editor"
	@echo "     d. Click 'Run'"
	@echo "     e. Verify no errors before proceeding to the next file"
	@echo ""
	@if command -v supabase >/dev/null 2>&1; then \
		echo "─── Option B: Supabase CLI (detected on your system) ────────"; \
		echo ""; \
		echo "  Run each migration file individually:"; \
		echo ""; \
		for f in $$(ls -1 $(SQL_DIR)/*.sql 2>/dev/null | sort); do \
			echo "    supabase db push --db-url \$$DATABASE_URL < $$f"; \
		done; \
		echo ""; \
		echo "  Or apply all at once (concatenated):"; \
		echo "    cat $(SQL_DIR)/*.sql | supabase db push --db-url \$$DATABASE_URL"; \
		echo ""; \
		echo "  NOTE: These are suggestions — this command does NOT execute them."; \
	else \
		echo "─── Option B: Supabase CLI (not detected) ───────────────────"; \
		echo ""; \
		echo "  Install the CLI for command-line migrations:"; \
		echo "    https://supabase.com/docs/guides/cli"; \
	fi
	@echo ""

.PHONY: supabase-diff
supabase-diff: ## Generate a schema diff (requires Supabase CLI)
	@echo ""
	@if command -v supabase >/dev/null 2>&1; then \
		echo "Generating schema diff..."; \
		echo ""; \
		supabase db diff --schema public 2>&1 || true; \
	else \
		echo "Supabase CLI is not installed."; \
		echo ""; \
		echo "To generate a diff between local and remote schemas:"; \
		echo "  1. Install the CLI: https://supabase.com/docs/guides/cli"; \
		echo "  2. Link your project: supabase link --project-ref <ref>"; \
		echo "  3. Run: supabase db diff --schema public"; \
	fi
	@echo ""

# ── Help ───────────────────────────────────────────────────────────────────

.PHONY: help
help: ## Show this help message
	@echo ""
	@echo "Usage:  make <target>"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*##' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*## "}; {printf "  \033[36m%-24s\033[0m %s\n", $$1, $$2}'
	@echo ""

.DEFAULT_GOAL := help
