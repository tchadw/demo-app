"""
Core views — unauthenticated utility endpoints.
"""

import subprocess
from pathlib import Path

from django.conf import settings
from django.db import connection
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


def _read_template_version() -> str:
    """Read TEMPLATE_VERSION from the repo root.  Returns 'unknown' on failure."""
    version_file = Path(settings.BASE_DIR).parent.parent / "TEMPLATE_VERSION"
    try:
        return version_file.read_text().strip()
    except OSError:
        return "unknown"


def _read_git_sha() -> str | None:
    """Return the short git SHA, or None if not in a git repo."""
    try:
        result = subprocess.run(
            ["git", "rev-parse", "--short", "HEAD"],
            capture_output=True,
            text=True,
            timeout=3,
            cwd=settings.BASE_DIR,
        )
        if result.returncode == 0:
            return result.stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        pass
    return None


_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1", ""}


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request):
    """
    GET /api/health
    Lightweight health check — no authentication required.
    Includes DB identity so you can confirm which database Django is using.
    """
    db_settings = connection.settings_dict
    db_host = db_settings.get("HOST", "")
    db_name = db_settings.get("NAME", "")

    data: dict = {
        "ok": True,
        "template_version": _read_template_version(),
        "db_host": db_host or "localhost",
        "db_name": str(db_name),
        "db_is_local": db_host in _LOCAL_HOSTS,
    }

    env = settings.ENVIRONMENT if hasattr(settings, "ENVIRONMENT") else None
    if env:
        data["env"] = env

    git_sha = _read_git_sha()
    if git_sha:
        data["git_sha"] = git_sha

    return Response(data)
