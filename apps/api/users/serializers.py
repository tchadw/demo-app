from rest_framework import serializers

from .models import Account


class AccountSerializer(serializers.ModelSerializer):
    class Meta:
        model = Account
        fields = [
            "id",
            "workspace_id",
            "email",
            "account_type",
            "staff_role",
            "membership_tier",
            "premium_expires_at",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields
