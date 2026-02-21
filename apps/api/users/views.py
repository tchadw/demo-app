from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .serializers import AccountSerializer


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    """
    GET /api/me
    Returns the authenticated user's account.
    The account is guaranteed to exist because the authentication
    backend calls get_or_create on every request.
    """
    serializer = AccountSerializer(request.user.account)
    return Response(serializer.data)
