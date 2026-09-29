# Observability and Operations

The operating question for every flow: **"how would I know this broke?"** If the answer is "a user emails us," you have an observability gap.

## What exists

- **Structured logging**: `@plane/logger` on the Node side (`apps/live` uses `logger`/`loggerMiddleware`, `server.ts:17, 63`); `plane.utils.exception_logger.log_exception` and per-module loggers on the Python side (e.g. `logging.getLogger("plane.worker")`, `webhook_task.py:84`).
- **Error tracking**: Sentry is wired via env (`turbo.json` globalEnv `SENTRY_*`, `VITE_SENTRY_*`) across apps.
- **Request instrumentation**: the DEBUG dispatch prints per-request query counts (`views/base.py:115-118`) — dev-only but a great local signal.
- **Health checks**: `apps/live/src/controllers/health.controller.ts`; the proxy/compose likely health-check services (confirm in `docker-compose.yml`).
- **Webhook delivery logs**: every webhook attempt is logged with request/response/retry count to Mongo (fallback Postgres) — `webhook_task.py:94-141`. This is genuinely good delivery observability.
- **Request IDs**: the live server propagates `x-request-id` (`lib/auth.ts:69`) for tracing a WS connection.

## The gaps (where "how would I know" fails)

1. **The activity fan-out swallows errors** (`issue_activities_task.py:1612-1614`) — `log_exception` only, no metric, no alert. A chronic failure loses audit history silently. This is the top observability gap (see `risk-register.md`, Ticket 9).
2. **Lost effects on broker outage** — no outbox, so if RabbitMQ is down at enqueue, the effect vanishes with no trace.
3. **No dead-letter visibility** — exhausted webhook retries deactivate the webhook and email the owner (good), but failed activity/notification tasks just disappear.

## "How would I know it broke?" per flow

| Flow | Signal today | Gap |
| --- | --- | --- |
| Issue create | 500 → Sentry; 201 otherwise | if async tasks fail, create still 201 — invisible |
| Activity/notification | worker logs only | no metric; swallowed errors |
| Webhook | delivery log (Mongo/PG) + deactivation email | replay protection, DLQ |
| Page edit | live-server logs; broadcastError to client on fetch/store failure (`database.ts:68, 117`) | 10s data-loss window unobservable to ops |
| Auth | Sentry; rate-limit 429s | — |

Note the live server *does* surface user-facing errors well: `broadcastError` tells the client "Unable to load/save the page" (`database.ts:68, 117`) and force-closes on oversized docs. That's better UX-observability than the silent activity task.

## Deploy and rollback

- **Topology**: docker-compose services (web/admin/space/api/worker/beat/live + infra), fronted by Caddy (`apps/proxy`). A one-shot `migrator` service runs migrations on deploy.
- **Migrations**: run by the `migrator` container; forward-only by convention. **Rollback** of a schema migration is risky — prefer additive migrations (nullable-then-populate-then-constrain) so a rollback of *code* doesn't require a rollback of *schema* (see `03-architecture-and-patterns/02`).
- **Blast radius of a bad deploy**: because the three frontends and the API/live are separate deployables, a bad web build doesn't take down the API or live editing. This is an operational upside of the split.

## What I'd add (senior opermunication)

- A metric on dropped background tasks + an alert threshold.
- A dead-letter table for exhausted tasks with a replay tool.
- Structured context (issue_id, workspace, type) on every swallowed exception.
- Distributed tracing spanning web → API → worker → live (request-id already exists on the live side; extend it).

## Interview angle

- "How would you know if notifications silently stopped?" → today you wouldn't reliably; the fix is metrics + DLQ on the fan-out. Naming this gap *from reading the code* is a strong senior signal.
- "How do you make deploys safe?" → separate deployables (small blast radius), additive migrations, migrator as a discrete step, health checks.

## Drill

Pick the notification flow. Design the minimal observability to answer "are notifications being delivered?" without over-engineering: what one metric, one log field, and one alert would you add, and where (`issue_activities_task.py` / `notification_task.py`)?
