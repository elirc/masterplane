# Copyright (c) 2023-present Plane Software, Inc. and contributors
# SPDX-License-Identifier: AGPL-3.0-only
# See the LICENSE file for details.

import pytest
from django.utils import timezone

from plane.bgtasks.issue_activities_task import update_issue_last_activity
from plane.db.models import Issue, Project, User, Workspace


@pytest.mark.unit
@pytest.mark.django_db
class TestIssueLastActivity:
    def test_update_issue_last_activity_sets_timestamp(self):
        user = User.objects.create(email="activity@example.com")
        workspace = Workspace.objects.create(name="Activity Workspace", slug="activity-workspace", owner=user)
        project = Project.objects.create(name="Activity Project", identifier="ACT", workspace=workspace)
        issue = Issue.objects.create(name="Track me", workspace=workspace, project=project)
        activity_at = timezone.now()

        update_issue_last_activity(issue_id=issue.id, last_activity_at=activity_at)

        issue.refresh_from_db()
        assert issue.last_activity_at == activity_at
