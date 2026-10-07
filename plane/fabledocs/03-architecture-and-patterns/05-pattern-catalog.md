# Pattern Catalog

Twenty patterns pulled from this codebase. Each card teaches *recognition* — the shape, why it exists, where it breaks — so you can spot it in any repo and name it in an interview. Anchors were confirmed against the working tree on 2026-07-11.

---

## Pattern 1: Abstract base view (shared cross-cutting behavior)

Problem it solves: every endpoint needs the same auth, filtering, pagination, exception mapping, and timezone handling without copy-paste.

General shape: an abstract superclass carries defaults; concrete views subclass and override the narrow bits.

Real example: `apps/api/plane/app/views/base.py:48-146` (`BaseViewSet`) and `149-236` (`BaseAPIView`) set `permission_classes`, `authentication_classes`, `filter_backends`, and a shared `handle_exception`.

Second example: `apps/live/src/server.ts:27-40` — the `Server` class centralizes middleware setup for the Node side.

Why this implementation works: exception mapping lives in one place, so a DB `IntegrityError` becomes a 400 everywhere consistently (`base.py:80-84`).

Failure modes: base classes accumulate — `BaseViewSet` mixes in four responsibilities (Timezone, ReadReplica, ModelViewSet, Paginator). Adding a fifth concern here has wide **blast radius**.

Use it when: cross-cutting behavior is truly universal. Avoid it when: only some views need it — prefer composition/mixins over widening the base.

Interview angle: "How do you share behavior across many endpoints?" (base class vs middleware vs decorator — this repo uses all three; know when each fits).

Drill: list every responsibility mixed into `BaseViewSet`. Which one would you extract first and why?

---

## Pattern 2: Authorization-by-decorator

Problem it solves: per-method role checks without a permission class explosion.

General shape: a decorator wraps the handler, runs a membership/role query, returns 403 or calls through.

Real example: `apps/api/plane/app/permissions/base.py:19-88` — `@allow_permission([ROLE.ADMIN, ROLE.MEMBER])`.

Second example: usage at `apps/api/plane/app/views/issue/base.py:393` (create: ADMIN/MEMBER), `481` (retrieve: +GUEST, creator override), `705` (destroy: ADMIN, plus creator override — `creator=True, model=Issue`).

Why this implementation works: the allowed roles are visible right above each method — readable, greppable authz.

Failure modes: authorization runs a DB query *per request* (`WorkspaceMember`/`ProjectMember` `.exists()`), and a second row-level check sometimes lives in the queryset (`issue/base.py:299-310`) — miss the second and you leak data.

Use it when: authz varies per action and you want it co-located with the handler. Avoid it when: rules are uniform (a permission class is cheaper to reason about).

Interview angle: "Where should authorization live?" Compare decorator (here) vs DRF permission class vs middleware vs in-query.

Drill: find an endpoint where the decorator says GUEST is allowed but the query further restricts what GUEST sees.

---

## Pattern 3: Soft delete with manager filtering

Problem it solves: "delete" that's recoverable and preserves referential history.

General shape: a `deleted_at` column; the default manager filters it out; a second manager exposes everything.

Real example: `apps/api/plane/db/mixins.py:48-82` — `SoftDeletionManager.get_queryset` filters `deleted_at__isnull=True`; `SoftDeleteModel.delete` sets the timestamp and fires `soft_delete_related_objects.delay`.

Second example: `Issue.issue_objects` (`apps/api/plane/db/models/issue.py:93-102`) layers *more* exclusions (triage, archived, drafts) on top.

Why this implementation works: `objects` is safe-by-default; you have to opt into `all_objects` to see deleted rows. Cascading soft-delete is handled async.

Failure modes: unique constraints must account for `deleted_at` or you can't recreate a "deleted" row — see `IssueRelation`'s partial unique constraint (`issue.py:300-306`). And `objects.all()` silently hides rows, which surprises people writing reports.

Use it when: audit/recovery matters. Avoid it when: hard delete is required for compliance (GDPR erase) — soft delete leaves data.

Interview angle: "How do you implement soft delete without breaking uniqueness?" (partial unique index on `deleted_at IS NULL`).

Drill: why does `IssueRelation` need both `unique_together` *and* a `UniqueConstraint` with a condition (`issue.py:298-306`)?

---

## Pattern 4: Custom model manager as a query contract

Problem it solves: a canonical "what counts as a real, visible row" definition reused everywhere.

General shape: subclass `Manager`, override `get_queryset`, expose as a named attribute.

Real example: `apps/api/plane/db/models/issue.py:93-102` (`IssueManager` excludes triage/archived/draft) and `172` (`issue_objects = IssueManager()`).

Second example: `SoftDeletionManager` (`mixins.py:56-58`).

Why this implementation works: callers write `Issue.issue_objects.filter(...)` and get consistent visibility rules for free.

Failure modes: two managers (`objects` vs `issue_objects`) means you must know which to use — using `Issue.objects` accidentally includes drafts/archived. The retrieve endpoint uses `Issue.objects` (`issue/base.py:486`) deliberately to fetch archived items; the list uses `issue_objects`.

Use it when: visibility rules are non-trivial and repeated. Avoid it when: a single `.filter()` is clear enough.

Interview angle: "How do you keep 'active record' filtering consistent across 50 queries?"

Drill: find a view that uses `Issue.objects` and one that uses `Issue.issue_objects`. Why the difference?

---

## Pattern 5: Optimistic update with snapshot rollback

Problem it solves: instant UI feedback without waiting for the server, while staying correct on failure.

General shape: snapshot current state → apply change locally → call API → on error, restore snapshot.

Real example: `apps/web/core/store/issue/helpers/base-issues.store.ts:554-588` — `issueUpdate` clones `issueBeforeUpdate`, mutates the store, awaits the API, and on `catch` writes the snapshot back.

Second example: `removeIssue` (`base-issues.store.ts:596-609`) updates parent stats optimistically before the API call.

Why this implementation works: the snapshot is a deep `clone`, so the rollback is a true revert, not a partial merge.

Failure modes: if two optimistic updates overlap, the second's snapshot may capture the first's *optimistic* state, so a rollback restores a value that was never on the server. And parent-stat updates (counts) can drift if a rollback misses them.

Use it when: latency hurts UX and conflicts are rare. Avoid it when: correctness must be server-confirmed (payments).

Interview angle: "Implement optimistic UI. What breaks?" (overlapping updates, derived counts, error surfacing).

Drill: trace what the store holds if `issueUpdate` A and B fire on the same issue and A's API call fails after B's succeeds.

---

## Pattern 6: Typed service layer over HTTP

Problem it solves: one place per domain to own URL construction, params, and error unwrapping — components never touch axios.

General shape: an abstract `APIService` with verb methods; per-domain subclasses add typed methods.

Real example: `apps/web/core/services/api.service.ts:11-64` (base) and `apps/web/core/services/issue/issue.service.ts:24-38` (subclass).

Second example: the whole `packages/services/src/` tree mirrors this for shared clients.

Why this implementation works: the 401 interceptor (`api.service.ts:29-34`) centralizes session-expiry handling; every service inherits it.

Failure modes: errors are rethrown as `error.response.data` (`issue.service.ts:36`) — an untyped `any`. Callers can't rely on error shape. And `withCredentials: true` (`api.service.ts:19`) means every request carries cookies, so CORS must be locked down.

Use it when: you have many endpoints and want typed, testable clients. Avoid it when: a one-off `fetch` in a loader suffices.

Interview angle: "How do you structure API calls in a React app?" (service layer vs hooks vs inline fetch).

Drill: what's the TypeScript type of the value thrown from `createIssue` on a 400? Is it safe to `.field` into it?

---

## Pattern 7: Async fan-out via task chaining

Problem it solves: keep the request fast; do the expensive/eventual work out-of-band.

General shape: handler enqueues task A; task A enqueues task B; each is retried/observed independently.

Real example: `apps/api/plane/app/views/issue/base.py:410-477` fires three tasks; `issue_activity` (`bgtasks/issue_activities_task.py:1596-1609`) then enqueues `notifications`.

Second example: `webhook_activity` → `webhook_send_task` (`bgtasks/webhook_task.py:381-...`).

Why this implementation works: the user's 201 doesn't wait on notifications, versioning, or webhooks.

Failure modes: **observability** — `issue_activity` swallows all exceptions (`issue_activities_task.py:1612-1614`), so a broken tracker drops activity silently. **Idempotency** — retried tasks may double-insert (no dedupe key visible). Broker-down means the row exists but downstream never runs.

Use it when: work is expensive or must not fail the request. Avoid it when: the user needs the result synchronously.

Interview angle: "Design async processing that's reliable and debuggable." Contrast the swallow-everything task vs the autoretry webhook task.

Drill: which of the two error strategies (swallow vs autoretry) is right for `issue_activity`, and what would you change?

---

## Pattern 8: Retry with exponential backoff + circuit break

Problem it solves: transient failures to external endpoints shouldn't lose events, but a permanently-broken endpoint shouldn't retry forever.

General shape: configure autoretry with backoff/jitter and a max; on exhaustion, disable the target.

Real example: `apps/api/plane/bgtasks/webhook_task.py:255-260` (`autoretry_for=(RequestException,)`, `retry_backoff=600`, `max_retries=5`, `retry_jitter=True`); on exhaustion, `Webhook.objects.filter(...).update(is_active=False)` and email the owner (`362-372`).

Second example: none as explicit — most tasks are `@shared_task` without retry config (contrast).

Why this implementation works: jitter avoids thundering-herd retries; disabling after 5 failures is a lightweight **circuit breaker**.

Failure modes: 30s request timeout (`webhook_task.py:333`) × retries can tie up workers; the deactivation is permanent until a human re-enables.

Use it when: calling flaky external systems. Avoid it when: the operation isn't safely retryable (non-idempotent side effects).

Interview angle: "How do you deliver webhooks reliably?" (retries, backoff, jitter, dead-lettering, signature, SSRF).

Drill: name three ways this webhook sender could still lose or duplicate an event.

---

## Pattern 9: Defense-in-depth for SSRF on outbound requests

Problem it solves: user-supplied webhook URLs could point at internal services (SSRF) or rebind DNS after validation.

General shape: validate the URL at *send* time (not just save time) against an allowlist/denylist.

Real example: `apps/api/plane/bgtasks/webhook_task.py:329-330` — `validate_url(webhook.url, allowed_ips=settings.WEBHOOK_ALLOWED_IPS)` immediately before `requests.post`.

Second example: `sanitize_filename` / `path_validator` used on uploads (`db/models/issue.py:20`).

Why this implementation works: re-validating at send time defeats DNS-rebinding (the comment says exactly this, L329).

Failure modes: allowlist maintenance; `requests.post` follows redirects by default — a 302 to an internal host could bypass the check (investigate whether redirects are disabled).

Use it when: you fetch/post to user-controlled URLs. Avoid it when: URLs are fully internal/trusted.

Interview angle: "A user gives you a callback URL. What could go wrong?" (SSRF, rebinding, redirect bypass, metadata endpoints).

Drill: does `requests.post` here follow redirects? What host does the allowlist check if it does?

---

## Pattern 10: HMAC payload signing

Problem it solves: let webhook receivers verify a payload really came from Plane and wasn't tampered with.

General shape: HMAC-SHA256 the JSON body with a shared secret; send as a header.

Real example: `apps/api/plane/bgtasks/webhook_task.py:314-322` — `hmac.new(secret, json.dumps(payload), sha256)` → `X-Plane-Signature`.

Why this implementation works: receivers recompute and compare; a leaked payload alone can't be forged without the secret.

Failure modes: `json.dumps(payload)` must be byte-identical on both sides — key ordering/whitespace differences break verification. No timestamp in the signed body means no replay protection.

Use it when: you send events to third parties. Avoid it when: the channel is already mutually authenticated (mTLS).

Interview angle: "How does a webhook receiver trust the sender?" (HMAC, timestamps, replay windows).

Drill: add replay protection to this scheme without breaking existing receivers. What do you sign?

---

## Pattern 11: Composite root store (MobX)

Problem it solves: dozens of domain stores that must reference each other and the router.

General shape: a root store instantiates and wires child stores; children hold a back-reference.

Real example: `apps/web/core/store/issue/root.store.ts:55-85` composes ~15 sub-stores (project/cycle/module/workspace/profile issues, filters, details, epics).

Second example: `apps/web/core/store/root.store.ts` (top-level).

Why this implementation works: cross-store reads (an issue store reading the member map) go through the root, keeping wiring explicit.

Failure modes: tight coupling — the root imports plane-web (EE) stores directly (`root.store.ts:12-26`), so the CE/EE seam runs through here. Circular references are easy to create.

Use it when: many stateful domains interrelate. Avoid it when: local component state or a query cache would do.

Interview angle: "How do you structure global client state at scale?" (root store vs Redux slices vs React Query + context).

Drill: map which sub-stores read from the member map. What breaks if member data loads late?

---

## Pattern 12: Abstract store base with template-method hooks

Problem it solves: project/cycle/module issue lists share 90% of logic but differ in parent-stat updates.

General shape: an abstract base implements the shared flow and declares `abstract` methods subclasses must supply.

Real example: `apps/web/core/store/issue/helpers/base-issues.store.ts:177` (`abstract class BaseIssuesStore`) with `abstract fetchParentStats` / `updateParentStats` (`265-267`); `ProjectIssues` overrides `createIssue` (`project/issue.store.ts:194`).

Why this implementation works: the create/update/delete choreography (optimistic write, API, rollback) is written once; only the "what stats to refresh" varies.

Failure modes: the base is 1965 lines — a lot of behavior to inherit; overriding one method without understanding the template can break invariants (e.g. forgetting to call `fetchParentStats`).

Use it when: variants share a skeleton with small holes. Avoid it when: variants diverge more than they share (prefer composition).

Interview angle: "Template method vs strategy vs composition — when?"

Drill: what does `ProjectIssues.createIssue` add over the base version (`project/issue.store.ts:194-195`)?

---

## Pattern 13: Metadata-driven routing via decorators (Node)

Problem it solves: declare routes next to handlers without a central route table.

General shape: class/method decorators write route metadata via `reflect-metadata`; a registrar reads it and wires Express.

Real example: `packages/decorators/src/rest.ts:18-57` (`@Controller`, `@Get`, `@Middleware`) + `apps/live/src/server.ts:91-93` (`registerController`).

Second example: `packages/decorators/src/websocket.ts`.

Why this implementation works: handlers self-describe their route; adding an endpoint is one decorated method.

Failure modes: decorator metadata is invisible to grep-for-a-URL; requires `reflect-metadata` and `emitDecoratorMetadata`. Order of middleware decorators matters.

Use it when: you want NestJS-style ergonomics without NestJS. Avoid it when: a plain router is clearer for a handful of routes.

Interview angle: "How do frameworks like NestJS wire routes?" (decorators + reflection + a DI/registrar).

Drill: given `@Controller("/pages")` + `@Get("/:id")`, what URL is registered, and where does the base path come from (`server.ts:39`)?

---

## Pattern 14: Change tracking on models (dirty checking)

Problem it solves: know which fields changed to sync related data or emit precise activity.

General shape: capture field values in `__init__`, diff at save.

Real example: `apps/api/plane/db/mixins.py:92-221` (`ChangeTrackerMixin`) — `changed_fields`, `has_changed`, `_changes_on_save`.

Why this implementation works: it captures on load and resets after save, so repeated saves diff against last-saved state, not original.

Failure modes: deferred fields are excluded (documented) — checking a `.only()`-loaded field's change returns False silently. Extra memory per instance.

Use it when: you emit field-level events or conditionally sync. Avoid it when: you always overwrite everything.

Interview angle: "How do you emit an event only when a specific field changes?"

Drill: why does `save()` capture `_changes_on_save` *before* calling `super().save()` (`mixins.py:208-209`)?

---

## Pattern 15: Correlated-subquery annotations to avoid N+1

Problem it solves: attach per-row counts (links, attachments, sub-issues) to a list without a query per row.

General shape: annotate the queryset with `Subquery(...)` counts computed in the DB.

Real example: `apps/api/plane/app/views/issue/base.py:215-251` (`apply_annotations`) and the ArrayAgg subqueries at `520-554`.

Why this implementation works: one query returns rows plus their counts; the DB does the aggregation.

Failure modes: many subqueries make a wide, slow query; `distinct()` after annotation (`base.py:138`) can interact badly with ordering. Wrong index → sequential scans.

Use it when: list + per-row aggregates. Avoid it when: a `prefetch_related` + Python count is simpler and small.

Interview angle: "Show me how you'd return a list with counts without N+1." This is the anchor.

Drill: rewrite one Subquery count as a `prefetch_related` + Python len. Which is faster at 10k rows and why?

---

## Pattern 16: Multi-format document sync (CRDT ↔ HTML ↔ JSON)

Problem it solves: collaborative editing needs a CRDT binary, but search/render/export need HTML/JSON.

General shape: on store, convert the canonical binary to all formats and persist together.

Real example: `apps/live/src/extensions/database.ts:83-93` — `getAllDocumentFormatsFromDocumentEditorBinaryData` → `{description_binary, description_html, description_json}` PATCHed together.

Second example: read-side migration at `database.ts:34-58` (empty binary → convert stored HTML → write back).

Why this implementation works: the binary stays source of truth; derived formats are regenerated, never hand-edited.

Failure modes: three columns can drift if any write path skips the conversion; the read-time conversion is a lazy migration that can surprise (a read causes a write).

Use it when: one representation is canonical but others are needed. Avoid it when: a single format serves all needs.

Interview angle: "You store rich text three ways. How do you keep them consistent?"

Drill: what happens if someone writes `description_html` directly via the Django API while a live session is open?

---

## Pattern 17: Singleton service manager

Problem it solves: exactly one Hocuspocus/Redis instance per process.

General shape: private constructor + static `getInstance`.

Real example: `apps/live/src/hocuspocus.ts:17-54` (`HocusPocusServerManager`), with a `resetInstance` for tests (`66-68`).

Why this implementation works: guarantees one server; the test reset escape-hatch keeps it testable.

Failure modes: singletons are global state — hard to parallelize tests without the reset; hidden dependency for anything calling `getInstance`.

Use it when: a genuinely process-wide resource. Avoid it when: you can inject the dependency instead.

Interview angle: "When is a singleton acceptable, and how do you keep it testable?" (note the `resetInstance` seam).

Drill: why does this class expose `resetInstance` but the app never calls it in production?

---

## Pattern 18: Conditional permission classes (public vs private)

Problem it solves: one view class serving both anonymous and authenticated access.

General shape: set `permission_classes` dynamically based on the action/request.

Real example: `apps/api/plane/space/views/issue.py:222-224` — `AllowAny` for some actions, `IsAuthenticated` for others; base `AllowAny` at `74`.

Why this implementation works: published-board reads stay open; mutations require auth.

Failure modes: getting the condition wrong opens a write to anonymous users; the public serializer must not expose private fields (a separate **boundary**).

Use it when: mixed public/private on one resource. Avoid it when: you can split into two view classes (clearer).

Interview angle: "Expose some endpoints publicly and others behind auth on the same model."

Drill: which actions in `space/views/issue.py` are anonymous, and what stops a private field leaking through?

---

## Pattern 19: Two-phase presigned upload

Problem it solves: large file uploads that shouldn't stream through the app server.

General shape: API mints a presigned credential → client uploads direct to storage → client confirms → API activates the row; a cleanup job reaps orphans.

Real example: `apps/api/plane/app/views/asset/` + `FileAsset` (`db/models/asset.py`) with `EntityTypeContext` (referenced `issue/base.py:126`); cleanup in `bgtasks/file_asset_task.py`, `storage_metadata_task.py`.

Why this implementation works: the app never buffers file bytes; storage enforces the upload policy.

Failure modes: DB row and object can't be transactional together → orphans (hence the cleanup task); size/type must be enforced in the presigned policy, not a view.

Use it when: user uploads to object storage. Avoid it when: tiny files where proxying is simpler.

Interview angle: "Design file upload for a SaaS." This is the canonical answer.

Drill: where do you enforce a 25MB limit — the view, the confirm step, or the presigned policy? Why only one of them actually works.

---

## Pattern 20: Storage-with-fallback (degrade, don't fail)

Problem it solves: a secondary store (Mongo for webhook logs) may be down, but logging must not break the main task.

General shape: try the preferred store; on failure, fall back to a always-present store.

Real example: `apps/api/plane/bgtasks/webhook_task.py:106-141` — try Mongo `insert_one`; if it fails, `WebhookLog.objects.create(**log_data)` in Postgres.

Why this implementation works: log delivery degrades gracefully; the webhook still sends regardless of log-store health.

Failure modes: the two stores can diverge (some logs in Mongo, some in PG) — querying "all logs" must union both; swallowed exceptions hide chronic Mongo outages.

Use it when: a nice-to-have store shouldn't be a hard dependency. Avoid it when: the data is critical and needs one source of truth.

Interview angle: "How do you make a non-critical dependency non-blocking?"

Drill: if you had to build a "show all webhook logs" screen, where do you read from given this fallback?

---

Every pattern here reappears as a review kata (`04-code-reading-gym/04-review-katas.md`), a ticket (`06-contribution-practice/`), or an interview card (`08-interview-prep/`).
