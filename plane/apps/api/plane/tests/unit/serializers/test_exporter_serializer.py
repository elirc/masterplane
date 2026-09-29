from datetime import timedelta

import pytest
from django.utils import timezone

from plane.app.serializers import ExporterHistorySerializer
from plane.db.models import ExporterHistory, Workspace


@pytest.mark.django_db
def test_exporter_serializer_hides_expired_download_url(create_user):
    workspace = Workspace.objects.create(name="Export Workspace", slug="export-workspace")
    exporter = ExporterHistory.objects.create(
        workspace=workspace,
        project=[],
        initiated_by=create_user,
        provider="csv",
        status="completed",
        type="issue_exports",
        url="https://example.com/export.zip",
    )
    ExporterHistory.objects.filter(id=exporter.id).update(created_at=timezone.now() - timedelta(days=8))
    exporter.refresh_from_db()

    data = ExporterHistorySerializer(exporter).data

    assert data["display_status"] == "expired"
    assert data["download_available"] is False
    assert data["url"] is None


@pytest.mark.django_db
def test_exporter_serializer_surfaces_failure_reason(create_user):
    workspace = Workspace.objects.create(name="Failed Export Workspace", slug="failed-export-workspace")
    exporter = ExporterHistory.objects.create(
        workspace=workspace,
        project=[],
        initiated_by=create_user,
        provider="json",
        status="failed",
        reason="Invalid provider",
        type="issue_exports",
    )

    data = ExporterHistorySerializer(exporter).data

    assert data["display_status"] == "failed"
    assert data["reason"] == "Invalid provider"
    assert data["download_available"] is False
