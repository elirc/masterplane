# Side Effects, Async, and Reliability

Side effects are anything beyond returning a value: DB writes, emails, webhooks, cache updates, queue pushes, external API calls. Where they run and how they fail is the reliability story.

## The side-effect map

| Effect | Trigger | Where | Reliability posture |
| --- | --- | --- | --- |
| Activity records | issue write | `bgtasks/issue_activities_task.py` | async; errors swallowed + logged |
| Notifications | activity created | chained from activity task (L1596-1609) | async, second hop |
| Webhooks | model/activity change | `bgtasks/webhook_task.py` | async; retry+backoff, circuit-break |
| Email | invites, deactivations, magic links | `bgtasks/*_email_task.py`, `*_invitation_task.py`, `magic_link_code_task.py` | async |
| Description versioning | issue create/update | `bgtasks/issue_description_version_task.py` | async |
| Recent-visit tracking | issue read | `bgtasks/recent_visited_task.py` | async (write on read) |
| File cleanup | orphaned assets | `bgtasks/file_asset_task.py`, `storage_metadata_task.py` | async cleanup |
| Doc persistence | page edit | `apps/live/src/extensions/database.ts` | debounced 10s |
| Redis origin key | issue activity | `issue_activities_task.py:1533-1536` | ephemeral (600s TTL) |

## Reliability concepts, grounded

**Idempotency** — the same operation applied twice has the same effect as once. The activity task's `bulk_create` (`issue_activities_task.py:1589`) has no visible dedupe key, so a Celery retry could double-insert (investigate). Contrast: a design with an idempotency key on `(issue, field, epoch)` would be safe to retry.

**Retries + backoff + jitter** — the webhook sender configures `autoretry_for=(RequestException,)`, `retry_backoff=600`, `max_retries=5`, `retry_jitter=True` (`webhook_task.py:255-260`). Jitter prevents synchronized retry storms; backoff spaces attempts.

**Circuit breaking** — after 5 failures, the webhook self-disables (`is_active=False`) and emails the owner (`webhook_task.py:363-372`). A lightweight breaker: stop hammering a dead endpoint, tell the human.

**Timeouts** — `requests.post(..., timeout=30)` (`webhook_task.py:333`). Without a timeout, a hung receiver would tie up a worker indefinitely.

**Degradation / fallback** — webhook logs try Mongo, fall back to Postgres (`webhook_task.py:106-141`). A non-critical store being down doesn't break delivery.

**Observability gap** — the activity task swallows *all* exceptions with only `log_exception` (`issue_activities_task.py:1612-1614`). No metric, no dead-letter — a chronic failure is invisible unless someone greps logs. This is the repo's clearest reliability weakness (see `09-reference/risk-register.md`).

## The durability window (live server)

Page edits persist on a **10s debounce** (`apps/live/src/hocuspocus.ts:50`). A crash inside that window loses up to 10s of edits. This is a throughput/durability tradeoff: fewer Postgres writes vs a data-loss window. Shrinking the debounce increases write load; the better fix is incremental Yjs-update persistence with periodic snapshots.

## What's missing (and would be senior-level to add)

- **Outbox pattern**: to guarantee webhook/activity delivery, write an outbox row *in the same transaction* as the issue, and have a relay publish it. Today, if the broker is down at enqueue time, the effect is simply lost.
- **Dead-letter queue**: failed tasks after retries vanish (webhooks deactivate; activities log-and-drop). A DLQ would let operators inspect/replay.
- **Idempotency keys**: on retryable tasks that insert rows.

## Interview angle

- "Design reliable webhook delivery." → retries+backoff+jitter (have it), circuit break (have it), HMAC (have it), + outbox + DLQ + replay protection (missing). (`08-interview-prep/03`, `04` Step 5)
- "How do you make an async job idempotent?" → dedupe key; contrast the activity task's gap.
- "Where do you enforce timeouts and why?" → the 30s webhook timeout; a missing timeout is a worker-exhaustion vector.

## Drill

Take the activity fan-out (`issue/base.py:410-477` → `issue_activities_task.py`). Redesign it so that (a) a broker outage doesn't lose activity, (b) retries don't duplicate rows, (c) chronic failures are visible. Sketch the outbox table, the relay, and the idempotency key. What does each add in complexity?
