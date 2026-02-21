"""
seed_dev — Seed the local dev database with a workspace and account.

Creates or updates an account in the local database so you can test the
API with your real Supabase auth user.  Refuses to run against production
databases unless explicitly overridden.

Usage:
    # Seed with your Supabase auth user ID (from Supabase Dashboard → Auth)
    make seed-dev ACCOUNT_ID=<uuid> EMAIL=you@example.com

    # Or directly:
    DJANGO_SETTINGS_MODULE=core.settings_local \\
      python manage.py seed_dev --account-id <uuid> --email you@example.com

    # Customize role:
    make seed-dev ACCOUNT_ID=<uuid> EMAIL=you@example.com ROLE=admin
"""

import os

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from users.models import Account, StaffRole, Workspace


class Command(BaseCommand):
    help = "Seed the local dev database with a default workspace and account."

    def add_arguments(self, parser):
        parser.add_argument(
            "--account-id",
            type=str,
            default=None,
            help="UUID of the Supabase auth user (auth.users.id) to create/update.",
        )
        parser.add_argument(
            "--email",
            type=str,
            default=None,
            help="Email address for the account.",
        )
        parser.add_argument(
            "--staff-role",
            type=str,
            choices=["owner", "admin", "staff"],
            default="owner",
            help="Staff role to assign (default: owner).",
        )

    def handle(self, *args, **options):
        self._guard_production()

        workspace = self._ensure_workspace()
        self.stdout.write(f"  Workspace: {workspace.name} (slug={workspace.slug})")

        account_id = options["account_id"]
        email = options["email"]
        staff_role = options["staff_role"]

        if account_id:
            account = self._upsert_account(
                workspace=workspace,
                account_id=account_id,
                email=email,
                staff_role=staff_role,
            )
            self.stdout.write(
                self.style.SUCCESS(
                    f"  Account: {account.email or account.id} "
                    f"(type={account.account_type}, role={account.staff_role})"
                )
            )
        else:
            self.stdout.write(
                "  No --account-id provided. Workspace seeded, but no account created."
            )
            self.stdout.write(
                "  To seed an account, pass --account-id <your-supabase-auth-user-uuid>"
            )

        self.stdout.write("")
        self.stdout.write(self.style.SUCCESS("Dev seed complete."))

    def _guard_production(self):
        """Refuse to run unless we're clearly on a local/dev database."""
        db_host = connection.settings_dict.get("HOST", "")
        is_local = db_host in ("localhost", "127.0.0.1", "::1", "")
        allow_override = os.environ.get("ALLOW_DEV_SEED", "").lower() in (
            "true",
            "1",
            "yes",
        )

        if not is_local and not allow_override:
            raise CommandError(
                f"BLOCKED: seed_dev refuses to run against a non-local database.\n"
                f"\n"
                f"  DB host: {db_host}\n"
                f"\n"
                f"This command is intended for local development only.\n"
                f"Use DJANGO_SETTINGS_MODULE=core.settings_local, or set\n"
                f"ALLOW_DEV_SEED=true to override."
            )

    def _ensure_workspace(self) -> Workspace:
        """Return the default workspace, creating it if needed."""
        workspace, created = Workspace.objects.get_or_create(
            slug="default",
            defaults={"name": "Default Workspace"},
        )
        if created:
            self.stdout.write("  Created default workspace.")
        return workspace

    def _upsert_account(
        self,
        *,
        workspace: Workspace,
        account_id: str,
        email: str | None,
        staff_role: str,
    ) -> Account:
        """Create or update an account for the given auth user ID."""
        try:
            account = Account.objects.get(id=account_id)
            updated_fields: list[str] = []

            if email and account.email != email:
                account.email = email
                updated_fields.append("email")

            if account.staff_role != staff_role:
                account.staff_role = staff_role
                updated_fields.append("staff_role")

            if account.account_type != "staff":
                account.account_type = "staff"
                account.membership_tier = None
                updated_fields.extend(["account_type", "membership_tier"])

            if not account.is_active:
                account.is_active = True
                updated_fields.append("is_active")

            if account.workspace_id != workspace.id:
                account.workspace = workspace
                updated_fields.append("workspace_id")

            if updated_fields:
                account.save(update_fields=updated_fields)
                self.stdout.write(f"  Updated account fields: {', '.join(updated_fields)}")
            else:
                self.stdout.write("  Account already up to date.")

            return account

        except Account.DoesNotExist:
            account = Account.objects.create(
                id=account_id,
                workspace=workspace,
                email=email,
                account_type="staff",
                staff_role=staff_role,
                is_active=True,
            )
            self.stdout.write("  Created new account.")
            return account
