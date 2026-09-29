# Refactor and Design Katas

Senior katas — each a self-contained exercise with self-grading criteria. Unlike tickets, these have no "right" PR; the deliverable is your *reasoning*. Do them against the real code.

---

## Kata 1: Fix the boundary leak (split authorization)
Task: guest row-level authz lives in the query (`views/issue/base.py:299-310`), separate from the decorator gate. Design a change so a new list endpoint can't forget it.
Deliverable: a design note proposing a `visible_to(user, project)` manager/queryset helper, applied to list + counts.
Self-grade: **Strong** if you apply it to the *total-count* queryset too (`base.py:275, 310`), name the migration order, and identify what breaks if a caller bypasses the helper. **Weak** if you only fix the one endpoint.

## Kata 2: Design the outbox
Task: make webhook delivery survive a broker outage.
Deliverable: schema for `WebhookOutbox`, the relay's read-publish-mark loop, the idempotency key, and where the transactional write hooks in (`views/issue/base.py:410-477`).
Self-grade: Strong if the outbox write is *in the same transaction* as the issue, delivery is idempotent, and you name the retention/GC policy. Weak if the outbox write is a separate transaction (defeats the purpose).

## Kata 3: Split a module (the 1965-line base store)
Task: `apps/web/core/store/issue/helpers/base-issues.store.ts` is huge. Propose a decomposition.
Deliverable: identify cohesive responsibilities (CRUD choreography, grouping/`groupedIssueIds`, parent-stat updates, list maintenance) and a split that keeps the template-method hooks intact.
Self-grade: Strong if your split reduces coupling without breaking the abstract hooks (`fetchParentStats`/`updateParentStats`) and you sequence the refactor to keep tests green throughout. Weak if you split by file size, not responsibility.

## Kata 4: Remove the duplication in base views
Task: `BaseViewSet` and `BaseAPIView` duplicate `handle_exception`, `fields`, `expand` (`views/base.py`).
Deliverable: a mixin/shared-function design that preserves the real differences (the ViewSet's DEBUG print, the different `project_id` logic).
Self-grade: Strong if you preserve *every* behavioral difference and note the ones that must stay divergent. Weak if you merge away a real difference.

## Kata 5: Improve type safety at the network boundary
Task: service catches rethrow `error.response.data` as `any` (`services/issue/issue.service.ts:36`).
Deliverable: a `TApiError` type + `normalizeApiError`, and a plan to migrate callers without a big-bang change.
Self-grade: Strong if inbound errors are treated as `unknown` and narrowed, and the migration is incremental. Weak if you cast to a type without runtime validation.

## Kata 6: Design a safe schema migration
Task: add a required `severity` field to Issue with a default, on a large table.
Deliverable: the nullable→backfill→constrain sequence, why you don't add a NOT NULL default in one step, and how you handle the soft-delete + `@plane/types` contract.
Self-grade: Strong if you split schema and data migrations, add the index concurrently, update TS types + a contract test in lockstep, and give a rollback. Weak if you add a NOT NULL column with a default on a big table in one migration (table lock).

## Kata 7: Reduce N+1 in an expand path
Task: find (or construct) an `?expand=` path that could N+1, and fix it.
Deliverable: identify the missing `prefetch_related`/`Subquery`, compare to the annotation approach at `views/issue/base.py:215-251` and the explicit `Prefetch` in `webhook_task.py:87-91`.
Self-grade: Strong if you *measure* (query count) before/after and choose annotation vs prefetch deliberately. Weak if you add a prefetch without confirming it's the bottleneck.

## Kata 8: Write an RFC
Task: propose one senior project (from `03-senior-build-projects.md`) as an RFC to the maintainers.
Deliverable: use the RFC template in `07-career-and-collaboration/02`. Problem, non-goals, design, alternatives, migration, rollback, risks, open questions.
Self-grade: Strong if you include a *rejected alternative* with a reason and a concrete rollback. Weak if it reads as a spec with no tradeoffs.

## Kata 9: Review a flawed PR (the dispatch bug)
Task: the `dispatch` except branch returns `exc` not `response` (`views/base.py:111-123, 206-218`). Write the review.
Deliverable: a comment that (a) states the concern precisely, (b) proposes how to *confirm* reachability (a test), (c) suggests the fix without assuming it's definitely broken.
Self-grade: Strong if you ask for a test to confirm before demanding a change (it's labeled investigate for a reason) and you're specific about the failure. Weak if you either ignore it or assert it's broken without evidence.

## Kata 10: Design the eventing change (activity idempotency)
Task: make the activity fan-out idempotent under Celery retries.
Deliverable: the dedupe key (`issue, field, epoch, actor`), the constraint/upsert, and what breaks if two legitimately-different activities collide on the key.
Self-grade: Strong if your key distinguishes genuinely different activities and you handle the upsert-vs-unique-constraint tradeoff. Weak if your key would drop real distinct activities.

---

## Meta self-grade

Across these katas, the senior signal is consistent: you **measure before changing**, you **preserve real differences** when de-duplicating, you **confirm before asserting a bug**, you **sequence refactors to keep tests green**, and you **always name the rollback**. If your write-ups do those five things, you're operating at the level these interviews test for.
