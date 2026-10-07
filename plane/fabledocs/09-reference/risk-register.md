# Risk Register

Risks found while studying the code. **Confidence** distinguishes confirmed patterns from suspicions to investigate. These are teaching/analysis observations from reading the code on 2026-07-11 — not filed issues, and not necessarily bugs. Confirm reachability before acting on any "investigate" item, and check upstream issues before reporting.

> **Status 2026-10-06:** every evidence anchor in the table was re-read against the snapshot commit and still points at the described code (e.g. #5 `return exc` at `views/base.py:123` and `:218`; #6 bare `requests.post(..., timeout=30)` at `webhook_task.py:333`; #14 `CORS_ALLOW_ALL_ORIGINS = True` at `common.py:145` with `CORS_ALLOW_CREDENTIALS = True` at `:137`). No row has been fixed upstream in this snapshot. Related context for #1: issue `destroy` is not admin-only — `@allow_permission([ROLE.ADMIN], creator=True, model=Issue)` at `views/issue/base.py:705` lets creators delete their own issues. Related context for the sequence invariant (Flow 3): `Issue.Meta` has no DB unique constraint on `(project, sequence_id)`, and a `fix_duplicate_sequences` management command exists.

| # | Risk | Evidence (anchor) | Impact | Likelihood | Suggested test | Suggested fix | Confidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Split authorization: guest row-filter lives in the query, separate from the role decorator; a new list endpoint can forget it | `views/issue/base.py:254` (decorator) vs `299-310` (query filter) | Data exposure (guest sees others' issues) | Med | Contract test: new endpoint, guest sees only own on list + count | `visible_to(user, project)` queryset helper applied everywhere incl. totals | **Confirmed pattern** |
| 2 | Activity task swallows all exceptions with only a log — no metric, no DLQ | `bgtasks/issue_activities_task.py:1612-1614` | Silent loss of audit history | Med | Unit: a failing tracker is observable | Structured context + failure metric + DLQ (Ticket 9, Project 2) | **Confirmed** |
| 3 | Async effects lost if broker down at enqueue (no outbox) | `views/issue/base.py:410-477` (`.delay()`), no outbox table | Missing activity/webhooks/notifications | Low-Med | Simulate broker outage; effect lost | Transactional outbox + relay (Project 1) | **Confirmed (design gap)** |
| 4 | Activity `bulk_create` has no dedupe key; Celery retry may duplicate rows | `bgtasks/issue_activities_task.py:1589` | Duplicate history entries | Low | Run task twice, assert one row | Idempotency key `(issue, field, epoch, actor)` (Ticket M10) | **Investigate** |
| 5 | `dispatch` except branch returns `exc` not the built `response` | `views/base.py:111-123`, `206-218` | Malformed error responses in an edge path | Low | Force an exception to this branch, assert response type | `return response` (after confirming reachability) | **Investigate** |
| 6 | Webhook `requests.post` may follow redirects past the SSRF check | `bgtasks/webhook_task.py:333` (no `allow_redirects=False`) | SSRF redirect bypass to internal hosts | Low-Med | Mock a 302 to an internal IP | `allow_redirects=False` or re-validate each hop (Ticket 4) | **Investigate** |
| 7 | Per-request membership queries add DB load/latency | `permissions/base.py:44-78` (`.exists()` per call) | Latency + DB load at scale | Med (at scale) | Load test authz query count | Cache role in session/Redis with short TTL + invalidation (Ticket M9) | **Confirmed** |
| 8 | Float `sort_order` precision exhausts after many reorders between two items | `db/models/issue.py:157, 228-232` | Reorder eventually needs rebalancing | Low (long-term) | Insert N times between two items; observe precision | Rebalancing job / LexoRank-style scheme (Ticket M7) | **Confirmed (known limitation)** |
| 9 | Cross-language type drift: `@plane/types` vs DRF serializers has no compile link | `packages/types` vs `app/serializers/` | Runtime-only failures on field rename | Med | Rename a field, see no TS error | OpenAPI-generated types in CI (Ticket M11) | **Confirmed** |
| 10 | Two layered filter systems (rich filterset + legacy `issue_filters`) | `views/issue/base.py:263-272` | Maintenance burden, inconsistent behavior | Low | — | Consolidate on the rich filterset over time | **Confirmed** |
| 11 | 10s edit-loss window on live-server crash | `apps/live/src/hocuspocus.ts:50` | Up to 10s lost edits | Low | Crash within window, reload | Incremental Yjs-update persistence (Project 4, Ticket M12) | **Confirmed (tradeoff)** |
| 12 | Guest `created_by` filter may lack a supporting index | `views/issue/base.py:309` | Seq scans on a hot path for large projects | Low-Med | `EXPLAIN` the guest list query | Add index if missing (Ticket 8) | **Investigate** |
| 13 | Public (space) endpoints could reuse authenticated serializers and leak fields | `apps/api/plane/space/views/issue.py` | Private field exposure to anonymous users | Low | Assert private fields absent from public response | Dedicated minimal public serializer (Ticket M8) | **Investigate** |
| 14 | CORS falls back to `ALLOW_ALL_ORIGINS` when none configured, with credentials on | `settings/common.py:137-145` | CSRF/credential exposure if misconfigured in prod | Low (config-dependent) | Verify prod config sets an explicit allowlist | Fail-closed if no origins set in production | **Confirmed (config risk)** |

## How to read this

- **Confirmed** = the code demonstrably does this; whether it's a *problem* depends on context (some are deliberate tradeoffs, labeled as such).
- **Investigate** = a suspicion from reading; must be confirmed (usually with a test) before treating as a bug. Do not report these upstream as bugs without confirmation.
- Every row links to a ticket/project/kata elsewhere in the curriculum where the fix is worked out.

## Highest-value to address (if you owned this)

1. **#1 split authorization** — data exposure, clear fix (M3). 
2. **#2 + #3 observability + outbox** — reliability of the whole async layer (Project 1, 2).
3. **#5 + #6** — small correctness/security items worth a quick test-and-fix.

The rest are either deliberate tradeoffs (#8, #11) or scale concerns (#7) worth a design conversation, not an urgent patch.
