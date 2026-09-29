# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

# Django imports
from django.db import IntegrityError
from django.utils.dateparse import parse_date

# Third party imports
from rest_framework import status
from rest_framework.response import Response

# Module imports
from plane.db.models import Webhook, WebhookLog, Workspace
from plane.db.models.webhook import generate_token
from ..base import BaseAPIView
from plane.app.permissions import allow_permission, ROLE
from plane.app.serializers import WebhookSerializer, WebhookLogSerializer


class WebhookEndpoint(BaseAPIView):
    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def post(self, request, slug):
        workspace = Workspace.objects.get(slug=slug)
        try:
            serializer = WebhookSerializer(data=request.data, context={"request": request})
            if serializer.is_valid():
                serializer.save(workspace_id=workspace.id)
                return Response(serializer.data, status=status.HTTP_201_CREATED)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except IntegrityError as e:
            if "already exists" in str(e):
                return Response(
                    {"error": "URL already exists for the workspace"},
                    status=status.HTTP_409_CONFLICT,
                )
            raise IntegrityError

    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def get(self, request, slug, pk=None):
        if pk is None:
            webhooks = Webhook.objects.filter(workspace__slug=slug)
            serializer = WebhookSerializer(
                webhooks,
                fields=(
                    "id",
                    "url",
                    "is_active",
                    "created_at",
                    "updated_at",
                    "project",
                    "issue",
                    "cycle",
                    "module",
                    "issue_comment",
                ),
                many=True,
            )
            return Response(serializer.data, status=status.HTTP_200_OK)
        else:
            webhook = Webhook.objects.get(workspace__slug=slug, pk=pk)
            serializer = WebhookSerializer(
                webhook,
                fields=(
                    "id",
                    "url",
                    "is_active",
                    "created_at",
                    "updated_at",
                    "project",
                    "issue",
                    "cycle",
                    "module",
                    "issue_comment",
                ),
            )
            return Response(serializer.data, status=status.HTTP_200_OK)

    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def patch(self, request, slug, pk):
        webhook = Webhook.objects.get(workspace__slug=slug, pk=pk)
        serializer = WebhookSerializer(
            webhook,
            data=request.data,
            context={request: request},
            partial=True,
            fields=(
                "id",
                "url",
                "is_active",
                "created_at",
                "updated_at",
                "project",
                "issue",
                "cycle",
                "module",
                "issue_comment",
            ),
        )
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def delete(self, request, slug, pk):
        webhook = Webhook.objects.get(pk=pk, workspace__slug=slug)
        webhook.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WebhookSecretRegenerateEndpoint(BaseAPIView):
    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def post(self, request, slug, pk):
        webhook = Webhook.objects.get(workspace__slug=slug, pk=pk)
        webhook.secret_key = generate_token()
        webhook.save()
        serializer = WebhookSerializer(webhook)
        return Response(serializer.data, status=status.HTTP_200_OK)


class WebhookLogsEndpoint(BaseAPIView):
    @allow_permission(allowed_roles=[ROLE.ADMIN], level="WORKSPACE")
    def get(self, request, slug, webhook_id):
        if not Webhook.objects.filter(workspace__slug=slug, pk=webhook_id).exists():
            return Response({"error": "Webhook not found"}, status=status.HTTP_404_NOT_FOUND)

        webhook_logs = WebhookLog.objects.filter(workspace__slug=slug, webhook=webhook_id).order_by("-created_at")

        event_type = request.GET.get("event_type") or request.GET.get("event")
        if event_type:
            webhook_logs = webhook_logs.filter(
                event_type__in=[event.strip() for event in event_type.split(",") if event.strip()]
            )

        response_status = request.GET.get("response_status") or request.GET.get("status")
        if response_status:
            webhook_logs = webhook_logs.filter(
                response_status__in=[
                    status_code.strip() for status_code in response_status.split(",") if status_code.strip()
                ]
            )

        retry_count = request.GET.get("retry_count")
        if retry_count:
            if not retry_count.isdigit():
                return Response({"error": "retry_count must be a positive integer"}, status=status.HTTP_400_BAD_REQUEST)
            webhook_logs = webhook_logs.filter(retry_count=int(retry_count))

        created_at = request.GET.get("created_at")
        if created_at:
            created_at_date = parse_date(created_at)
            if not created_at_date:
                return Response(
                    {"error": "created_at must be a valid YYYY-MM-DD date"}, status=status.HTTP_400_BAD_REQUEST
                )
            webhook_logs = webhook_logs.filter(created_at__date=created_at_date)

        created_after = request.GET.get("created_after")
        if created_after:
            created_after_date = parse_date(created_after)
            if not created_after_date:
                return Response(
                    {"error": "created_after must be a valid YYYY-MM-DD date"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            webhook_logs = webhook_logs.filter(created_at__date__gte=created_after_date)

        created_before = request.GET.get("created_before")
        if created_before:
            created_before_date = parse_date(created_before)
            if not created_before_date:
                return Response(
                    {"error": "created_before must be a valid YYYY-MM-DD date"},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            webhook_logs = webhook_logs.filter(created_at__date__lte=created_before_date)

        return self.paginate(
            request=request,
            queryset=webhook_logs,
            on_results=lambda results: WebhookLogSerializer(results, many=True).data,
            default_per_page=50,
            max_per_page=100,
        )
