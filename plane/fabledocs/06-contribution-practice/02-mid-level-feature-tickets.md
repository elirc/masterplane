# Mid-Level Feature Tickets

Twelve cross-layer tickets: each touches schema and/or API and/or UI and tests. **Write a design note before coding** (the template at the bottom). Each includes risk and rollback. Difficulty Medium-Hard; time 1-4 days.

---

## Ticket M1: Issue "reminder" (schema → API → UI → tests)
Story: as a user, I want a reminder date on an issue so I'm notified before it's due.
Design first: new nullable `reminder_at` on Issue; a Celery beat task scanning due reminders; a notification via the existing chain.
Anchors: `db/models/issue.py` (add field), `bgtasks/notification_task.py`, `bgtasks/` beat schedule, `serializers/issue.py`, web issue detail store.
Risk/rollback: additive nullable column → rollback is dropping the column + disabling the beat task. Blast radius: one field, one task.
Tests: model default null; task picks due reminders; notification enqueued.
Interview story potential: "shipped a cross-layer feature with a scheduled job and reused the existing notification fan-out."

## Ticket M2: Bulk archive issues endpoint + UI
Story: as a member, I want to archive multiple issues at once.
Design: a bulk endpoint mirroring `BulkDeleteIssuesEndpoint` (`views/issue/base.py:762-788`); set `archived_at`; fire activities.
Anchors: `views/issue/base.py:762`, `bgtasks/issue_activities_task.py`.
Risk/rollback: reversible (un-archive); guard permission (ADMIN?). Blast radius: one endpoint.
Tests: permission (who can archive), activity emitted per issue, idempotency on already-archived.
Interview story: "added a bulk operation and reasoned about idempotency and permissions."

## Ticket M3: Guest visibility fix — consolidate row-level authz
Story: as a maintainer, I want one place that enforces "guests see only their own issues" so new endpoints can't forget it.
Design: a `visible_to(user, project)` queryset helper; apply in list + counts + any new list endpoint.
Anchors: `views/issue/base.py:299-310`; the split covered in `03-architecture-and-patterns/01`.
Risk/rollback: behavior-preserving refactor; rollback is inlining again. Blast radius: list-like endpoints — migrate incrementally.
Tests: guest sees only own on list *and* count; member sees all.
Interview story: "closed a data-exposure gap by consolidating scattered authorization."

## Ticket M4: Add replay protection to webhook signatures
Story: as an integrator, I want a timestamp in the signed payload so I can reject replays.
Design: include `timestamp` in the signed body and an `X-Plane-Timestamp` header; document receiver verification.
Anchors: `bgtasks/webhook_task.py:305-322`.
Risk/rollback: additive header + field; existing receivers ignoring it still work. Blast radius: one task; coordinate a doc update.
Tests: signature includes timestamp; receiver-side example rejects stale.
Interview story: "hardened webhook security with replay protection without breaking existing receivers."

## Ticket M5: Typed API error normalization end to end
Story: as a frontend dev, I want a consistent `TApiError` from every service.
Design: a `normalizeApiError` in the base service; type the rethrow; migrate a domain's services.
Anchors: `services/api.service.ts`, `services/issue/issue.service.ts:36`.
Risk/rollback: additive; callers can adopt gradually. Blast radius: services layer.
Tests: interceptor maps known error shapes; unknown → safe default.
Interview story: "eliminated `any`-typed errors across the service layer, improving reliability."

## Ticket M6: Outbox for webhook delivery (schema → worker → tests)
Story: as an integrator, I want webhooks delivered even if the broker hiccups.
Design: an `WebhookOutbox` row written in the issue's transaction; a relay task publishing + marking sent; idempotency keys.
Anchors: `views/issue/base.py:410-477`, `bgtasks/webhook_task.py`.
Risk/rollback: new table + relay; feature-flag it; rollback disables the relay and drops the table. Blast radius: moderate — new worker.
Tests: broker-down keeps outbox row; relay delivers on recovery; no duplicate delivery.
Interview story: "designed an outbox to make webhook delivery reliable across broker outages." (Strong system-design story.)

## Ticket M7: Sort-order rebalancing job
Story: as a maintainer, I want reorder to keep working after many drags (float precision).
Design: detect near-equal `sort_order` neighbors; a project-scoped rebalance under the same advisory-lock discipline.
Anchors: `db/models/issue.py:157, 228-232`.
Risk/rollback: rebalance is a pure reordering; rollback is disabling the job. Blast radius: one project at a time.
Tests: after N inserts between two items, rebalance restores spacing without changing visual order.
Interview story: "solved float-rank precision exhaustion with a safe rebalancing strategy." (Classic Linear/Jira problem.)

## Ticket M8: Public serializer audit + minimal space serializer
Story: as a security-conscious maintainer, I want the public (space) API to expose only intended fields.
Design: a dedicated `PublicIssueSerializer` with an explicit allowlist; verify board-gating.
Anchors: `apps/api/plane/space/views/issue.py`, `space/serializers/`.
Risk/rollback: additive serializer; swap in behind a test. Blast radius: public endpoints.
Tests: private fields absent from public responses; board-published gating enforced.
Interview story: "audited a public API surface for field leakage and locked it down."

## Ticket M9: Cache membership/role per request
Story: as an operator, I want fewer permission queries per request.
Design: cache the user's workspace/project roles in a short-TTL Redis key or request-scoped memo; invalidate on membership change.
Anchors: `permissions/base.py`.
Risk/rollback: correctness-sensitive (stale roles) — short TTL + explicit invalidation; feature-flag. Blast radius: authz path (high care).
Tests: role change reflects within TTL; revoked member denied.
Interview story: "cut per-request authorization query load while keeping revocation correct." (Discuss the staleness tradeoff.)

## Ticket M10: Issue activity idempotency keys
Story: as a maintainer, I want retried activity tasks not to duplicate history.
Design: a dedupe key on `(issue, field, epoch, actor)`; unique constraint or upsert.
Anchors: `bgtasks/issue_activities_task.py:1589`.
Risk/rollback: additive constraint + key; backfill not needed. Blast radius: activity table.
Tests: running the task twice creates one row.
Interview story: "made an at-least-once task idempotent with a dedupe key."

## Ticket M11: OpenAPI-generated TS types in CI
Story: as a maintainer, I want CI to fail when the API and `@plane/types` drift.
Design: generate types from drf-spectacular schema; diff against committed types in CI.
Anchors: `urls.py:25-38` (schema wired behind flag), `packages/types`.
Risk/rollback: build-pipeline change; generated types adopted incrementally. Blast radius: CI + types.
Tests: a deliberate serializer rename fails CI.
Interview story: "closed a cross-language contract gap with schema-generated types." (Strong.)

## Ticket M12: Live-server durability — incremental update persistence
Story: as a user, I want fewer than 10s of edits at risk on a live-server crash.
Design: persist Yjs *updates* to Redis synchronously between debounced snapshots; reconstruct on reconnect.
Anchors: `apps/live/src/hocuspocus.ts:50`, `apps/live/src/extensions/database.ts`, `redis.ts`.
Risk/rollback: additive persistence path behind a flag; rollback reverts to debounce-only. Blast radius: live server (careful).
Tests: crash after an edit but before snapshot → edit recovered on reconnect.
Interview story: "shrank a real data-loss window with incremental CRDT-update persistence." (Strong system-design story.)

---

## Design-note template (write before coding)

```
Feature: <name>
Problem & value: <why users/maintainers want it>
Layers touched: schema? API? UI? worker? tests?
Data model change: <fields/tables; nullable? migration plan>
API change: <endpoints, request/response, is it a public contract?>
Authorization: <who can do it; tenant scoping; guest handling>
Side effects: <activities/webhooks/notifications; sync or async>
Risk & blast radius: <what breaks if wrong; is it reversible?>
Rollback: <how to undo, schema and code>
Test plan: <unit + contract + edge cases>
Open questions: <for the maintainer>
```

M3, M6, M9, M11, M12 are the strongest interview stories — they involve a tradeoff a senior would weigh. Do at least one and write its STAR version.
