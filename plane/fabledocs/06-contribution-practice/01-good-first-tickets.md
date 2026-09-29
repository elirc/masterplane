# Good First Tickets

Eighteen junior-sized tickets spread across the repo (web, API, live, tests, docs). Each is real work with a small **blast radius**, following an existing pattern. These are *practice framings* generated from studying the code — confirm against the current tree and open issues before proposing any upstream. Difficulty and time are for a junior building mid-level skills.

Template reminder: read the anchors first, follow the existing pattern, and be able to answer "why would a maintainer reject this?"

---

## Ticket 1: Add a runtime-typed error shape to `IssueService` catches
Difficulty: Easy — Est: 2-3h. Skills: TS types, error handling.
Story: As a developer, I want `createIssue`'s rejection to carry a known type so callers stop treating it as `any`.
Why good: `issue.service.ts:36` rethrows `error.response.data` untyped; a small type improves every caller. Blast radius: one file + a type.
Read first: `apps/web/core/services/issue/issue.service.ts:32-60`, `apps/web/core/services/api.service.ts:25-35`.
Files touched: `issue.service.ts`, a shared `TApiError` in `packages/types`.
Plan: 1) define `TApiError` (message/error/status). 2) narrow in `.catch`. 3) update one caller to use it.
What could go wrong: server error shapes aren't uniform — over-narrowing hides real fields. Suggested checks: grep other services' catch blocks for the actual shapes.
Review questions: is the type honest about optional fields? Interview story potential: "I tightened a boundary type that was silently `any`, catching a class of bugs."

## Ticket 2: Extract the duplicated `handle_exception` in the two base views
Difficulty: Medium — Est: 3-4h. Skills: DRY, Python inheritance.
Story: As a maintainer, I want one exception-mapping implementation so behavior can't drift between `BaseViewSet` and `BaseAPIView`.
Why good: `apps/api/plane/app/views/base.py:70-109` and `167-204` are near-identical. Small, safe, high-clarity win.
Read first: both blocks; note the tiny differences (the ViewSet variant prints in DEBUG).
Files touched: `apps/api/plane/app/views/base.py`.
Plan: 1) move the mapping to a shared mixin/function. 2) both classes call it. 3) preserve the DEBUG print difference explicitly.
What could go wrong: the two aren't byte-identical — merging must not drop a branch. Suggested checks: diff the two before/after.
Review questions: did you change any status code? Interview story potential: "removed duplicated error handling that could have drifted."

## Ticket 3: Add a regression test for the per-project sequence invariant
Difficulty: Medium — Est: 4-5h. Skills: pytest, concurrency reasoning.
Story: As a maintainer, I want a test proving two creates in one project get distinct sequence numbers.
Why good: the advisory-lock logic (`db/models/issue.py:206-236`) is critical and (per verification-log) not confirmed to have a concurrency test.
Read first: `db/models/issue.py:206-236`, `apps/api/plane/tests/conftest.py`, `tests/unit/models/`.
Files touched: `apps/api/plane/tests/unit/models/test_issue*.py`.
Plan: 1) factory two issues in one project. 2) assert `sequence_id` distinct and gapless-ish. 3) (stretch) simulate concurrency.
What could go wrong: true concurrency is hard in a test DB; a serial test still guards the +1 logic. Suggested checks: run `pytest -m unit`.
Review questions: does the test actually exercise the lock path (`_state.adding`)? Interview story potential: "wrote a regression test for a concurrency invariant."

## Ticket 4: Document and default the webhook redirect behavior
Difficulty: Medium — Est: 3h. Skills: HTTP, security.
Story: As a security-conscious maintainer, I want `requests.post` to not silently follow redirects to internal hosts.
Why good: `webhook_task.py:333` posts without `allow_redirects=False`; a 302 could bypass the SSRF check at `329-330` (investigate → fix).
Read first: `apps/api/plane/bgtasks/webhook_task.py:328-374`, `plane/utils/ip_address.py`.
Files touched: `webhook_task.py`.
Plan: 1) confirm current redirect behavior. 2) set `allow_redirects=False` or re-validate each hop. 3) test with a redirecting mock.
What could go wrong: some legitimate endpoints redirect — coordinate with maintainers before changing default. Suggested checks: mock a 302 to an internal IP.
Review questions: does this break existing integrations? Interview story potential: "closed an SSRF redirect-bypass gap in webhook delivery."

## Ticket 5: Add `data-testid`s to the issue create form
Difficulty: Easy — Est: 2h. Skills: React, testability.
Story: As a test author, I want stable selectors on the create-issue form.
Why good: enables future integration tests; zero behavior change.
Read first: `apps/web/core/components` issue create form; `apps/web/tests/`.
Files touched: the form component(s).
Plan: add `data-testid` to inputs/submit; document naming.
What could go wrong: inconsistent naming. Suggested checks: `pnpm check:types`, visual smoke.
Review questions: naming convention consistent? Interview story potential: "made a critical form testable."

## Ticket 6: Add a health-check assertion test for the live server
Difficulty: Easy — Est: 2h. Skills: vitest, Express.
Story: As a maintainer, I want the health controller covered.
Why good: `apps/live/src/controllers/health.controller.ts` is small and testable; `apps/live` already uses vitest.
Read first: `health.controller.ts`, `apps/live/tests/`.
Files touched: a new test under `apps/live/tests/`.
Plan: mount the controller, assert 200 + shape.
What could go wrong: DI of the hocuspocus arg — use `resetInstance`. Suggested checks: `pnpm --filter live test`.
Interview story potential: "added coverage to a service's health endpoint."

## Ticket 7: Replace a magic role number with the ROLE enum
Difficulty: Easy — Est: 1-2h. Skills: readability.
Story: As a reader, I want `role=5` replaced with `ROLE.GUEST.value`.
Why good: `apps/api/plane/app/views/issue/base.py:304` uses the literal `5`; the enum exists (`permissions/base.py:13-17`).
Read first: both anchors.
Files touched: `issue/base.py` (and any other literal role usages you find).
Plan: import ROLE, replace literals, grep for more.
What could go wrong: some literals aren't roles — verify each. Interview story potential: "replaced magic numbers with a named enum across a view."

## Ticket 8: Add missing indexes note to a risk-tracked query
Difficulty: Medium — Est: 3h. Skills: DB performance.
Story: As a maintainer, I want to confirm indexes back the guest `created_by` filter.
Why good: `issue/base.py:309` filters `created_by=user`; verify an index exists or propose a migration.
Read first: `issue/base.py:299-310`, `Issue` model Meta, migrations.
Files touched: possibly a migration; otherwise a doc note.
Plan: check `EXPLAIN` mentally/locally; propose index if missing.
What could go wrong: adding an index has write cost — justify it. Interview story potential: "found a filter without index support and proposed a migration."

## Ticket 9: Normalize log messages in `issue_activity`
Difficulty: Easy — Est: 2h. Skills: observability.
Story: As an operator, I want the swallowed exception in `issue_activity` to log with context (issue_id, type).
Why good: `issue_activities_task.py:1612-1614` logs bare; adding context aids debugging. Behavior unchanged.
Read first: the task's except block.
Files touched: `issue_activities_task.py`.
Plan: pass structured context to `log_exception`.
What could go wrong: don't leak PII into logs. Interview story potential: "improved observability on a silently-failing background task."

## Ticket 10: Add a unit test for `ChangeTrackerMixin.has_changed`
Difficulty: Easy — Est: 2h. Skills: pytest, model mixins.
Story: As a maintainer, I want the dirty-checking mixin covered for deferred-field and reset behavior.
Why good: `mixins.py:92-221` has documented edge cases (deferred fields, post-save reset) worth pinning.
Read first: `mixins.py:126-221`.
Files touched: `tests/unit/models/`.
Plan: instantiate a model, change a field, assert `has_changed`/`changed_fields`; test post-save reset.
What could go wrong: deferred-field case needs `.only()`. Interview story potential: "tested a dirty-tracking mixin's tricky reset semantics."

## Ticket 11: Add `allow_redirects`/timeout consistency doc for outbound HTTP
Difficulty: Easy — Est: 2h (docs). Skills: technical writing.
Story: As a contributor, I want a short guide on outbound-HTTP safety (SSRF, timeout, redirects).
Why good: consolidates `webhook_task.py` practices; docs-only, zero risk.
Read first: `webhook_task.py:328-374`, `plane/utils/ip_address.py`.
Files touched: `docs/` new page.
Interview story potential: "documented the team's outbound-HTTP security checklist."

## Ticket 12: Guard `group_by == sub_group_by` earlier with a serializer/validator
Difficulty: Medium — Est: 3h. Skills: input validation.
Story: As an API consumer, I want a clear 400 when group and sub-group match, validated before heavy query building.
Why good: `issue/base.py:314-320` checks this deep in `list`; moving it earlier fails fast.
Read first: `issue/base.py:286-320`.
Files touched: `issue/base.py`.
Plan: validate query params up front.
What could go wrong: keep the exact error message/contract. Interview story potential: "moved a validation check earlier to fail fast and save work."

## Ticket 13: Add TS return types to untyped store methods
Difficulty: Easy — Est: 2-3h. Skills: TS.
Story: As a developer, I want explicit return types on public store methods for better IntelliSense.
Why good: some methods rely on inference; explicit types document the contract.
Read first: `apps/web/core/store/issue/helpers/base-issues.store.ts` public methods.
Files touched: that file.
What could go wrong: don't change inferred types accidentally. Interview story potential: "hardened store method contracts with explicit types."

## Ticket 14: Cover the 401 interceptor redirect logic
Difficulty: Medium — Est: 3h. Skills: vitest, mocking window.
Story: As a maintainer, I want a test that a 401 triggers the login redirect with `next_path`.
Why good: `api.service.ts:29-34` is auth-critical and untested.
Read first: `api.service.ts:25-36`, `apps/web/vitest.config.ts`.
Files touched: a test near the service.
Plan: mock axios error, stub `window.location`, assert replace URL.
What could go wrong: jsdom location stubbing is finicky. Interview story potential: "tested session-expiry redirect behavior."

## Ticket 15: Add a glossary entry + link for "intake"
Difficulty: Easy — Est: 1h (docs). Skills: domain understanding.
Story: As a newcomer, I want "intake" defined with code locations.
Why good: intake is a non-obvious domain noun (`apps/api/plane/db/models/intake.py`, `views/intake/`).
Files touched: `fabledocs/01-codebase-cartography/03-domain-glossary.md`.
Interview story potential: "clarified a confusing domain term for onboarding."

## Ticket 16: De-duplicate the `fields`/`expand` property pair across base views
Difficulty: Easy — Est: 2h. Skills: DRY.
Story: As a maintainer, I want the identical `fields`/`expand` properties defined once.
Why good: `base.py:138-146` and `228-236` duplicate them.
Read first: both.
Files touched: `base.py`.
What could go wrong: `project_id` differs between the two classes — don't merge that. Interview story potential: "carefully de-duplicated shared view logic while preserving a real difference."

## Ticket 17: Add a smoke test asserting all URL mounts resolve
Difficulty: Medium — Est: 3h. Skills: Django URLs, tests.
Story: As a maintainer, I want a test that `api/`, `api/public/`, `api/v1/`, `auth/` roots resolve.
Why good: cheap guard against a broken include; `tests/smoke/` exists.
Read first: `apps/api/plane/urls.py`, `tests/smoke/`.
Files touched: `tests/smoke/`.
Interview story potential: "added smoke coverage for API routing."

## Ticket 18: Add JSDoc to the decorators package public API
Difficulty: Easy — Est: 2h (docs). Skills: TS, API docs.
Story: As a consumer, I want `@Controller/@Get/@Middleware` documented with usage examples.
Why good: `packages/decorators/src/rest.ts` is reused; docs aid adoption.
Files touched: `rest.ts` doc comments.
Interview story potential: "documented a reusable decorator API used across services."

---

Pick tickets that rotate you across layers: do one API (2/3/12), one web (1/13/14), one live (6), one test (10/17), one docs (11/15). After each, write the STAR version (`08-interview-prep/06-behavioral-star-stories.md`).
