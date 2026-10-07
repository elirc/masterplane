# Architecture Critique

Written as if I owned this codebase for three months. Strengths first (so you can defend the design), then risks with confidence labels, then a prioritized change list with migration + test strategy. This file doubles as system-design interview prep — see `08-interview-prep/04`.

## Strongest design choices

1. **Real-time editing as a separate service** (`apps/live`). Carving CRDT/WebSocket state off the request/response API is textbook boundary-splitting on differing constraints. It keeps the Django API stateless and lets the collaboration server scale independently. *Defend this in any interview.*
2. **Unbypassable persistence invariants.** Sequence assignment lives in `Issue.save()` under an advisory lock (`db/models/issue.py:206-236`), so no caller can create an issue without a valid sequence. (The caveat: `QuerySet.bulk_create` skips `save()`. A 2026-10-06 grep found no `Issue.objects.bulk_create` outside tests and migrations, and every `Issue.objects.create` goes through `save()`. Still, there is no DB constraint behind the lock — see Flow 3 in `01-codebase-cartography/05-key-flows.md`.) Invariants enforced at the lowest layer can't be forgotten by a new endpoint.
3. **Uniform base-model mixins.** Audit fields + soft-delete + change-tracking across ~31 models (`db/mixins.py`) means consistent behavior for free, and a single place to change the policy.
4. **Defense-in-depth on outbound webhooks.** HMAC signing + send-time SSRF re-validation + retry/backoff/jitter + circuit-break (`bgtasks/webhook_task.py`). This is more careful than most codebases.
5. **Tenant-scoped lookups as IDOR defense.** Object queries filter workspace+project from the URL, so id-guessing across tenants fails structurally.
6. **Sparse fieldsets** (`?fields=`/`?expand=`, `views/base.py:138-146`) — a pragmatic payload-control mechanism without GraphQL's complexity.

## Risks and tradeoffs

| Risk | Evidence | Confidence | Impact |
| --- | --- | --- | --- |
| Split authorization (decorator + in-query) can leak on new endpoints | `views/issue/base.py:254` vs `299-310` | Confirmed pattern | Data exposure if a new list endpoint forgets the query filter |
| Activity task swallows all errors, no metric/DLQ | `issue_activities_task.py:1612-1614` | Confirmed | Silent loss of audit history |
| Async effects lost if broker down at enqueue | no outbox; `.delay()` at `issue/base.py:410-477` | Confirmed (design gap) | Missing activity/webhooks/notifications |
| Possible non-idempotent activity inserts on retry | `bulk_create` w/o dedupe key `L1589` | Investigate | Duplicate history rows |
| `dispatch` returns `exc` not `response` in except branch | `views/base.py:111-123, 206-218` | Investigate | Malformed error responses in an edge path |
| `requests.post` may follow redirects past SSRF check | `webhook_task.py:333` (no `allow_redirects=False`) | Investigate | SSRF redirect bypass |
| Per-request membership queries add latency | `permissions/base.py` `.exists()` per call | Confirmed | Extra DB load at scale |
| Float `sort_order` precision exhaustion | `issue.py:157, 228-232` | Confirmed (known limitation) | Reorder eventually needs rebalancing |
| Cross-language type drift (TS vs DRF) | `@plane/types` vs serializers | Confirmed | Runtime-only failures on field rename |
| Two filter systems layered | `views/issue/base.py:263-272` | Confirmed | Maintenance burden, inconsistent behavior |
| 10s edit-loss window on live crash | `hocuspocus.ts:50` | Confirmed (tradeoff) | Up to 10s lost edits |

See `09-reference/risk-register.md` for the full table with suggested tests/fixes.

## What I'd change, in priority order

### 1. Consolidate guest/row-level authorization (High value, Medium effort)
**Why**: the split between decorator and query is the highest data-exposure risk. **Approach**: a permission-aware queryset helper (e.g. `Issue.objects.visible_to(user, project)`) that encapsulates the guest filter, applied everywhere including total-count querysets. **Migration**: introduce the helper, migrate endpoints one at a time, keep the decorator for coarse gating. **Tests**: for each endpoint, a guest-sees-only-own test on both the list and its count. **Blast radius**: touches list-like endpoints; incremental.

### 2. Add observability + a DLQ to the activity fan-out (High value, Medium effort)
**Why**: silent audit loss is both a product and a compliance risk. **Approach**: structured logging with `issue_id`/`type`, a failure metric, and route exhausted tasks to a dead-letter table for replay. **Migration**: additive; wrap existing tasks. **Tests**: assert a failing tracker increments the metric and lands in the DLQ. **Blast radius**: low (additive).

### 3. Introduce an outbox for critical effects (High value, High effort)
**Why**: guarantees webhook/notification delivery across broker outages. **Approach**: write an outbox row in the issue's transaction; a relay publishes and marks sent; receivers use idempotency keys. **Migration**: start with webhooks only (highest external-trust need). **Tests**: broker-down scenario keeps the outbox row; relay delivers on recovery. **Blast radius**: schema + a relay worker; scoped if limited to webhooks first.

### 4. Generate TS types from the OpenAPI schema (Medium value, Medium effort)
**Why**: closes the cross-language contract gap. **Approach**: drf-spectacular is already wired (`urls.py:25-38`); generate `@plane/types` (or a subset) from the schema in CI. **Migration**: generate alongside hand-written types, diff, then switch. **Tests**: CI fails if generated types drift. **Blast radius**: build pipeline.

### 5. Fix/confirm the `dispatch` except branch and webhook redirects (Low effort, correctness)
**Why**: both are small, both are latent correctness/security issues. **Approach**: write a test that reaches each branch; fix `return exc` → `return response`; set `allow_redirects=False`. **Blast radius**: tiny, but verify no integration depends on redirects.

## Interview framing

If asked "critique this architecture," lead with a strength (separate live service), then name *one confirmed risk with evidence* (split authz), then propose a *scoped* fix with a migration and test plan. That arc — strength → evidenced risk → scoped, reversible fix — is exactly the senior signal. Avoid: listing every nit, proposing a rewrite, or claiming a bug without evidence.

## Drill

Write your own version of the "what I'd change in 3 months" list *before* reading mine, using only the code. Then compare. You're strong if your top-3 overlaps and you added at least one risk I missed with a real anchor.
