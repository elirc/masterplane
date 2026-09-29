# Writing PRs and RFCs

## PR descriptions that get merged

A maintainer reviewing a Plane PR wants to answer five questions fast. Structure the description around them:

```
## What
<one-paragraph summary of the change>

## Why
<the problem / issue link; why this approach>

## How it was tested
<commands run, new tests, manual verification — mark verified vs not>

## Risks & blast radius
<what could break; is it reversible; who's affected>

## Follow-ups
<anything deliberately left out of scope>
```

Example for Ticket 7 (magic-number → enum):
> **What**: Replace the literal `role=5` with `ROLE.GUEST.value` in the issue list guest filter.
> **Why**: `5` is unexplained; the `ROLE` enum already exists (`permissions/base.py:13-17`). Readability + greppability.
> **How tested**: `pytest -m contract plane/tests/contract/app/` (guest list behavior unchanged); typecheck N/A (Python).
> **Risks**: none behavioral — pure rename to a named constant. Confirmed `5` == `ROLE.GUEST.value`.
> **Follow-ups**: grepped for other role literals; none found in this view.

Why this works: it front-loads scope and risk, proves testing, and shows you checked for related instances (contribution realism).

## Commit messages

Follow the repo's convention (check `git log` and `CONTRIBUTING.md`). General rule: imperative subject ≤ 72 chars, a body explaining *why* if non-obvious.
```
fix(issues): scope guest list filter to the requesting user

The guest visibility rule was applied to the page queryset but not the
total-count queryset, so counts leaked other users' issues. Apply the
filter to both.
```

## When to write an RFC (not just a PR)

Write an RFC first when the change: alters a public contract, touches authorization, adds a service or table, changes a cross-cutting pattern, or has a migration. Anything from `06-contribution-practice/03-senior-build-projects.md` warrants one. Small tickets don't.

## RFC template (tailored to this repo)

```
# RFC: <title>

## Problem
<what's broken/missing; evidence with anchors>

## Goals / Non-goals
<what this does and explicitly does not address>

## Proposed design
<the approach; diagrams; which layers change (web/api/live/db)>

## Data model changes
<schema; migration sequence: nullable -> backfill -> constrain;
 soft-delete + partial-uniqueness considerations>

## API / contract changes
<endpoints; is @plane/types affected? external api/v1 affected?>

## Authorization & security
<tenant scoping; new privilege paths; SSRF/XSS surface>

## Reliability & observability
<sync vs async; idempotency; how we'll know it broke>

## Alternatives considered
<at least one, with why it was rejected>

## Migration & rollout
<feature flags; incremental steps>

## Rollback
<how to undo, code and schema>

## Risks & open questions
```

The two sections that separate a senior RFC from a spec: **Alternatives considered** (shows you weighed tradeoffs) and **Rollback** (shows you thought about failure). An RFC with neither reads as "I already decided."

## Worked example: the outbox RFC (skeleton)

- Problem: async effects lost if broker down at enqueue (`views/issue/base.py:410-477`); no evidence trail.
- Non-goals: exactly-once (start with at-least-once + idempotent consumers).
- Design: outbox table written in the issue transaction; polling relay; per-event idempotency key.
- Alternatives: (a) transactional-messaging lib — rejected, heavy new dep; (b) shorter debounce/retry only — rejected, doesn't survive enqueue-time outage.
- Migration: webhooks first, behind a flag.
- Rollback: disable relay, drop tables; existing `.delay()` path untouched during rollout.

## Interview angle

- "Walk me through a PR you're proud of." → use the What/Why/Tested/Risks structure; lead with the problem and the risk you managed.
- "When would you write a design doc vs just code?" → contract/authz/schema/new-service changes; name the RFC sections that matter (alternatives, rollback).
