# Key Patterns

## API Endpoint Structure

Canonical example: states.

- URLs: `apps/api/plane/app/urls/state.py`
- View: `StateViewSet` in `apps/api/plane/app/views/state/base.py`
- Serializer: `StateSerializer`
- Model: `State`

Second example: cycles.

- URLs: `apps/api/plane/app/urls/cycle.py`
- Views: `CycleViewSet`, `CycleProgressEndpoint`, `CycleAnalyticsEndpoint`
- Serializers: `CycleSerializer`, `CycleWriteSerializer`
- Models: `Cycle`, `CycleIssue`, `CycleUserProperties`

Pattern: project APIs usually use `workspaces/<slug>/projects/<project_id>/...`.

## Serializers And Validators

`StateSerializer` rejects triage state creation. `CycleWriteSerializer` validates date order and converts dates to UTC with `convert_to_utc()`. `IssueCreateSerializer` validates dates, binary/HTML, state, parent, labels, assignees, and estimate point.

Pattern: serializers own API input validation and shape; models own invariants that must hold from any caller.

## Errors

Examples:

- `IssueLinkSerializer` prepends `http://` when missing, validates with `URLValidator`, and raises `serializers.ValidationError`.
- `StateViewSet.destroy()` returns explicit `400` responses for default/non-empty states.

Known rough edge: base dispatch exception handling should be tested directly before changing error behavior.

## Background Jobs

`IssueViewSet.create()` queues `issue_activity.delay()`, `model_activity.delay()`, and `issue_description_version_task.delay()`. Asset endpoints queue `get_asset_object_metadata.delay()` after upload completion.

Pattern: main DB write is synchronous; activity/version/metadata side effects go to Celery.

## Realtime

Realtime editor flow:

- WebSocket: `CollaborationController`
- Auth: `apps/live/src/lib/auth.ts`
- Persistence: `apps/live/src/extensions/database.ts`
- Pub/sub: `apps/live/src/extensions/redis.ts`

Django remains auth/persistence authority; Hocuspocus/Yjs owns collaborative document state.

## Permissions

`IssueViewSet.create()` uses `@allow_permission([ROLE.ADMIN, ROLE.MEMBER])`. `IssueRelationViewSet` uses `permission_classes = [ProjectEntityPermission]`.

Pattern: authorization is mostly view-layer, backed by workspace/project membership rows.

## Query Performance

Hot paths use `select_related`, `prefetch_related`, `Exists`, `Subquery`, `ArrayAgg`, `Count`, and annotations. Examples: `IssueRelationViewSet.list()`, `CycleViewSet.get_queryset()`, and issue list/detail in `app/views/issue/base.py`.

## Frontend Service/Store Pattern

Components call hooks/stores. Stores call services. Services call Axios through `APIService`.

Canonical service: `IssueService`. Canonical store base: `BaseIssuesStore`. Specialized stores such as `ProjectIssues` extend/alias base behavior for one screen context.

## Testing

Backend tests live under `apps/api/plane/tests` with `unit`, `contract/api`, `contract/app`, and `smoke`. Live has Vitest tests under `apps/live/tests`. Codemods have tests under `packages/codemods/tests`. I did not find broad `apps/web` component/integration tests in this pass.
