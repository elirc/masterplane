# Behavioral STAR Stories

Ten worksheets. STAR = Situation, Task, Action, Result. The trick for someone learning a codebase (rather than years on the job): source real stories from the *contribution work you do in this repo* and from *studying a complex codebase*. Fill each in first person after you actually do the ticket/project.

Each worksheet maps to common prompts and ends with a one-line resume bullet. Rehearsal check: under 2 minutes, concrete, ends with impact.

---

## Story 1: Learning a large unfamiliar codebase
Prompts: "Walk me through a complex codebase you learned." / "How do you ramp up?"
Source: studying Plane (this curriculum).
Situation: joined a 6-app, 2-language monorepo (React/MobX + Django + a Node CRDT server). Task: become productive fast. Action: mapped the system top-down (services, ownership, four API mounts), then traced one vertical slice end to end — issue create from MobX store through DRF to the advisory-lock save and the async fan-out. Built a reading order and a glossary to disambiguate terms (Cycle vs Module, Intake vs Triage). Result: could explain any issue flow and located the real authorization logic (a decorator + an in-query filter) within days.
Evidence: the traced flows, the glossary.
Senior-signal: chose a slice and went deep rather than reading breadth-first.
Resume bullet: *Ramped on a 6-service monorepo by tracing an end-to-end vertical slice and documenting its flows and invariants.*

## Story 2: Found and closed a data-exposure gap
Prompts: "Tell me about a bug you found." / "A time you improved security."
Source: Ticket M3 / Kata 1 (guest authz consolidation).
Situation: guest visibility was enforced in the query but split from the role decorator. Task: reduce the risk a new endpoint forgets it. Action: proposed a `visible_to(user, project)` queryset helper applied to list *and* counts; migrated endpoints incrementally with a guest-sees-only-own test on each. Result: a single enforcement point; a class of IDOR-adjacent leaks prevented.
Senior-signal: fixed the *pattern*, not just one endpoint; applied it to the total-count queryset too.
Resume bullet: *Consolidated scattered row-level authorization into one enforcement point, closing a data-exposure gap and adding regression coverage.*

## Story 3: Distinguished a bug from a designed tradeoff
Prompts: "A time you dug into a hard problem." / "When you disagreed with a bug report."
Source: Debugging Scenario 3 (live-server edit loss).
Situation: users reported "lost edits" after a live-server restart. Task: find the cause. Action: traced persistence to a 10s debounce, verified via DB timestamps that the loss window matched, and recognized it as a durability tradeoff, not a code bug. Proposed incremental CRDT-update persistence instead of shrinking the debounce (which would hammer the DB). Result: reframed a "bug" as a design decision with a concrete improvement path.
Senior-signal: didn't "fix" a non-bug; proposed a measured improvement.
Resume bullet: *Diagnosed reported data loss as a persistence-debounce tradeoff and designed incremental update persistence to shrink the window.*

## Story 4: Made an unreliable process observable
Prompts: "A time you improved reliability/operations."
Source: Ticket 9 / Project 2 (task observability).
Situation: a background task swallowed all exceptions with only a log — failures were invisible. Task: make dropped work detectable. Action: added structured context and a failure metric with an alert threshold, starting with the highest-value tasks. Result: chronic failures now surface instead of silently dropping audit history.
Senior-signal: recognized the *observability* gap, not just the one bug.
Resume bullet: *Added metrics and structured logging to silently-failing background tasks, surfacing previously-invisible failures.*

## Story 5: Shipped a cross-layer feature
Prompts: "A feature you built end to end."
Source: Ticket M1 (issue reminders) or M2 (bulk archive).
Situation: users needed [reminders / bulk archive]. Task: deliver across schema, API, UI, and tests. Action: designed an additive nullable column + a scheduled task reusing the existing notification fan-out; wrote unit + contract tests; kept it reversible. Result: a working feature with a small blast radius and a rollback.
Senior-signal: reused existing patterns; planned rollback.
Resume bullet: *Delivered a cross-layer feature (schema→API→UI→tests) reusing existing async infrastructure, with a documented rollback.*

## Story 6: Handled a disagreement in review
Prompts: "Tell me about a conflict with a teammate."
Source: `07-career-and-collaboration/03`.
Situation: a reviewer preferred inlining logic I wanted to extract. Task: resolve without friction. Action: acknowledged their readability point, showed the duplication had already caused a bug, proposed trying the shared helper and reverting if readability suffered. Result: agreed on the helper; kept the relationship intact.
Senior-signal: evidence-based, willing to be wrong, proposed a decision mechanism.
Resume bullet: *Resolved a design disagreement with evidence and a reversible experiment, preserving both code quality and the working relationship.*

## Story 7: Worked under ambiguity
Prompts: "A time requirements were unclear."
Source: any senior project (e.g. Project 3, search).
Situation: "make search better" with no spec. Task: define scope. Action: clarified assumptions (tenant-scoped, ranked, Postgres FTS to avoid new infra), wrote a short RFC with non-goals and alternatives, got alignment before building. Result: a scoped, agreed design instead of a guess.
Senior-signal: reduced ambiguity by writing it down and naming non-goals.
Resume bullet: *Turned an ambiguous "improve search" ask into a scoped RFC with explicit non-goals and a chosen tradeoff.*

## Story 8: Made a mistake and recovered
Prompts: "Tell me about a mistake."
Source: (use a real one from your ticket work) e.g. a migration that locked a table, or an optimistic update without rollback.
Situation: [my change caused X]. Task: fix it and prevent recurrence. Action: [reverted/patched], added the missing safeguard (a rollback / a nullable-then-backfill migration), and a test. Result: fixed, plus a guard so it can't recur.
Senior-signal: owned it, fixed the root cause, added prevention.
Resume bullet: *Owned and remediated a [migration/state] mistake, adding safeguards to prevent recurrence.*

## Story 9: Improved code quality without a rewrite
Prompts: "A time you paid down tech debt."
Source: Ticket 2 / M5 (de-dup base views / typed errors).
Situation: duplicated exception handling / `any`-typed errors. Task: reduce risk without a big-bang change. Action: extracted the shared logic preserving real differences / introduced a typed error and migrated callers incrementally. Result: less drift risk, adopted safely.
Senior-signal: preserved real differences; incremental migration.
Resume bullet: *Reduced duplication and eliminated untyped error handling incrementally, without a risky rewrite.*

## Story 10: Designed for reliability (system design in practice)
Prompts: "A time you designed something for scale/reliability."
Source: Project 1 (outbox) or M6.
Situation: async effects could be lost on a broker outage. Task: guarantee delivery. Action: designed an outbox written in the same transaction, a relay, and idempotency keys; scoped the first rollout to webhooks behind a flag. Result: reliable delivery with a clear rollback and no big-bang risk.
Senior-signal: named the transactional boundary, idempotency, and a phased rollout.
Resume bullet: *Designed a transactional outbox with idempotent delivery to guarantee event delivery across broker outages.*

---

## How to use

Do the ticket/project first, then fill the worksheet with *your actual* numbers and decisions. Rehearse each to under 2 minutes. Map them to the five common prompt families (conflict, ambiguity, mistake, technical tradeoff, leadership) so you have at least one story per family. The interviewer is listening for: a real situation, *your* specific actions, a measurable result, and evidence of judgment (a tradeoff weighed, a risk reduced, a person helped).
