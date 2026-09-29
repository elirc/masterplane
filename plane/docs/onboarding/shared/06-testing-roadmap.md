# Testing Roadmap

This document is a testing plan, not a change to the executable test suite. It documents valuable tests to add next and includes three concrete test blueprints that can be turned into real tests.

The current repo already has backend tests under `apps/api/plane/tests`, live app tests under `apps/live/tests`, and codemod tests under `packages/codemods/tests`. The backend test guide is `apps/api/plane/tests/TESTING_GUIDE.md`, with fixtures in `apps/api/plane/tests/conftest.py` and factories in `apps/api/plane/tests/factories.py`.

## Current Test Shape

The backend test suite is pytest-based and grouped by intent:

- Unit tests live under `apps/api/plane/tests/unit`.
- Contract tests live under `apps/api/plane/tests/contract`.
- Smoke tests live under `apps/api/plane/tests/smoke`.
- Shared fixtures such as `api_client`, `session_client`, `create_user`, `workspace`, `mock_redis`, `mock_elasticsearch`, and `mock_celery` are described in `apps/api/plane/tests/TESTING_GUIDE.md`.

The live app has TypeScript tests:

- `apps/live/tests/lib/pdf/pdf-rendering.test.ts`
- `apps/live/tests/services/pdf-export/effect-utils.test.ts`

The codemods package has TypeScript transform tests:

- `packages/codemods/tests/function-declaration.spec.ts`
- `packages/codemods/tests/remove-directives.spec.ts`

The biggest visible gap is the main web app. The onboarding pass found extensive frontend state and service logic under `apps/web/core/store` and `apps/web/core/services`, but did not find a matching app-level frontend test suite comparable to the backend pytest suite.

## Testing Principles For Plane

Plane should prefer focused tests around product invariants:

- Model tests should protect hidden business logic such as `Issue.save()`.
- Serializer tests should protect API input rules before data reaches the database.
- Contract tests should protect status codes, response shapes, permissions, and endpoint behavior.
- Worker tests should protect idempotency and retry-safe side effects.
- Frontend store tests should protect optimistic updates, rollback behavior, and cache/store synchronization.
- Browser tests should be reserved for workflows where the integration itself is the risk.

Avoid testing framework behavior. A test that proves Django saves a model or React renders a div adds little value. A test that proves an issue receives a project-scoped sequence ID, a relation alias is stored canonically, or an optimistic frontend update rolls back after a failed API call protects Plane-specific behavior.

## Valuable Tests To Add

High-value backend tests:

- `Issue.save()` lifecycle tests for `sequence_id`, default state assignment, `completed_at`, and archived/draft/triage manager behavior.
- `IssueCreateSerializer` and issue update serializer tests for invalid dates, invalid assignees, invalid states, and workspace/project boundary checks.
- Issue relation contract tests for `blocking`, `blocked_by`, `duplicate`, `relates_to`, and relation removal.
- Cycle and module analytics tests around `progress_snapshot`, date boundaries, and empty projects.
- Asset upload tests for file size, content type, `is_uploaded`, and workspace ownership.
- API token tests for permission scope, revoked tokens, expiry, and unauthenticated requests.
- Webhook tests for URL validation, localhost/private-network rejection, and event payload shape.
- Worker tests for notification creation, email dispatch scheduling, import/export retries, and duplicate task protection.

High-value live app tests:

- Authentication tests around `apps/live/src/lib/auth.ts`.
- Redis/database extension tests around `apps/live/src/extensions/redis.ts` and `apps/live/src/extensions/database.ts`.
- Collaboration consistency tests for reconnects and stale clients.

High-value web app tests:

- Store tests for optimistic issue updates and rollback behavior.
- Service tests for API path construction in `apps/web/core/services`.
- Route smoke tests for the main workspace/project/issue paths in `apps/web/app/routes.ts` and `apps/web/app/routes/core.ts`.
- Browser tests for login, project creation, issue creation, and issue state movement.

## Three Documented Tests To Add First

These are written as executable-style blueprints. They are not committed as active tests here because this document is intentionally documentation-only. Before turning them on, adjust setup details to the latest factories and route helpers in `apps/api/plane/tests`.

### Test 1: Issue Lifecycle Hidden Model Logic

Suggested new test file:

`apps/api/plane/tests/unit/models/test_issue_model.py`

Why this matters:

`Issue.save()` in `apps/api/plane/db/models/issue.py` does more than persist fields. It assigns project-scoped `sequence_id` values, chooses a default state when needed, and updates `completed_at` when an issue enters or leaves a completed state. That behavior is core product logic and should be protected by a model-level test.

```python
import pytest

from plane.db.models import Issue, Project, ProjectMember, State


@pytest.mark.unit
@pytest.mark.django_db
class TestIssueModelLifecycle:
    def test_issue_sequence_is_project_scoped_and_completed_at_tracks_state(
        self,
        create_user,
        workspace,
    ):
        project = Project.objects.create(
            name="Lifecycle Project",
            identifier="LIFE",
            workspace=workspace,
            created_by=create_user,
        )
        ProjectMember.objects.create(
            project=project,
            workspace=workspace,
            member=create_user,
            role=20,
        )

        backlog = State.objects.create(
            name="Backlog",
            group="backlog",
            project=project,
            workspace=workspace,
            default=True,
            created_by=create_user,
        )
        completed = State.objects.create(
            name="Done",
            group="completed",
            project=project,
            workspace=workspace,
            created_by=create_user,
        )

        first = Issue.objects.create(
            name="First issue",
            project=project,
            workspace=workspace,
            created_by=create_user,
        )
        second = Issue.objects.create(
            name="Second issue",
            project=project,
            workspace=workspace,
            created_by=create_user,
        )

        assert first.sequence_id == 1
        assert second.sequence_id == 2
        assert first.state == backlog
        assert first.completed_at is None

        first.state = completed
        first.save()
        first.refresh_from_db()

        assert first.completed_at is not None

        first.state = backlog
        first.save()
        first.refresh_from_db()

        assert first.completed_at is None
```

Review notes before activating:

- Confirm the role constant used by `ProjectMember.role`; if a named constant exists near the current membership implementation, prefer that over `20`.
- If `Project.objects.create()` now requires more fields, follow the latest `ProjectFactory` in `apps/api/plane/tests/factories.py`.

### Test 2: Issue Relation Alias Mapping

Suggested new test file:

`apps/api/plane/tests/contract/app/test_issue_relation_app.py`

Why this matters:

`IssueRelationViewSet` in `apps/api/plane/app/views/issue/relation.py` accepts relation aliases and maps them through `apps/api/plane/utils/issue_relation_mapper.py`. A user-facing relation such as `blocking` is stored in a canonical database shape. That is useful, but non-obvious, so it deserves a contract test.

```python
import pytest

from plane.db.models import Issue, IssueRelation, Project, ProjectMember, State


def get_issue_relation_url(workspace_slug, project_id, issue_id):
    return (
        f"/api/workspaces/{workspace_slug}/projects/{project_id}"
        f"/issues/{issue_id}/issue-relation/"
    )


@pytest.mark.contract
@pytest.mark.django_db
class TestIssueRelationAPI:
    def test_blocking_relation_is_stored_canonically_and_returned_to_client(
        self,
        session_client,
        create_user,
        workspace,
    ):
        project = Project.objects.create(
            name="Relation Project",
            identifier="REL",
            workspace=workspace,
            created_by=create_user,
        )
        ProjectMember.objects.create(
            project=project,
            workspace=workspace,
            member=create_user,
            role=20,
        )
        state = State.objects.create(
            name="Backlog",
            group="backlog",
            project=project,
            workspace=workspace,
            default=True,
            created_by=create_user,
        )
        source = Issue.objects.create(
            name="Source issue",
            project=project,
            workspace=workspace,
            state=state,
            created_by=create_user,
        )
        target = Issue.objects.create(
            name="Target issue",
            project=project,
            workspace=workspace,
            state=state,
            created_by=create_user,
        )

        response = session_client.post(
            get_issue_relation_url(workspace.slug, project.id, source.id),
            {
                "relation_type": "blocking",
                "issues": [str(target.id)],
            },
            format="json",
        )

        assert response.status_code == 201

        relation = IssueRelation.objects.get(workspace=workspace, project=project)
        assert relation.issue == target
        assert relation.related_issue == source
        assert relation.relation_type == "blocked_by"

        list_response = session_client.get(
            get_issue_relation_url(workspace.slug, project.id, source.id)
        )

        assert list_response.status_code == 200
        assert "blocking" in list_response.data
```

Review notes before activating:

- Confirm the exact response shape returned by `IssueRelationViewSet.list`; keep the assertion focused on the stable contract.
- Add a companion test for duplicate relation creation after this first test is passing.

### Test 3: Issue API Permission Boundary

Suggested new test file:

`apps/api/plane/tests/contract/app/test_issue_permissions_app.py`

Why this matters:

Many issue endpoints combine workspace access, project access, role checks, and queryset filtering. A contract test should prove that a user who belongs to the workspace but not the project cannot create an issue inside that project.

```python
import pytest

from plane.db.models import Issue, Project, ProjectMember, State, WorkspaceMember


def get_issue_list_url(workspace_slug, project_id):
    return f"/api/workspaces/{workspace_slug}/projects/{project_id}/issues/"


@pytest.mark.contract
@pytest.mark.django_db
class TestIssuePermissionAPI:
    def test_workspace_member_without_project_membership_cannot_create_issue(
        self,
        api_client,
        create_user,
        workspace,
        django_user_model,
    ):
        project = Project.objects.create(
            name="Private Project",
            identifier="PRIV",
            workspace=workspace,
            created_by=create_user,
        )
        ProjectMember.objects.create(
            project=project,
            workspace=workspace,
            member=create_user,
            role=20,
        )
        state = State.objects.create(
            name="Backlog",
            group="backlog",
            project=project,
            workspace=workspace,
            default=True,
            created_by=create_user,
        )

        outsider = django_user_model.objects.create_user(
            email="workspace-only@example.com",
            password="testpass123",
        )
        WorkspaceMember.objects.create(
            workspace=workspace,
            member=outsider,
            role=15,
        )
        api_client.force_authenticate(user=outsider)

        response = api_client.post(
            get_issue_list_url(workspace.slug, project.id),
            {
                "name": "Should not be created",
                "state_id": str(state.id),
            },
            format="json",
        )

        assert response.status_code in [403, 404]
        assert not Issue.objects.filter(
            project=project,
            name="Should not be created",
        ).exists()
```

Review notes before activating:

- Decide whether this endpoint should reveal project existence. If the intended behavior is "do not reveal," assert `404`; if the intended behavior is "authenticated but forbidden," assert `403`.
- Replace numeric roles with named constants if the current membership code exposes them.

## How To Turn These Blueprints Into Real Tests

1. Copy each blueprint into the suggested file path.
2. Replace numeric role values with the current role constants if available.
3. Reuse or extend `apps/api/plane/tests/factories.py` instead of repeating setup if the factory already supports the fields needed.
4. Run the focused test first from `apps/api`.
5. Then run the relevant unit or contract group using the commands described in `apps/api/plane/tests/TESTING_GUIDE.md`.

These three tests are valuable because they protect hidden Plane behavior rather than generic framework behavior: issue numbering and completion semantics, relation alias normalization, and project-level authorization.
