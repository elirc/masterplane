# Systematic Debugging

The method, then five repo-specific scenarios. The method is the transferable skill; the scenarios make it concrete and give you interview-ready narrations.

## The method

1. **Reproduce** — get a reliable trigger before touching code. No repro, no bug.
2. **Narrow** — binary-search the layers. Is it client, network, server, DB, or worker? Cut the search space in half each step.
3. **Hypothesize** — state a specific, falsifiable cause ("the guest filter runs before annotations, so the count is wrong").
4. **Test cheaply** — the fastest probe that confirms/refutes: a log, a breakpoint, a `EXPLAIN`, a single curl.
5. **Fix root cause** — not the symptom. If a count is wrong, fix the query, don't clamp the number.
6. **Add regression coverage** — a test that fails before your fix and passes after. This is what separates a fix from a patch.

The layers in Plane, in narrowing order: React component → MobX store → axios service → Caddy proxy → DRF view (auth → permission → serializer → queryset) → Postgres, with Celery workers and the live/Redis path off to the side.

Tools that actually exist here: browser devtools + React devtools (web); the DEBUG query-count print in `apps/api/plane/app/views/base.py:115-118` (logs `GET - /path of Queries: N`); Django debug toolbar (`urls.py:40-46`, DEBUG only); `pytest -m unit` for fast isolation; live-server logs via `@plane/logger`; Redis CLI for the pubsub/origin keys.

---

## Scenario 1: "A guest sees the wrong issue count on the board"

Reproduction: log in as a project GUEST in a project where `guest_view_all_features` is false; compare the list count to a MEMBER's.

First question: is the bug in the *query* (server) or the *rendering* (client)?

Narrowing path:
1. Check the network response — does the API already return the wrong count, or does the client miscompute it? If the API is wrong → server.
2. On the server, the guest branch filters `created_by=request.user` (`apps/api/plane/app/views/issue/base.py:299-310`). Confirm whether the *total_count_queryset* is filtered too — it is (L310), but verify grouping totals use the filtered copy.
3. If group totals come from `filtered_issue_queryset` (L275) but that copy wasn't guest-filtered, totals would over-count.

Useful probes: the DEBUG query-count print; log the two querysets' `.count()` before pagination.
Likely root cause: a guest-filter applied to one queryset but not its total-count sibling.
Regression test: create a guest + one own + one other issue; assert the guest's list and count both equal 1.
Senior lesson: authorization that lives *inside* a query must be applied to every derived queryset (list, totals, group counts), or one path leaks.
Interview version: "A count was off only for guests. I confirmed it server-side via the response, traced it to a row-level authz filter applied to the list but not the total-count queryset, fixed the query, and added a test asserting both agree."

---

## Scenario 2: "Issue activity is missing for some updates"

Reproduction: update an issue field and check the activity feed; occasionally an entry is missing.

First question: did the task *not run*, or did it *run and drop* the activity?

Narrowing path:
1. Is the Celery worker up and the broker reachable? Check worker logs for the enqueue.
2. If it ran, the mapper dispatch (`issue_activities_task.py:1545-1586`) no-ops on an unknown `type` — check the `type` string passed from the view.
3. The whole task is wrapped in `except Exception: log_exception; return` (`1612-1614`) — a broken field-tracker silently drops activity. Grep the logs for the exception.

Useful probes: worker logs; add temporary structured logging (see Ticket 9) with `issue_id` + `type`.
Likely root cause: an exception in a specific field tracker, swallowed and logged only.
Regression test: unit-test the tracker for the field that fails; assert an `IssueActivity` row is created.
Senior lesson: swallow-and-log hides chronic failures — observability (structured context, metrics on drop rate) is the real fix, not just catching the one bug.
Interview version: "Intermittent missing activity turned out to be a swallowed exception in one field tracker. The bug was one tracker; the *lesson* was that the blanket except had no metrics, so it hid the failure. I fixed both."

---

## Scenario 3: "A page loses the last few seconds of edits after a live-server restart"

Reproduction: edit a page, restart the live server within ~10s, reload the page.

First question: is data lost at the CRDT layer, the debounce, or the DB write?

Narrowing path:
1. Recall the persistence is debounced 10s (`apps/live/src/hocuspocus.ts:50`); writes only hit Postgres after 10s of quiet.
2. If the server dies inside that window, the in-memory Yjs updates since the last store are gone — expected by design.
3. Confirm by checking the DB `description_binary`'s update time vs the edit time.

Useful probes: live-server logs around `storeDocument`; DB row timestamps.
Likely root cause: not a bug — a durability-window tradeoff. The "fix" is a design change (persist Yjs updates incrementally), not a code patch.
Regression consideration: you can't unit-test "server crash" easily; document the window and, if changing it, test incremental persistence.
Senior lesson: distinguish a *bug* from a *designed tradeoff*. Restarting a process to "fix" data loss without understanding the debounce would be the wrong action (see the environment's guidance: verify the signal supports the action).
Interview version: "Reported 'lost edits' was actually the 10s persistence debounce. I quantified the data-loss window and proposed incremental update persistence rather than shrinking the debounce, which would have hammered Postgres."

---

## Scenario 4: "Creating issues is slow under load"

Reproduction: bulk-create issues in one project concurrently; latency climbs.

First question: is the bottleneck the advisory lock, the three async enqueues, or the response re-query?

Narrowing path:
1. The `save()` takes a per-project advisory lock (`db/models/issue.py:211-215`) — concurrent creates *in the same project* serialize. Different projects don't contend.
2. Confirm contention is intra-project: spread creates across projects and see if latency drops.
3. The response builds from a *second* annotated query (`issue/base.py:421-460`) — check the DEBUG query count for that path.

Useful probes: DEBUG query-count print; time the lock wait vs the query.
Likely root cause: intra-project serialization by design; or the heavy re-query.
Regression/mitigation: for bulk import, use a path that batches sequence allocation; for the re-query, consider returning the serializer's own data.
Senior lesson: the lock is correct for human-paced creates and a bottleneck for bulk — the fix depends on the workload, not the code alone.
Interview version: "Create latency under load traced to the per-project advisory lock serializing sequence assignment. Correct for interactive use, wrong for bulk import — so the fix was a separate batched-allocation path, not removing the lock."

---

## Scenario 5: "Webhooks stopped firing for one workspace"

Reproduction: trigger an event; the receiver gets nothing; other workspaces work.

First question: is the webhook *disabled*, *failing to send*, or *blocked by SSRF validation*?

Narrowing path:
1. Check `Webhook.is_active` — after 5 failed deliveries the task self-disables it (`webhook_task.py:363-364`).
2. If active, check `validate_url` (`329-330`) — the URL may resolve to a disallowed IP now (DNS changed).
3. Check the webhook logs (Mongo, falling back to `WebhookLog` in PG — `webhook_task.py:106-141`) for the last response.

Useful probes: the webhook log rows (query *both* Mongo and PG given the fallback); worker logs.
Likely root cause: auto-deactivation after repeated failures, or a URL now failing SSRF re-validation.
Regression test: assert deactivation happens exactly at `max_retries`, and that a deactivation email is queued.
Senior lesson: a self-healing safety mechanism (circuit break) can look like a bug to the user — surfacing *why* it deactivated (the email exists for this) is the UX fix.
Interview version: "One workspace's webhooks went silent. The delivery task had auto-disabled the endpoint after 5 failures — a circuit breaker. I found the deactivation in the logs, and the improvement was making that state visible in the UI, not changing the breaker."

---

## Practice protocol

For each scenario: (1) cover the rubric, (2) write your narrowing path, (3) compare. Then convert two of these into the timed interview format in `08-interview-prep/05-debugging-and-code-review-rounds.md`. The signature of a strong debugger in an interview: reproduce first, narrow by layer, name a *falsifiable* hypothesis, pick the *cheapest* probe, fix the root cause, and add a regression test — and know when the "bug" is actually a designed tradeoff.
