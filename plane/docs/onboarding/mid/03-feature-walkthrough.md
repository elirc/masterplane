# Feature Walkthrough

## Feature 1: Issue Relations

Database:

- `IssueRelation` in `apps/api/plane/db/models/issue.py`.
- Fields: `issue`, `related_issue`, `relation_type`.
- Active `(issue, related_issue)` pairs are unique.

Backend:

- View: `IssueRelationViewSet` in `apps/api/plane/app/views/issue/relation.py`.
- URL: `apps/api/plane/app/urls/issue.py`.
- Mapper: `get_actual_relation()` in `apps/api/plane/utils/issue_relation_mapper.py`.
- Serializers: `IssueRelationSerializer`, `RelatedIssueSerializer`.

Key design:

- The DB stores canonical relation types.
- Frontend aliases like `blocking` are mapped to stored `blocked_by` with direction changes.
- `create()` bulk-creates relation rows with `ignore_conflicts=True`.
- `list()` returns buckets: `blocking`, `blocked_by`, `duplicate`, `relates_to`, `start_after`, `start_before`, `finish_after`, `finish_before`.

Frontend:

- API client: `IssueService.createIssueRelation()` and `deleteIssueRelation()`.
- UI: `apps/web/core/components/issues/relations` and `issue-detail-widgets/relations`.
- Actions: `useRelationOperations()` in `helper.tsx`.

Tradeoff: canonical storage reduces duplicate data, but list/create code must carefully map direction.

## Feature 2: Cycle Analytics

Database:

- `Cycle`, `CycleIssue`, `Cycle.progress_snapshot`.
- Issue fields: `state.group`, `completed_at`, `estimate_point`.

Backend:

- `CycleProgressEndpoint` and `CycleAnalyticsEndpoint` in `apps/api/plane/app/views/cycle/base.py`.
- `CycleSerializer` and `CycleWriteSerializer`.
- `burndown_plot()` in `apps/api/plane/utils/analytics_plot.py`.

API:

- `GET /api/workspaces/:slug/projects/:project_id/cycles/:cycle_id/progress/`
- `GET /api/workspaces/:slug/projects/:project_id/cycles/:cycle_id/analytics/?type=issues`
- Same analytics endpoint with `type=points`.

Frontend:

- Service: `apps/web/core/services/cycle.service.ts`.
- Store: `apps/web/core/store/cycle.store.ts`.
- UI: `apps/web/core/components/cycles/analytics-sidebar`.
- Active cycle preload: `apps/web/core/components/cycles/active-cycle/use-cycles-details.ts`.

Design:

- Progress aggregates issue counts and estimate points by state group.
- Analytics returns assignee distribution, label distribution, and completion chart.
- If `progress_snapshot` exists, analytics returns snapshot data instead of recalculating from live rows.

Tradeoff: request-time aggregation is fresh, but expensive under load. Snapshot fallback preserves historical transfer/completion state.
