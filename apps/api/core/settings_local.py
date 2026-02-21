"""
Local development Django settings.

Inherits everything from the main settings, then overrides the database to
point at the Docker Postgres container (see ``docker-compose.yml``).

Usage:
    DJANGO_SETTINGS_MODULE=core.settings_local python manage.py runserver
    — or —
    make api  (Makefile sets the env var automatically)
"""

import os

# ruff: noqa: F401, F403 — wildcard import is intentional for settings overlay
from core.settings import *  # noqa: F403

# ---------------------------------------------------------------------------
# Database — local Docker Postgres (matches test DB host, separate DB name)
# ---------------------------------------------------------------------------
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("LOCAL_DB_NAME", "app_dev"),
        "USER": os.environ.get("LOCAL_DB_USER", "postgres"),
        "PASSWORD": os.environ.get("LOCAL_DB_PASSWORD", "postgres"),
        "HOST": os.environ.get("LOCAL_DB_HOST", "localhost"),
        "PORT": os.environ.get("LOCAL_DB_PORT", "5433"),
    }
}

# ---------------------------------------------------------------------------
# Re-enable migrations for the local database.
# The base settings disable migrations when .env has a Supabase DB_HOST
# (via MIGRATION_MODULES).  The local DB needs them to create tables.
# ---------------------------------------------------------------------------
MIGRATION_MODULES = {}
