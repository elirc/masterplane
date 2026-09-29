# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import pytest

from plane.app.serializers.workspace import CycleRecentVisitSerializer, ModuleRecentVisitSerializer
from plane.db.models import Cycle, Module, Project, User, Workspace


@pytest.mark.unit
@pytest.mark.django_db
class TestPlanningRecentVisitSerializers:
    def test_cycle_recent_visit_serializer_returns_compact_cycle_data(self):
        user = User.objects.create(email="cycle-owner@example.com")
        workspace = Workspace.objects.create(name="Test Workspace", slug="test-workspace", owner=user)
        project = Project.objects.create(name="Test Project", identifier="TP", workspace=workspace)
        cycle = Cycle.objects.create(name="Sprint 1", workspace=workspace, project=project, owned_by=user)

        data = CycleRecentVisitSerializer(cycle).data

        assert data["name"] == "Sprint 1"
        assert data["project_id"] == str(project.id)
        assert data["project_identifier"] == "TP"
        assert "start_date" in data
        assert "end_date" in data

    def test_module_recent_visit_serializer_returns_compact_module_data(self):
        user = User.objects.create(email="module-owner@example.com")
        workspace = Workspace.objects.create(name="Test Workspace", slug="test-workspace", owner=user)
        project = Project.objects.create(name="Test Project", identifier="TP", workspace=workspace)
        module = Module.objects.create(
            name="Authentication",
            workspace=workspace,
            project=project,
            status="in-progress",
        )

        data = ModuleRecentVisitSerializer(module).data

        assert data["name"] == "Authentication"
        assert data["project_id"] == str(project.id)
        assert data["project_identifier"] == "TP"
        assert data["status"] == "in-progress"
        assert "start_date" in data
        assert "target_date" in data
