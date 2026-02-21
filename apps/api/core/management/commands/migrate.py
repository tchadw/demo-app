"""
Safety guard: override Django's built-in ``migrate`` command to block
execution when the target database looks like the Supabase production DB.

The check inspects the ``HOST`` value of the ``default`` database. If it
contains ``supabase`` (case-insensitive), the command is aborted with a
clear error message.

Bypass (emergency only):
    ALLOW_SUPABASE_MIGRATE=true python manage.py migrate

See docs/DB_STRATEGY.md for the full rationale.
"""

import os

from django.conf import settings
from django.core.management.commands.migrate import (
    Command as DjangoMigrateCommand,
)


class Command(DjangoMigrateCommand):
    help = DjangoMigrateCommand.help  # preserve original help text

    def handle(self, *args, **options):  # type: ignore[override]
        db_alias = options.get("database", "default")
        db_host = (
            settings.DATABASES.get(db_alias, {}).get("HOST", "") or ""
        )

        is_supabase = "supabase" in db_host.lower()
        bypass = os.environ.get("ALLOW_SUPABASE_MIGRATE", "").lower() in (
            "true",
            "1",
            "yes",
        )

        if is_supabase and not bypass:
            self.stderr.write(
                self.style.ERROR(
                    "\n"
                    "BLOCKED: You are attempting to run Django migrations "
                    "against a Supabase-hosted database.\n"
                    "\n"
                    f"  DB host: {db_host}\n"
                    "\n"
                    "This will create unwanted tables (auth_user, "
                    "django_migrations, etc.) in the\n"
                    "public schema, exposing them via the PostgREST API.\n"
                    "\n"
                    "What to do instead:\n"
                    "  1. Create a SQL migration in infra/supabase/sql/\n"
                    "  2. Apply it via the Supabase Dashboard, CLI, or "
                    "MCP.\n"
                    "  3. Update the Django model with managed = False.\n"
                    "\n"
                    "See docs/DB_STRATEGY.md for details.\n"
                    "\n"
                    "To bypass this guard (emergency only), set:\n"
                    "  ALLOW_SUPABASE_MIGRATE=true python manage.py "
                    "migrate\n"
                )
            )
            raise SystemExit(1)

        super().handle(*args, **options)
