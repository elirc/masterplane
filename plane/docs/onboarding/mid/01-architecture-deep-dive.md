# Architecture Deep Dive

Plane is a pragmatic split: Django owns the relational domain, permissions, auth/session boundary, API shape, and task enqueueing; React Router apps own product surfaces; MobX owns issue-board interaction state; SWR preloads reference data; Celery handles async work; `apps/live` owns collaborative editing/document conversion.

## Backend Layering

```text
apps/api/plane/urls.py
  -> apps/api/plane/app/urls/*.py
  -> apps/api/plane/app/views/**/*
  -> apps/api/plane/app/serializers/**/*
  -> apps/api/plane/db/models/**/*
  -> apps/api/plane/bgtasks
```

Routing lives in `plane/urls.py` and `app/urls`; orchestration in `app/views`; validation/API shape in `app/serializers`; persistence/invariants in `db/models`; permissions in `app/permissions`; async side effects in `bgtasks` and `plane/celery.py`.

Business logic is split. `IssueCreateSerializer` validates dates/assignees/labels/state. `Issue.save()` assigns sequence IDs and `completed_at`. `StateViewSet.destroy()` prevents deleting a default or non-empty state. That split is workable, but changes need a model/serializer/view scan.

## Cross-Cutting Concerns

- Auth: sessions, `authentication/middleware/session.py`, `authentication/session.py`.
- Permissions: `allow_permission()` plus class permissions such as `ProjectEntityPermission`.
- Logging: `plane/middleware/logger.py`, production logging in `settings/production.py`.
- Rate limiting: `api/rate_limit.py`.
- Caching: Redis cache and `utils/cache.py`.
- Background jobs: `plane/celery.py`.
- Request body limits: `middleware/request_body_size.py`.

## Frontend Layering

```text
apps/web/app/root.tsx
  -> apps/web/app/provider.tsx
  -> apps/web/app/routes.ts
  -> apps/web/app/routes/core.ts
  -> apps/web/app/(all) pages/layouts
  -> apps/web/core/components/hooks/store/services
```

`ProjectAuthWrapper` preloads project details, membership, labels, members, states, estimates, cycles, modules, and views via SWR. `CoreRootStore` creates the store graph. `IssueRootStore` creates per-context issue stores for project, cycle, module, project view, profile, archived, draft, epic, and team contexts.

## Strengths

- `IssueService` centralizes issue endpoint paths.
- `ProjectAuthWrapper` makes project preload behavior visible.
- `Issue.save()` uses a database lock for sequence safety.
- Cycle analytics uses SQL aggregation rather than frontend calculation.
- `apps/live` has clean server/controller/extension entry points.

## Debt / Inconsistency

- Base API dispatch returns `exc` after exception handling in `app/views/base.py`.
- Backend says `Issue`; product/frontend increasingly says work item.
- `apps/web/vite.config.ts` aliases `next/link`, `next/navigation`, `next/script`.
- `ProjectDeployBoard` is marked deprecated.
- Some frontend logic depends on route path strings.
- Live shared-secret middleware has `// TODO - Move to hmac`.
