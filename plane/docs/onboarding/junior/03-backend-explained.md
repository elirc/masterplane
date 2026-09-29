# Backend Explained

Plane's backend is Django plus Django REST Framework, often called DRF. Django handles models, routing, sessions, middleware, settings, and migrations. DRF handles API views, serializers, permissions, and JSON responses.

## Entry Points

- Settings: `apps/api/plane/settings/common.py`
- Root URLs: `apps/api/plane/urls.py`
- Celery app: `apps/api/plane/celery.py`
- App API URLs: `apps/api/plane/app/urls`
- App API views: `apps/api/plane/app/views`
- Serializers: `apps/api/plane/app/serializers`
- Models: `apps/api/plane/db/models`
- Auth: `apps/api/plane/authentication`

## Request Journey

Creating an issue:

1. Browser sends POST from `IssueService.createIssue()`.
2. `apps/api/plane/urls.py` receives the `api/` path.
3. `apps/api/plane/app/urls/issue.py` maps the request to `IssueViewSet.create()`.
4. `IssueViewSet.create()` checks `@allow_permission([ROLE.ADMIN, ROLE.MEMBER])`.
5. The view builds `IssueCreateSerializer`.
6. The serializer validates dates, HTML, state, parent, labels, assignees, and estimate point.
7. The serializer saves `Issue`.
8. `Issue.save()` adds default state, sequence number, stripped description, and sort order.
9. The view queues Celery background tasks.
10. DRF returns JSON.

## A Real View Example

From `apps/api/plane/app/views/state/base.py`:

```python
@allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])
def list(self, request, slug, project_id):
    states = StateSerializer(self.get_queryset(), many=True).data
    grouped_states = defaultdict(list)
    for state in states:
        grouped_states[state["group"]].append(state)
    for group, group_states in grouped_states.items():
        count = len(group_states)
        for index, state in enumerate(group_states, start=1):
            state["order"] = index / count
    grouped = request.GET.get("grouped", False)
    if grouped == "true":
        state_dict = {}
        for key, value in groupby(sorted(states, key=lambda state: state["group"]), lambda state: state.get("group")):
            state_dict[str(key)] = list(value)
        return Response(state_dict, status=status.HTTP_200_OK)
    return Response(states, status=status.HTTP_200_OK)
```

Line by line:

- `@allow_permission(...)`: checks role.
- `def list(...)`: handles GET collection requests.
- `StateSerializer(...).data`: converts model rows to JSON-ready data.
- `defaultdict(list)`: creates buckets by state group.
- First loop: places each state in a group.
- Second loop: adds calculated `order`.
- `request.GET.get("grouped")`: reads query string.
- `if grouped == "true"`: returns grouped response shape.
- Final `return Response(...)`: returns JSON.

## Authentication

App login routes live in `apps/api/plane/authentication/urls.py`. Email/password views call `user_login()` in `apps/api/plane/authentication/utils/login.py`, which calls Django `login()` and stores device info in the session.

Cookies:

- Normal app: `session-id`.
- Admin: `admin-session-id`.
- `apps/api/plane/authentication/middleware/session.py` chooses admin cookie for paths containing `instances`.

Protected APIs:

- Base classes in `apps/api/plane/app/views/base.py` use `BaseSessionAuthentication` and `IsAuthenticated`.
- `BaseSessionAuthentication` disables CSRF enforcement for REST APIs.
- Authorization is mostly `allow_permission()` checking `WorkspaceMember` and `ProjectMember` roles.

## Background Jobs

Common `.delay()` calls enqueue issue activity, model activity, description versioning, notifications, storage metadata, cleanup, and export work through Celery.
