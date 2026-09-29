# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

from rest_framework import status
from rest_framework.response import Response

from plane.celery import get_beat_schedule_inventory

from .base import BaseAPIView


class CeleryBeatInventoryEndpoint(BaseAPIView):
    def get(self, request):
        if not (request.user.is_staff or request.user.is_superuser):
            return Response(
                {"error": "You don't have the required permissions."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(get_beat_schedule_inventory(), status=status.HTTP_200_OK)
