# Code Review Mindset

## The five review layers (in order)

Review in passes, cheapest question first:

1. **Does it work?** Does the code do what the PR says? Run it / read the test.
2. **Is it correct?** Edge cases, error paths, concurrency, the failure modes.
3. **Will it stay correct?** Does it establish or break an **invariant**? Is there a test that pins the behavior so a future change can't silently break it?
4. **Does it fit?** Does it follow the repo's existing patterns (service layer, decorator authz, soft-delete, optimistic store), or invent a parallel one?
5. **Is it kind to future maintainers?** Naming, comments that state constraints, no surprise coupling.

Juniors stop at layer 1. Mid-level reviewers reach layer 3. Senior reviewers live at 3-5 and can articulate *why* a pattern deviation matters.

## Repo-specific review checklist

For a Plane PR, ask:
- **Tenant scoping**: are object lookups scoped to workspace/project? (IDOR — `views/issue/base.py:485-490` is the pattern.)
- **Authz completeness**: if guests are allowed, is the row-level filter applied to list *and* counts? (`base.py:299-310`.)
- **Manager choice**: `Issue.objects` vs `issue_objects` — is the visibility intended?
- **Async correctness**: side effects enqueued, not blocking the request? Idempotent under retry?
- **Optimistic UI**: does a store mutation have a rollback on failure? (`base-issues.store.ts:554-588`.)
- **Contract changes**: does this rename/remove a serialized field the frontend or external API depends on?
- **Validation boundary**: is user HTML/URL/file validated server-side?
- **Tests**: unit for logic/invariants, contract for endpoint behavior; does the test actually exercise the changed path?
- **Performance**: new filter on an indexed column? N+1 in an expand path?

## Calibrate severity

- **Blocking**: correctness/security bugs, IDOR, missing rollback, public-contract breakage. Must fix.
- **Important**: performance on a hot path, missing tests for risky logic, pattern deviation with real cost. Should fix.
- **Optional**: naming, minor duplication, style. Nice-to-have; don't block on these.

Blocking a PR on an Optional issue is a classic junior-reviewer mistake — it burns goodwill and slows the team. Separate "I'd prefer" from "this is wrong."

## Kind, specific review language

The formula: **assume good intent + name the exact thing + point at the pattern + offer a path.**

Weak: "This is wrong." / "Why didn't you scope this?"
Better: "Nice, this is close. One blocker before merge: the lookup isn't scoped to the workspace, so it could return another tenant's data — compare `retrieve` at `issue/base.py:485-490`. Want to pair on it?"

Weak: "Add tests."
Better: "Could we add a contract test that a guest gets 403 here? There's a `session_client` fixture and `ProjectMemberFactory(role=ROLE.GUEST.value)` that make it a few lines."

Praise the good, too — "the rollback handling here is exactly right" reinforces the pattern.

## Reviewing as learning

Reading others' PRs is the fastest way to learn a codebase. For each PR you review, ask "what pattern is this, and where else does it appear?" — that's how the review katas (`04-code-reading-gym/04`) train you.

## Interview angle

Code-review rounds are common in mid-level loops. What they test: can you find the *Blocking* issue (not just style), and can you communicate it kindly and specifically? Practice with the review katas; narrate your severity reasoning aloud. (`08-interview-prep/05`.)
