"""
Custom DRF authentication that validates Supabase access tokens.

On every request bearing `Authorization: Bearer <token>`, we call
Supabase's `/auth/v1/user` endpoint to verify the token and retrieve
the authenticated user identity.  Django then get_or_creates a
corresponding `Account` row.

For new databases a default Workspace is bootstrapped automatically
so that every account has a workspace_id from the start.
"""

import requests
from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import Account, Workspace


class SupabaseUser:
    """
    Lightweight user object attached to `request.user`.
    DRF expects `.is_authenticated` to be True.
    """

    def __init__(self, account: Account, supabase_data: dict):
        self.account = account
        self.id = account.id  # UUID from auth.users
        self.email = supabase_data.get("email", "")
        self.supabase_data = supabase_data
        self.is_authenticated = True

    def __str__(self) -> str:
        return self.email or str(self.id)


def _get_default_workspace() -> Workspace:
    """Return the default workspace, creating it if it doesn't exist."""
    workspace, _ = Workspace.objects.get_or_create(
        slug="default",
        defaults={"name": "Default Workspace"},
    )
    return workspace


class SupabaseTokenAuthentication(BaseAuthentication):
    """
    Authenticate by forwarding the Bearer token to Supabase
    ``GET /auth/v1/user``.
    """

    keyword = "Bearer"

    def authenticate(self, request):
        auth_header = request.META.get("HTTP_AUTHORIZATION", "")
        if not auth_header.startswith(f"{self.keyword} "):
            return None  # no token -> anonymous

        token = auth_header[len(self.keyword) + 1 :]

        try:
            resp = requests.get(
                f"{settings.SUPABASE_URL}/auth/v1/user",
                headers={
                    "Authorization": f"Bearer {token}",
                    "apikey": settings.SUPABASE_SERVICE_ROLE_KEY,
                },
                timeout=5,
            )
        except requests.exceptions.RequestException as exc:
            raise AuthenticationFailed(
                "Unable to validate token with Supabase."
            ) from exc

        if resp.status_code != 200:
            raise AuthenticationFailed("Invalid or expired Supabase token.")

        data = resp.json()
        uid = data.get("id")
        if not uid:
            raise AuthenticationFailed("Token did not contain a user id.")

        # Upsert account
        workspace = _get_default_workspace()
        account, _ = Account.objects.get_or_create(
            id=uid,
            defaults={
                "workspace": workspace,
                "email": data.get("email") or None,
                "account_type": "staff",
                "staff_role": "owner",
                "is_active": True,
            },
        )

        # Keep email in sync
        email = data.get("email") or None
        if email and account.email != email:
            account.email = email
            account.save(update_fields=["email"])

        return (SupabaseUser(account, data), token)
