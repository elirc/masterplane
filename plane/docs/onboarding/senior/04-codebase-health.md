# Codebase Health

## Debt Inventory

Large/high-complexity files:

- `apps/api/plane/api/views/issue.py`
- `apps/web/core/store/issue/helpers/base-issues.store.ts`
- `apps/api/plane/app/views/issue/base.py`
- Locale files under `packages/i18n/src/locales` are large by nature.

Inconsistent patterns:

- Permission decorators and class permissions both exist.
- Legacy `IssueAttachment` and newer `FileAsset` upload flows coexist.
- Backend says `Issue`; product/frontend says work item.
- React Router app uses Next import shims.

Risky rough edges:

- Base API dispatch returns the exception object after handling it.
- `apps/api/plane/app/views/project/invite.py` appears to call `.role` on a queryset and shadows `project_invitations` before `.delay`; test before touching project invite flows.
- TODOs call out real work: live HMAC, deprecated deploy board, route-path coupling, temporary role/type migrations.

Missing tests:

- Backend pytest structure exists under `apps/api/plane/tests`, but coverage is uneven.
- Live has Vitest tests for PDF/effect utilities.
- Codemods have tests.
- I did not find broad frontend component/integration tests for `apps/web`.

Dependency health:

- I did not run an external registry freshness audit. Do not label dependencies outdated from version strings alone.
- The dependency footprint is broad: Django/DRF/Celery/Redis/RabbitMQ/S3/OpenTelemetry/Scout and React Router/Vite/SWR/MobX/Axios/Hocuspocus/Yjs.
- Run `pnpm outdated`, `pnpm audit`, Python package checks, and security/license scanners before making dependency-risk claims.

## What Works Well

- Domain names are searchable.
- Apps/packages split is clear.
- Serializer validation is common.
- Query code shows real N+1 awareness.
- Issue sequence generation is concurrency-aware.
- Soft deletion and active-row uniqueness are consistent.
- Backend testing docs are useful.
- Live service has clean entry points.

## High Coupling

- Issue list UI across components/hooks/stores/filters/services/backend params.
- Issue lifecycle across serializers, `Issue.save()`, activity/version tasks, optimistic frontend state.
- Asset handling across model/S3/API/editor/metadata tasks.
- Cycle analytics across state groups, estimate type, snapshots, and charts.
