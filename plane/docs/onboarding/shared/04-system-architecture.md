# System Architecture

Plane is a multi-service monorepo. Docker runs backend dependencies and Django services locally; PNPM/Turbo runs TypeScript apps.

## Services

| Service | Path | Local port/process | Responsibility |
| --- | --- | --- | --- |
| Web | `apps/web` | `3000` | Main authenticated Plane app. |
| Admin | `apps/admin` | `3001` | Instance/god-mode setup/config UI. |
| Space | `apps/space` | `3002` | Public/project sharing app. |
| API | `apps/api` | `8000` | Django/DRF API, auth, models, serializers, migrations. |
| Worker | `apps/api/bin/worker` | Celery | Async activity/notification/storage/export/version tasks. |
| Beat | `apps/api/bin/beat` | Celery beat | Scheduled tasks from `apps/api/plane/celery.py`. |
| Live | `apps/live` | `.env.example` sets `3100` | Express/Hocuspocus collaboration, document conversion, PDF export. |
| Proxy | `apps/proxy` | `80`/`443` in prod compose | Caddy routing. |
| Postgres / Redis / RabbitMQ / MinIO | Docker | `5432` / `6379` / AMQP / `9000` | Database, cache/pubsub, broker, object storage. |

```text
Browser
  |-- HTTP + cookies ----------> web/admin/space
  |-- REST + cookies ----------> API
  |-- WebSocket ---------------> live

web/admin/space -> Axios/SWR REST -> API
live -> REST with cookie -> API
live -> Redis pub/sub -> Redis
API -> ORM -> PostgreSQL
API -> cache -> Redis
API -> Celery -> RabbitMQ -> worker/beat
API -> signed upload/download -> S3/MinIO
Caddy -> /, /god-mode, /spaces, /live, /api, /auth, /static, /uploads
```

## Entry Points

- Django root URLs: `apps/api/plane/urls.py`
- App API URLs: `apps/api/plane/app/urls`
- Web routes: `apps/web/app/routes.ts`, `apps/web/app/routes/core.ts`
- Admin routes: `apps/admin/app/routes.ts`
- Space routes: `apps/space/app/routes.ts`
- Live server: `apps/live/src/start.ts`, `server.ts`, `hocuspocus.ts`

## Lifecycle: Create Issue

1. User opens `CreateUpdateIssueModal` in `apps/web/core/components/issues/issue-modal/modal.tsx`.
2. `CreateUpdateIssueModalBase.handleCreateIssue()` in `base.tsx` builds `Partial<TIssue>`.
3. `useIssuesActions()` in `apps/web/core/hooks/use-issues-actions.tsx` chooses the active store action.
4. `ProjectIssues.createIssue()` delegates to `BaseIssuesStore.createIssue()`.
5. `IssueService.createIssue()` posts to `/api/workspaces/:slug/projects/:projectId/:serviceType/`.
6. `apps/api/plane/app/urls/issue.py` routes to `IssueViewSet.create()`.
7. `@allow_permission([ROLE.ADMIN, ROLE.MEMBER])` checks role.
8. `IssueCreateSerializer` validates dates, HTML, state, parent, labels, assignees, estimate.
9. Serializer creates `Issue`, `IssueAssignee`, and `IssueLabel`.
10. `Issue.save()` assigns default state, sequence ID, stripped description, sort order, and creates `IssueSequence`.
11. View queues `issue_activity.delay()`, `model_activity.delay()`, `issue_description_version_task.delay()`.
12. API returns serialized issue; frontend adds it to MobX state and shows a toast.

## Lifecycle: Move Issue Across State

1. User changes state in `IssueProperties` or drag/drop in `use-group-dragndrop.ts`.
2. `updateIssue` goes through `useIssuesActions()`.
3. `BaseIssuesStore.issueUpdate()` performs optimistic local update.
4. `IssueService.patchIssue()` sends PATCH.
5. `IssueViewSet.partial_update()` validates with `IssueCreateSerializer`.
6. `Issue.save()` sets `completed_at` when `state.group == "completed"` and clears it otherwise.
7. API returns `204`; frontend keeps optimistic update.

## Realtime Editing

1. Editor opens WebSocket to `apps/live`.
2. `CollaborationController` hands the socket to Hocuspocus.
3. `apps/live/src/lib/auth.ts` verifies cookie/user by calling API `/api/users/me/`.
4. `Database` extension fetches/stores binary/HTML/JSON document formats through API services.
5. `Redis` extension coordinates collaboration/admin commands across live instances.

## Ops Surfaces

- Redis cache in `settings/common.py`.
- Manual cache decorators in `apps/api/plane/utils/cache.py`.
- Scheduled jobs in `apps/api/plane/celery.py`.
- API logging middleware in `apps/api/plane/middleware/logger.py`.
- Production logging and Scout APM in `apps/api/plane/settings/production.py`.
- API health at `/`; live health at `/health/` under live base path.
