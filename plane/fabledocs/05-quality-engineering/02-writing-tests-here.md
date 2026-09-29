# Writing Tests Here

Seven recipes using Plane's actual fixtures and factories. Snippets are illustrative fake code (not copied from the repo) but use the repo's real helpers — confirm signatures against `tests/factories.py` and `conftest.py` before running. Commands are __inferred__.

Run: `cd apps/api && python -m pytest plane/tests/unit/ -m unit` (or drop `-m` for all).

## Recipe 1: Happy path (unit — a model invariant)

```python
# Illustrative fake code: not from this repo
import pytest
from plane.tests.factories import ProjectFactory
from plane.db.models import Issue

@pytest.mark.unit
@pytest.mark.django_db
def test_first_issue_gets_sequence_one():
    project = ProjectFactory()
    issue = Issue.objects.create(name="First", project=project, workspace=project.workspace)
    assert issue.sequence_id == 1
```
Targets the invariant at `db/models/issue.py:206-236`. (Ticket 3.)

## Recipe 2: Validation failure (unit — serializer)

```python
# Illustrative fake code: not from this repo
from plane.app.serializers import IssueCreateSerializer

@pytest.mark.unit
@pytest.mark.django_db
def test_start_after_target_date_rejected():
    s = IssueCreateSerializer(data={"name": "X", "start_date": "2026-02-01", "target_date": "2026-01-01"})
    assert not s.is_valid()
    assert "target" in str(s.errors).lower()
```
Targets `serializers/issue.py:123-141`.

## Recipe 3: Permission failure (contract — guest cannot create)

```python
# Illustrative fake code: not from this repo
@pytest.mark.contract
@pytest.mark.django_db
def test_guest_cannot_create_issue(session_client, guest_membership):
    url = f"/api/workspaces/{guest_membership.workspace.slug}/projects/{guest_membership.project_id}/issues/"
    resp = session_client.post(url, {"name": "Nope"}, format="json")
    assert resp.status_code == 403
```
Targets the decorator at `views/issue/base.py:393` (create excludes GUEST). Build `guest_membership` with `ProjectMemberFactory(role=ROLE.GUEST.value)`.

## Recipe 4: Cross-tenant rejection (contract — IDOR guard)

```python
# Illustrative fake code: not from this repo
@pytest.mark.contract
@pytest.mark.django_db
def test_cannot_read_other_workspace_issue(session_client, member_a, issue_in_workspace_b):
    url = f"/api/workspaces/{member_a.workspace.slug}/projects/{issue_in_workspace_b.project_id}/issues/{issue_in_workspace_b.id}/"
    resp = session_client.get(url)
    assert resp.status_code in (403, 404)
```
Targets the tenant-scoped lookup at `views/issue/base.py:485-490`. The strongest security test you can add.

## Recipe 5: Async side effect (unit — task called on create)

```python
# Illustrative fake code: not from this repo
from unittest.mock import patch

@pytest.mark.contract
@pytest.mark.django_db
def test_create_enqueues_activity(session_client, member_membership):
    with patch("plane.app.views.issue.base.issue_activity.delay") as m:
        url = f"/api/workspaces/{member_membership.workspace.slug}/projects/{member_membership.project_id}/issues/"
        session_client.post(url, {"name": "Traced"}, format="json")
    m.assert_called_once()
```
Targets the fan-out at `views/issue/base.py:410`. Mock `.delay` — you're testing the enqueue, not the worker.

## Recipe 6: Change-tracking behavior (unit — mixin)

```python
# Illustrative fake code: not from this repo
@pytest.mark.unit
@pytest.mark.django_db
def test_change_tracker_detects_and_resets(project_issue):
    project_issue.name = "Renamed"
    assert project_issue.has_changed("name")
    project_issue.save()
    assert not project_issue.has_changed("name")   # reset after save
```
Targets `db/mixins.py:151-221` (Ticket 10).

## Recipe 7: Frontend — 401 interceptor (vitest)

```ts
// Illustrative fake code: not from this repo
import { describe, it, expect, vi } from "vitest";
// mock axios so a request rejects with status 401, stub window.location.replace,
// assert the interceptor redirects with next_path.
```
Targets `apps/web/core/services/api.service.ts:29-34` (Ticket 14). Run: `pnpm --filter web test`.

## Recipe 8 (bonus): Live server health (vitest)

```ts
// Illustrative fake code: not from this repo
import { HocusPocusServerManager } from "@/hocuspocus";
beforeEach(() => HocusPocusServerManager.resetInstance());
// mount the health controller, assert 200 + body shape
```
Targets `apps/live/src/controllers/health.controller.ts` and the singleton reset seam (`hocuspocus.ts:66-68`). Run: `pnpm --filter live test`.

## Grading your tests

A good test here: (1) uses factories not hand-built dicts, (2) mocks externals (`.delay`, `requests`, Redis), (3) asserts the *contract* (status/shape/behavior) not internals, (4) is deterministic (frozen time where needed). Add the test to the relevant marker so `pytest -m unit` / `-m contract` picks it up.
