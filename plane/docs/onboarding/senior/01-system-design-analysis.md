# System Design Analysis

## Core Architecture

Plane is centered on a Django monolith with frontend/service satellites:

- Django/DRF owns data, permissions, auth/session boundary, public APIs, and task enqueueing.
- React Router apps split surfaces: `apps/web`, `apps/admin`, `apps/space`.
- `apps/live` owns realtime collaboration and document/PDF conversion, delegating auth and persistence to Django.
- Celery handles asynchronous/scheduled work.
- PostgreSQL is the system of record. Redis is cache/pub-sub/support storage. RabbitMQ is broker. S3/MinIO stores assets.

The strong decision is keeping data authority in Django. The constraint is that issue/list behavior is split between Django query shaping and MobX optimistic state.

## Likely Bottlenecks

- Issue list/detail endpoints in `apps/api/plane/app/views/issue/base.py`.
- Relation listing in `IssueRelationViewSet.list()`.
- Cycle analytics in `CycleProgressEndpoint` and `CycleAnalyticsEndpoint`.
- Celery side effects after issue writes.
- Live document persistence through `apps/live/src/extensions/database.ts`.

## Database Usage

Good evidence:

- `Issue.save()` uses PostgreSQL advisory locks for per-project sequence IDs.
- Hot query paths use `select_related`, `prefetch_related`, `Exists`, `Subquery`, `ArrayAgg`, and aggregate annotations.
- Soft delete and conditional uniqueness are consistent.

Risks:

- Query shaping is repeated across issue/archive/relation/cycle/module paths.
- Some counts use correlated subqueries/repeated filters; production-like `EXPLAIN ANALYZE` is needed.
- Bulk updates can bypass model `save()` behavior; safe for dates, risky if copied for state transitions.

I did not verify indexes beyond model constraints. Before scale work, inspect migrations and query plans for issue list, issue detail with expands, relation list, and cycle analytics.

## Caching

Redis cache is configured in `settings/common.py`; decorators live in `utils/cache.py`. Instance/license views use caching. Hot issue/project flows mostly rely on query shaping and frontend state, likely because data is permission-sensitive and highly filtered.

Potential gaps: project metadata, project labels/states/members, and expensive analytics where stale data is acceptable.

## Background Jobs

Celery uses RabbitMQ/AMQP and database-backed beat scheduling. Scheduled tasks in `plane/celery.py` include notifications, traces, hard delete cleanup, issue automation, exporter cleanup, file asset cleanup, API/email logs, page versions, and issue description versions.

I did not find a repo-wide idempotency framework. Retry/crash safety must be assessed task by task.

## Realtime Consistency

Core relational writes are strong through Django/Postgres. Collaborative documents are optimistic/eventual through Hocuspocus/Yjs, persisted back to Django by `apps/live`. Redis coordinates live instances.
