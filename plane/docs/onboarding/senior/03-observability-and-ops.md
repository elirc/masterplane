# Observability And Ops

## Logging

API request logging:

- `RequestLoggerMiddleware` in `apps/api/plane/middleware/logger.py`.
- Logger: `plane.api.request`.
- Fields: path, method, status, duration, remote address, user agent, user ID.
- Skips root `GET /` health checks.

API token logging:

- `APITokenLogMiddleware`.
- Logs request/response data through `process_logs.delay(...)`.
- Binary bodies are replaced with markers.

Production logging:

- `apps/api/plane/settings/production.py` configures JSON console logs and rotating exception files.
- Scout APM is wired through `scout_apm.django`.

Live:

- Uses `@plane/logger`.
- Health endpoint returns status, timestamp, version.

## Health Checks

API:

- `apps/api/plane/web/urls.py` maps root path to `health_check`.
- `apps/api/plane/web/views.py` returns `{"status": "OK"}`.

Live:

- `apps/live/src/controllers/health.controller.ts`.
- Route `/health/` under `LIVE_BASE_PATH`.

## Error Tracking

The repo has `log_exception` and production `plane.exception` logging. Scout APM can be enabled. I did not find server-side Sentry config in inspected backend settings; frontend Sentry env vars are present through Turbo/global env.

## Debugging A Slow API Endpoint

1. Find endpoint/status/duration in `plane.api.request`.
2. Reproduce with `DEBUG=1`; base dispatch prints query count.
3. Inspect view queryset, starting in `apps/api/plane/app/views/issue/base.py` for issue paths.
4. Run `EXPLAIN ANALYZE` with same filters.
5. Check `fields`/`expand`; relation expands change prefetch behavior.
6. Check Redis cache only if endpoint uses `cache_response()`.
7. Check Celery queues if API is fast but side effects are late.

## Observable Today

Visible:

- API request latency/status logs.
- API token logs.
- Worker logs.
- API/live health.
- Scout APM when enabled.

Weak or missing from inspected code:

- App metrics counters/histograms.
- Queue depth instrumentation.
- Query performance budgets/tests.
- Health checks for DB, Redis, RabbitMQ, MinIO, or live persistence.
- Request ID propagation across API/live/worker.

## Ops Additions

- Dependency health endpoint with DB/Redis/RabbitMQ/S3 checks.
- Request IDs across proxy/API/live/worker.
- Celery queue depth and failed-task metrics.
- Slow-query instrumentation for issue/cycle endpoints.
- Live document persistence health probe.
