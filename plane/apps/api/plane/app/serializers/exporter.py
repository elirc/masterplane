# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Module imports
from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers

from .base import BaseSerializer
from plane.db.models import ExporterHistory
from .user import UserLiteSerializer


class ExporterHistorySerializer(BaseSerializer):
    initiated_by_detail = UserLiteSerializer(source="initiated_by", read_only=True)
    display_status = serializers.SerializerMethodField()
    download_available = serializers.SerializerMethodField()
    expires_at = serializers.SerializerMethodField()
    url = serializers.SerializerMethodField()

    def _expires_at(self, obj):
        return obj.created_at + timedelta(days=7)

    def _is_expired(self, obj):
        return obj.status == "completed" and timezone.now() >= self._expires_at(obj)

    def get_display_status(self, obj):
        if self._is_expired(obj) or (obj.status == "completed" and not obj.url):
            return "expired"
        return obj.status

    def get_download_available(self, obj):
        return obj.status == "completed" and bool(obj.url) and not self._is_expired(obj)

    def get_expires_at(self, obj):
        if obj.status != "completed":
            return None
        return self._expires_at(obj)

    def get_url(self, obj):
        return obj.url if self.get_download_available(obj) else None

    class Meta:
        model = ExporterHistory
        fields = [
            "id",
            "created_at",
            "updated_at",
            "project",
            "provider",
            "status",
            "display_status",
            "reason",
            "expires_at",
            "download_available",
            "url",
            "initiated_by",
            "initiated_by_detail",
            "token",
            "created_by",
            "updated_by",
        ]
        read_only_fields = fields
