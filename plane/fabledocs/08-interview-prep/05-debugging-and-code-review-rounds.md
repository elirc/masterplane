# Debugging and Code-Review Rounds

Timed interview simulations built from earlier modules. Set a timer, narrate aloud, then check against the rubric. Interviewers judge *process*, not just the answer.

---

## Debugging Round 1 (15 min): "Guests see the wrong count"
Source: `05-quality-engineering/03`, Scenario 1.
Setup (interviewer): "A guest reports the board shows 47 issues but the list only has 12. Where do you start?"
What they're testing: do you reproduce and narrow by layer before guessing?
Strong narration arc:
1. "First I'd confirm the repro and check whether the *API* returns the wrong count or the client miscomputes it — I'd look at the network response."
2. "If the API's total is wrong, I'd look at how the list is authorized for guests. There's a guest filter on the queryset..." (`views/issue/base.py:299-310`)
3. "My hypothesis: the filter is applied to the page but not the total-count queryset." (`base.py:275, 310`)
4. "Cheapest test: log both querysets' counts, or read whether `filtered_issue_queryset` got the guest filter."
5. "Fix the query, then add a regression test asserting list and count agree for a guest."
Interviewer follow-ups: "What if the client was wrong instead?" (check the response first — you already did). "How do you prevent recurrence?" (consolidate the guest filter — `06/02` M3).
Rubric: Strong = reproduces, narrows API-vs-client, falsifiable hypothesis, cheapest probe, regression test. Weak = jumps to "the count code is wrong."

---

## Debugging Round 2 (15 min): "Slow issue creation under load"
Source: `05-quality-engineering/03`, Scenario 4.
Setup: "Bulk-creating issues got slow. Diagnose."
Strong arc: measure first (query count via the DEBUG print) → hypothesize the per-project advisory lock serializes creates (`issue.py:211-215`) → test by spreading creates across projects → conclude it's intra-project serialization (correct for interactive, wrong for bulk) → propose a batched-allocation path, *not* removing the lock.
Follow-ups: "Why not remove the lock?" (race → duplicate sequences). "What else could be slow?" (the post-save re-query, `base.py:421-460`).
Rubric: Strong = measures before changing, distinguishes bug from designed tradeoff, targeted fix. Weak = "remove the lock."

---

## Debugging Round 3 (10 min): "Lost edits after a restart"
Source: `05-quality-engineering/03`, Scenario 3.
Setup: "A page lost its last few seconds of edits after we deployed the live server."
Strong arc: recall the 10s persistence debounce (`hocuspocus.ts:50`) → recognize this is a *designed durability window*, not a code bug → verify via DB timestamps → propose incremental Yjs-update persistence rather than shrinking the debounce.
Rubric: Strong = identifies the tradeoff, doesn't "fix" a non-bug, proposes a real durability improvement. Weak = adds a try/catch somewhere.

---

## Code-Review Round 1 (15 min): the cross-tenant endpoint
Source: `04-code-reading-gym/04`, Kata 1.
Setup: interviewer shows a new `AssigneeIssuesEndpoint` querying `Issue.objects.filter(assignees=user_id)` with no tenant scope.
What they're testing: do you catch the *Blocking* security issue, not just style?
Must-find: **Blocking** — no workspace/project scoping (IDOR); uses `Issue.objects` (leaks drafts/archived). **Important** — no guest filter. **Optional** — pagination.
Strong comment (say it aloud): "Before merge, the query isn't tenant-scoped, so a member of one workspace could read another's issues — that's the blocker. Compare `retrieve` at `issue/base.py:485-490`. Also `issue_objects` would exclude drafts. Happy to pair."
Follow-ups: "How would you prove the IDOR?" (a cross-tenant contract test, `05-quality-engineering/02` Recipe 4).
Rubric: Strong = finds both Blocking issues, kind+specific comment, offers a test. Weak = only comments on style/pagination.

---

## Code-Review Round 2 (15 min): remove-the-lock PR
Source: `04-code-reading-gym/04`, Kata 2.
Setup: a PR removes the advisory lock to "speed up creates."
Must-find: **Blocking** — reintroduces the sequence race. **Important** — measure before optimizing.
Strong comment: "This lock is load-bearing — it's what prevents two concurrent creates from getting the same sequence number. Can we first measure whether the lock or the post-save re-query is the real cost? If it's the lock, a per-project sequence table could beat both without the race."
Rubric: Strong = protects the invariant, asks for measurement, offers an alternative. Weak = approves, or rejects without explaining the race.

---

## Code-Review Round 3 (10 min): the investigate item
Source: `04-code-reading-gym/04`, Kata 9 / `01` Q13.
Setup: a PR touches `dispatch`; you notice `return exc` instead of `return response` (`views/base.py:216-218`).
What they're testing: do you assert a bug without evidence, or confirm first?
Strong comment: "This branch returns the exception object rather than the response `handle_exception` built — that looks wrong, but it may be unreachable in practice. Could we add a test that forces an exception to this branch and asserts the response type, before deciding? If it's reachable, the fix is `return response`."
Rubric: Strong = specific, proposes confirmation before change, doesn't overclaim. Weak = "this is a bug, change it" (overclaims) or misses it.

---

## Running these as a set

A realistic loop might pick one debugging + one review round, 15 min each, with an interviewer interrupting with follow-ups. Practice with a partner playing interviewer using the "follow-ups" lines. Record yourself once — you'll hear whether you reproduce/measure first or jump to conclusions. The single biggest score differentiator at mid-level: **you narrow methodically and you don't claim a bug you haven't confirmed.**
