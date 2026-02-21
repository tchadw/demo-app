"""
Test-specific Django settings.

Inherits everything from the main settings, then overrides what is needed
to run tests offline, fast, and deterministically.

Expects the Docker Postgres from ``docker-compose.yml`` on localhost:5433.
pytest-django will create a ``test_app_dev`` database automatically.
"""

import os

# ruff: noqa: F401, F403 — wildcard import is intentional for settings overlay
from core.settings import *  # noqa: F403

# ---------------------------------------------------------------------------
# Database — Docker Postgres (same host as local dev, pytest creates test DB)
# ---------------------------------------------------------------------------
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_TEST_DB", "app_dev"),
        "USER": os.environ.get("POSTGRES_TEST_USER", "postgres"),
        "PASSWORD": os.environ.get("POSTGRES_TEST_PASSWORD", "postgres"),
        "HOST": os.environ.get("POSTGRES_TEST_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_TEST_PORT", "5433"),
    }
}

# ---------------------------------------------------------------------------
# Re-enable migrations for the test database.
# The base settings disable migrations when connected to Supabase (via
# MIGRATION_MODULES), but the test DB needs them to create tables.
# ---------------------------------------------------------------------------
MIGRATION_MODULES = {}

# ---------------------------------------------------------------------------
# Supabase — dummy values (all real calls are mocked in tests)
# ---------------------------------------------------------------------------
SUPABASE_URL = "https://test-project.supabase.co"
SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key"

# ---------------------------------------------------------------------------
# Speed up password hashing if auth models are ever used
# ---------------------------------------------------------------------------
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]
