"""
Tests for ``GET /api/me``.

Supabase is treated as an external identity provider — every HTTP call to
``/auth/v1/user`` is intercepted by the ``responses`` library so that tests
run offline, fast, and deterministically.

Run with:  python -m pytest
"""

try:
    import pytest
except ImportError:
    import unittest

    raise unittest.SkipTest("pytest required — run tests with: python -m pytest")

import responses
from django.conf import settings
from rest_framework.test import APIClient

from users.models import Account, Workspace

SUPABASE_USER_URL = f"{settings.SUPABASE_URL}/auth/v1/user"

FAKE_UID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
FAKE_EMAIL = "testuser@example.com"
FAKE_TOKEN = "fake-supabase-access-token"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _supabase_user_payload(uid: str = FAKE_UID, email: str = FAKE_EMAIL) -> dict:
    """Return a minimal Supabase ``/auth/v1/user`` response body."""
    return {
        "id": uid,
        "email": email,
        "aud": "authenticated",
        "role": "authenticated",
        "app_metadata": {"provider": "email"},
        "user_metadata": {},
    }


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

@pytest.fixture()
def api_client() -> APIClient:
    return APIClient()


@pytest.fixture()
def workspace(db) -> Workspace:
    """Ensure a default workspace exists for account creation."""
    ws, _ = Workspace.objects.get_or_create(
        slug="default",
        defaults={"name": "Default Workspace"},
    )
    return ws


@pytest.fixture()
def mock_supabase_success():
    """Mock a successful Supabase ``/auth/v1/user`` response."""
    with responses.RequestsMock() as rsps:
        rsps.add(
            responses.GET,
            SUPABASE_USER_URL,
            json=_supabase_user_payload(),
            status=200,
        )
        yield rsps


@pytest.fixture()
def mock_supabase_unauthorized():
    """Mock a 401 from Supabase (expired / invalid token)."""
    with responses.RequestsMock() as rsps:
        rsps.add(
            responses.GET,
            SUPABASE_USER_URL,
            json={"error": "invalid token"},
            status=401,
        )
        yield rsps


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.django_db
class TestMeEndpoint:
    """GET /api/me"""

    def test_returns_account_for_authenticated_user(
        self, api_client: APIClient, workspace: Workspace, mock_supabase_success
    ):
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {FAKE_TOKEN}")
        resp = api_client.get("/api/me")

        assert resp.status_code == 200
        assert resp.data["id"] == FAKE_UID
        assert resp.data["email"] == FAKE_EMAIL
        assert resp.data["account_type"] == "staff"
        assert resp.data["staff_role"] == "owner"

    def test_creates_account_on_first_login(
        self, api_client: APIClient, workspace: Workspace, mock_supabase_success
    ):
        assert Account.objects.count() == 0

        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {FAKE_TOKEN}")
        api_client.get("/api/me")

        assert Account.objects.count() == 1
        account = Account.objects.get(id=FAKE_UID)
        assert account.email == FAKE_EMAIL
        assert account.account_type == "staff"
        assert account.staff_role == "owner"
        assert account.workspace_id == workspace.id

    def test_rejects_request_without_token(self, api_client: APIClient):
        """No Authorization header -> anonymous -> 403 Forbidden."""
        resp = api_client.get("/api/me")
        assert resp.status_code == 403

    def test_rejects_invalid_token(
        self, api_client: APIClient, mock_supabase_unauthorized
    ):
        """
        Supabase returns 401 -> AuthenticationFailed.
        DRF maps this to 403 because SupabaseTokenAuthentication does not
        define ``authenticate_header`` (no WWW-Authenticate challenge).
        """
        api_client.credentials(HTTP_AUTHORIZATION="Bearer bad-token")
        resp = api_client.get("/api/me")
        assert resp.status_code == 403

    def test_syncs_email_on_change(
        self, api_client: APIClient, workspace: Workspace
    ):
        """If Supabase returns a new email, the Account row is updated."""
        new_email = "updated@example.com"

        # First request — creates the account
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.GET,
                SUPABASE_USER_URL,
                json=_supabase_user_payload(),
                status=200,
            )
            api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {FAKE_TOKEN}")
            api_client.get("/api/me")

        # Second request — email has changed on the Supabase side
        with responses.RequestsMock() as rsps:
            rsps.add(
                responses.GET,
                SUPABASE_USER_URL,
                json=_supabase_user_payload(email=new_email),
                status=200,
            )
            api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {FAKE_TOKEN}")
            resp = api_client.get("/api/me")

        assert resp.status_code == 200
        assert resp.data["email"] == new_email
        assert Account.objects.get(id=FAKE_UID).email == new_email
