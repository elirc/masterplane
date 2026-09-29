# Annotation Drills

Ten real excerpts. For each: open the file, then annotate **inputs, outputs, dependencies, invariants, side effects, failure modes** before reading the rubric. Write your annotations down — the discipline is the point. These rotate across all eight key flows.

How to grade: Basic = you name what the code does. Solid = you trace data in/out and name the validation/authorization boundary. Strong = you identify the invariant, a failure mode, a test that would catch it, and an alternative design.

---

## Drill 1: The advisory-lock sequence assignment
Anchor: `apps/api/plane/db/models/issue.py:206-236`.
Annotate before reading: what is the input state? what does the lock protect? what happens on rollback?

Rubric:
- Inputs: a new `Issue` (`self._state.adding` True), `self.project`.
- Outputs: `sequence_id`, `sort_order`, a mirrored `IssueSequence` row.
- Dependencies: Postgres advisory locks, `IssueSequence`, `convert_uuid_to_integer`.
- **Invariant**: per-project `sequence_id` is unique and monotonic under concurrency.
- Side effects: DB writes inside `transaction.atomic()`.
- Failure modes: crash between `super().save()` and `IssueSequence.create` — atomic block covers it (both roll back). Removing the lock reopens a read-then-insert race.
- Strong: alternative designs (per-project DB sequence, unique+retry), and note the lock is transaction-scoped so it auto-releases.

---

## Drill 2: The permission decorator's creator override
Anchor: `apps/api/plane/app/permissions/base.py:19-88`.
Annotate: when does `creator=True` short-circuit the role check?

Rubric:
- Inputs: `allowed_roles`, `level`, `creator`, `model`, plus `request.user` and URL kwargs.
- Outputs: calls the view or returns 403.
- **Invariant**: only workspace/project members with an allowed role (or the resource creator, or a workspace admin on a project) proceed.
- Side effects: 1-2 DB `.exists()` queries per call.
- Failure modes: relies on `kwargs["slug"]`/`kwargs["project_id"]`/`kwargs["pk"]` existing — a route missing one raises `KeyError` (mapped to 400 upstream). The workspace-admin fallback (L64-78) is a privilege path worth noting.
- Strong: the per-request query cost; caching membership; the creator path needs the `pk` to be the resource id.

---

## Drill 3: Optimistic update with rollback
Anchor: `apps/web/core/store/issue/helpers/base-issues.store.ts:554-588`.
Annotate: what is captured, when, and what the `catch` restores.

Rubric:
- Inputs: ids + `Partial<TIssue>`; `shouldSync`.
- Outputs: mutated store; possibly reverted.
- Dependencies: `clone` (deep), `issueService.patchIssue`, parent-stat methods.
- **Invariant**: on API failure the store returns to pre-update state.
- Side effects: store mutation, network call, parent-stat refresh.
- Failure modes: overlapping updates capture each other's optimistic state → wrong rollback; derived counts can drift.
- Strong: serialize per-entity updates or reconcile by version; deep clone cost.

---

## Drill 4: The WebSocket auth handler
Anchor: `apps/live/src/lib/auth.ts:25-99`.
Annotate: the try/catch/finally control flow and the trust delegation.

Rubric:
- Inputs: request headers, params, token string.
- Outputs: `{ user: { id, name } }` or throws `AppError`.
- Dependencies: `UserService.currentUser` (calls Django), context object.
- **Invariant**: connection proceeds only if the fetched user's id matches the token's id.
- Side effects: network call to the API; sets fields on `context`.
- Failure modes: API down/slow → all connects fail (availability coupling); `finally` fallback to header cookie is the recovery path.
- Strong: why `finally` not `catch`; the id-mismatch check is the sole binding of claimed identity.

---

## Drill 5: Correlated-subquery annotations
Anchor: `apps/api/plane/app/views/issue/base.py:215-251`.
Annotate: how counts are computed without N+1.

Rubric:
- Inputs: an `Issue` queryset.
- Outputs: same queryset annotated with cycle_id/link/attachment/sub-issue counts.
- **Invariant**: one query returns rows + per-row aggregates.
- Failure modes: many subqueries widen the query; wrong indexes → seq scans; `distinct()` interactions.
- Strong: compare to `prefetch_related` + Python counting at 10k rows.

---

## Drill 6: The soft-delete manager and model
Anchor: `apps/api/plane/db/mixins.py:48-89`.
Annotate: what `objects` hides and how delete cascades.

Rubric:
- Inputs: model instances/querysets.
- Outputs: filtered querysets; `deleted_at` timestamps.
- **Invariant**: `objects` never returns soft-deleted rows; `all_objects` does.
- Side effects: `soft_delete_related_objects.delay` cascades async.
- Failure modes: unique constraints must be partial on `deleted_at IS NULL` (see `IssueRelation`); reports using `objects` silently exclude deleted data.
- Strong: GDPR hard-delete requirement; the async cascade's eventual consistency.

---

## Drill 7: The webhook retry + circuit break
Anchor: `apps/api/plane/bgtasks/webhook_task.py:255-374`.
Annotate: the retry policy and what happens on exhaustion.

Rubric:
- Inputs: webhook id, event, payload.
- Outputs: HTTP POST + a log row; possibly deactivation.
- Dependencies: `requests`, `validate_url`, Mongo/PG logging.
- **Invariant**: at most `max_retries` attempts; a chronically failing webhook is disabled.
- Side effects: outbound HTTP, log writes, deactivation email.
- Failure modes: 30s timeout × retries ties workers; redirects may bypass SSRF check; no replay protection in the signature.
- Strong: outbox for delivery guarantees; dead-lettering.

---

## Drill 8: The multi-format document store
Anchor: `apps/live/src/extensions/database.ts:74-137`.
Annotate: the three formats and the 413 force-close path.

Rubric:
- Inputs: Yjs binary state, page id, context.
- Outputs: PATCH to Django with binary/html/json; or broadcast error + force-close.
- **Invariant**: the three stored formats derive from the same binary.
- Side effects: DB write via API; cross-server force-close on 413.
- Failure modes: direct HTML writes bypass conversion → drift; a large doc disconnects the user.
- Strong: why force-close returns without throwing (avoids null-doc access in hocuspocus finally).

---

## Drill 9: The base HTTP service + interceptor
Anchor: `apps/web/core/services/api.service.ts:11-64`.
Annotate: what every subclass inherits and the 401 behavior.

Rubric:
- Inputs: base URL; per-call url/params/config.
- Outputs: axios promises; global 401 redirect.
- **Invariant**: every request is credentialed (`withCredentials`); 401 anywhere logs the user out.
- Failure modes: errors rethrown as `any`; `window.location.replace` during SSR-less client is fine but untestable without stubbing.
- Strong: CORS/credential coupling; the redirect's `next_path` round-trip.

---

## Drill 10: The activity task dispatch
Anchor: `apps/api/plane/bgtasks/issue_activities_task.py:1545-1614`.
Annotate: the mapper dispatch and the swallow-everything except.

Rubric:
- Inputs: `type`, requested/current data, ids, epoch, flags.
- Outputs: bulk-created `IssueActivity` rows; optional `notifications.delay`.
- **Invariant**: activities are recorded and `last_activity_at` reflects the newest.
- Side effects: Redis origin key (600s TTL), DB bulk insert, chained notification task.
- Failure modes: unknown `type` → silent no-op; the outer `except` drops everything with only a log; retries may duplicate rows.
- Strong: idempotency key on activities; structured logging on the swallow.

---

Do two drills a day as warm-ups. When your Strong annotations consistently name an invariant + failure mode + test + alternative without looking, you're reading at mid-level.
