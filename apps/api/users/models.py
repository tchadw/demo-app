"""
Domain models — mirrors the Supabase-managed tables in ``public``.

Tables are created by SQL migrations in ``infra/supabase/sql/``, so all
models use ``managed = False``.  Django never tries to CREATE or ALTER
these tables; it only reads and writes rows at runtime.

For local/test databases the companion Django migration
(``users/migrations/0001_initial.py``) creates the tables with
``managed = True`` so that ``manage.py migrate`` works normally.
"""

import uuid

from django.db import models


# ---------------------------------------------------------------------------
# Choices
# ---------------------------------------------------------------------------

class AccountType(models.TextChoices):
    STAFF = "staff", "Staff"
    CUSTOMER = "customer", "Customer"


class StaffRole(models.TextChoices):
    OWNER = "owner", "Owner"
    ADMIN = "admin", "Admin"
    STAFF = "staff", "Staff"


class MembershipTier(models.TextChoices):
    FREE = "free", "Free"
    PREMIUM = "premium", "Premium"


# ---------------------------------------------------------------------------
# Workspace
# ---------------------------------------------------------------------------

class Workspace(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.TextField()
    slug = models.TextField(unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "workspaces"
        managed = False

    def __str__(self) -> str:
        return self.name


# ---------------------------------------------------------------------------
# Account  (replaces the old Profile model)
# ---------------------------------------------------------------------------

class Account(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(
        Workspace,
        on_delete=models.CASCADE,
        related_name="accounts",
        db_column="workspace_id",
    )
    email = models.TextField(null=True, blank=True)
    account_type = models.CharField(
        max_length=32,
        choices=AccountType.choices,
        default=AccountType.STAFF,
    )
    staff_role = models.CharField(
        max_length=32,
        choices=StaffRole.choices,
        null=True,
        blank=True,
    )
    membership_tier = models.CharField(
        max_length=32,
        choices=MembershipTier.choices,
        null=True,
        blank=True,
    )
    premium_expires_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "accounts"
        managed = False

    def __str__(self) -> str:
        return f"{self.email or self.id} ({self.account_type})"

    @property
    def is_staff_account(self) -> bool:
        return self.account_type == AccountType.STAFF

    @property
    def is_customer_account(self) -> bool:
        return self.account_type == AccountType.CUSTOMER

    @property
    def is_owner(self) -> bool:
        return self.staff_role == StaffRole.OWNER

    @property
    def is_admin(self) -> bool:
        return self.staff_role in (StaffRole.OWNER, StaffRole.ADMIN)

    @property
    def is_premium(self) -> bool:
        return self.membership_tier == MembershipTier.PREMIUM


# ---------------------------------------------------------------------------
# Audit Log
# ---------------------------------------------------------------------------

class AuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(
        Workspace,
        on_delete=models.CASCADE,
        related_name="audit_logs",
        db_column="workspace_id",
    )
    actor_account = models.ForeignKey(
        Account,
        on_delete=models.CASCADE,
        related_name="audit_logs",
        db_column="actor_account_id",
    )
    action = models.TextField()
    entity_type = models.TextField()
    entity_id = models.TextField()
    metadata = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "audit_logs"
        managed = False
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.action} on {self.entity_type}:{self.entity_id}"
