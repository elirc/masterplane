# Senior Build Projects

Six substantial projects (2 days-4 weeks) with full design docs. These are things a Plane maintainer might actually accept — realistic scope, clear value, careful rollout. Each is a portfolio piece and a deep interview story.

---

## Project 1: Reliable event delivery (outbox + DLQ + replay)
**Time**: 2-3 weeks. **Value**: today, async effects (activity, notifications, webhooks) are lost if the broker is down at enqueue, and failures are invisible.

Problem statement: guarantee at-least-once delivery of critical events with visibility into failures.
Design checklist:
- Outbox table written in the issue's transaction (`views/issue/base.py:410-477` is the current enqueue site).
- A relay worker reading unsent outbox rows, publishing, marking sent.
- Idempotency keys so receivers/consumers dedupe.
- A dead-letter table for exhausted deliveries + a replay CLI.
Architecture decisions: outbox vs transactional-messaging library; polling relay vs LISTEN/NOTIFY; per-event-type vs unified outbox.
Likely files: new `db/models/outbox.py`, new `bgtasks/outbox_relay.py`, changes at each `.delay()` site, `webhook_task.py`.
Migration plan: start with webhooks only (highest external-trust); add activity/notifications later.
Test plan: broker-down keeps rows; relay delivers on recovery; duplicate-delivery prevented; DLQ replay works.
Security plan: outbox rows may contain payloads — respect soft-delete/retention.
Rollout/rollback: feature-flag per event type; rollback disables relay, drops tables.
Open questions: retention policy for delivered rows; ordering guarantees.
Stretch: exactly-once via consumer idempotency + dedupe store.

---

## Project 2: Observability platform for background tasks
**Time**: 1-2 weeks. **Value**: the activity task swallows errors silently (`issue_activities_task.py:1612-1614`); operators can't see dropped work.

Problem statement: make every background task's success/failure observable and alertable.
Design checklist:
- A task wrapper/decorator emitting start/success/failure metrics with labels (task name, workspace).
- Structured context on every exception (issue_id, type).
- Alert thresholds on failure rate.
- A dashboard (or documented queries) for task health.
Architecture decisions: decorator vs Celery signals; metric backend (statsd/Prometheus via existing infra).
Likely files: a shared `bgtasks/instrumentation.py`, applied across `bgtasks/*`.
Migration: additive; wrap tasks incrementally, highest-value first (activity, webhook, notification).
Test plan: a failing task increments the failure metric and logs context.
Rollout/rollback: additive; low risk.
Open questions: cardinality of labels; sampling.
Stretch: distributed tracing web→API→worker using the existing `x-request-id`.

---

## Project 3: Full-text issue search
**Time**: 2-4 weeks. **Value**: current search is likely ILIKE-based (`views/search/`); doesn't scale or rank well.

Problem statement: fast, ranked, tenant-scoped full-text search over issues (name + description).
Design checklist:
- Postgres FTS (tsvector/GIN) vs an external engine (Elastic/Meili). Start with Postgres FTS to avoid new infra.
- A generated tsvector column maintained on write (or via trigger); GIN index.
- Tenant scoping baked into every query (IDOR).
- Ranking + highlighting.
Architecture decisions: FTS column vs separate index service; sync-on-write vs async reindex.
Likely files: migration adding tsvector + GIN, `views/search/`, `db/models/issue.py` (maintain vector on save — note `description_stripped` already exists at `issue.py:138`, a natural FTS source).
Migration: add column nullable, backfill async, add index concurrently, then switch search path.
Test plan: relevance ordering; tenant isolation; description updates reflected.
Performance plan: measure GIN index size and query latency at scale; `description_stripped` avoids re-parsing HTML.
Rollout/rollback: feature-flag the new search path alongside the old.
Stretch: search across cycles/modules/pages; typo tolerance.

---

## Project 4: Live-server durability + horizontal scale hardening
**Time**: 2-3 weeks. **Value**: 10s data-loss window on crash; multi-instance coordination is Redis-based but untested under partition.

Problem statement: reduce edit-loss to near-zero and verify multi-instance correctness.
Design checklist:
- Persist Yjs updates incrementally to Redis between snapshots; reconstruct on reconnect.
- Snapshot to Postgres on the existing debounce.
- Test multi-instance handoff + force-close (`extensions/redis.ts`, `force-close-handler.ts`).
Architecture decisions: update-log vs shorter debounce; snapshot cadence; Redis persistence guarantees.
Likely files: `apps/live/src/extensions/{database,redis,force-close-handler}.ts`, `hocuspocus.ts`.
Migration: additive persistence path behind a flag.
Test plan: crash-after-edit recovers on reconnect; two instances converge; oversized doc still force-closes.
Rollout/rollback: flag; revert to debounce-only.
Open questions: Redis memory pressure from update logs; GC of old updates.
Stretch: offline editing with reconnect merge.

---

## Project 5: Audit-log/activity API + export
**Time**: 1-2 weeks. **Value**: activity data exists (`IssueActivity`) but a clean, paginated, filterable audit API + export would serve compliance and integrations.

Problem statement: expose a tenant-scoped, filterable audit trail with export.
Design checklist:
- A paginated activity endpoint (by issue/project/actor/date).
- Export via the existing exporter infra (`bgtasks/export_task.py`, `views/exporter/`).
- Tenant scoping + role gating.
Architecture decisions: reuse the exporter pattern; streaming vs batch export.
Likely files: `views/analytic/` or a new `views/activity/`, `bgtasks/export_task.py`.
Test plan: filters, pagination, tenant isolation, export contents.
Security plan: audit data can be sensitive — role-gate (admins?).
Rollout/rollback: additive endpoint.
Stretch: webhook on activity for SIEM integration (reuse webhook infra).

---

## Project 6: API-key scoped permissions (fine-grained external API)
**Time**: 2-3 weeks. **Value**: the external `api/v1/` uses API keys; scoping them (read-only, project-limited) improves security for integrations.

Problem statement: let workspace admins issue API keys with limited scopes.
Design checklist:
- Scope model on the API key (read/write, resource types, project allowlist).
- Enforcement in the external API base view (`api/views/base.py`).
- UI to create/manage scoped keys.
Architecture decisions: scope granularity; how enforcement composes with existing role checks.
Likely files: `db/models/api.py` (APIToken), `api/views/base.py`, admin/web key management UI.
Migration: add scope fields nullable (default = full access → backward compatible).
Test plan: a read-only key can't write; a project-scoped key can't touch other projects.
Security plan: this *is* the security feature — default-deny on unknown scopes.
Rollout/rollback: existing keys default to full scope (no behavior change); new keys opt into limits.
Stretch: per-key rate limits (throttles already keyed on API key, `api/views/base.py:62-75`).

---

## How to use these

Pick one that matches a gap you want to own. Write the full design doc (expand the checklist), get it reviewed (even by a peer), then build a vertical slice. Projects 1, 4, and 6 produce the strongest senior interview narratives — a real tradeoff, a migration plan, and a rollback story. Feed each into a STAR worksheet (`08-interview-prep/06`).
