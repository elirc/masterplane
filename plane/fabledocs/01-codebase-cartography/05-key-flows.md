# Key Flows

Eight flows traced end to end, chosen to cover every runtime surface: a UI/client write, a server/API read, a persistence invariant, a background/async chain, an auth boundary, a real-time collaboration path, a public (anonymous) path, and a file-upload path. The rest of the curriculum rotates examples across these — don't expect every module to reuse the issue-create flow.

---

## Flow 1: Creating a work item (UI → API → DB → async)

Why this flow matters: it's the canonical write path and touches every layer — optimistic UI state, a typed service, DRF validation, a DB invariant, and a fan-out of background jobs. If you understand this one, the other writes are variations.

Open these files first:
- `apps/web/core/store/issue/helpers/base-issues.store.ts:526-543` — store-level create
- `apps/web/core/services/issue/issue.service.ts:32-38` — HTTP call
- `apps/api/plane/app/views/issue/base.py:393-479` — server handler
- `apps/api/plane/db/models/issue.py:206-236` — the sequence invariant

Trace:

| Step | Owner | File | What happens | Data shape | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | UI component | `apps/web/core/components` | User submits create form | form values | — |
| 2 | MobX store | `base-issues.store.ts:534` | `issueService.createIssue` called; then `addIssue` to local map | `Partial<TIssue>` | store updates *after* await, not optimistic here (contrast update, step below) |
| 3 | Service | `issue.service.ts:32-38` | POST `/api/workspaces/{slug}/projects/{projectId}/issues/`; `.catch` rethrows `error.response.data` | JSON body | error shape is server-defined, not typed |
| 4 | DRF dispatch | `app/views/base.py:206-218` | `dispatch` wraps handler; permission + auth run first | — | except-branch returns `exc` (investigate — see risk register) |
| 5 | Permission | `permissions/base.py:19-84` | `@allow_permission([ADMIN, MEMBER])` checks ProjectMember role | — | GUEST cannot create (decorator omits GUEST) |
| 6 | Handler | `issue/base.py:394-406` | `IssueCreateSerializer` validates; date + HTML sanitize (`serializers/issue.py:123-141`) | validated attrs | — |
| 7 | Model save | `db/models/issue.py:206-236` | `pg_advisory_xact_lock(project_id)` → compute `sequence_id` and `sort_order` → save → create IssueSequence row | row | **invariant**: per-project sequence uniqueness under concurrency |
| 8 | Async fan-out | `issue/base.py:410-477` | `issue_activity.delay(...)`, `model_activity.delay(...)`, `issue_description_version_task.delay(...)` | task args (JSON) | side effects run out-of-band; failures invisible to the request |
| 9 | Response | `issue/base.py:478` | Re-query with annotations, timezone-convert, return 201 | serialized issue | extra query after write |

Validation and authorization: role check at `permissions/base.py:53-78`; field validation at `serializers/issue.py:123-141` (start≤target date, HTML sanitization).

Persistence and side effects: the advisory lock (`issue.py:211-215`) serializes sequence assignment per project — this is the flow's key **invariant**. Three Celery tasks fire *after* the row commits; none blocks the response.

Tests that cover it: contract tests exist for cycles/labels/workspace/project (`apps/api/plane/tests/contract/`), and `test_issue_model` under `tests/unit/models/` (directory confirmed). Direct create-endpoint contract coverage: not confirmed by file read — investigate before claiming coverage.

What juniors usually miss: that the response is built from a *second* query with heavy annotations, not from the serializer that saved. And that the three `.delay()` calls can each fail silently.

What seniors notice: the advisory lock is a deliberate choice over a DB sequence or `select_for_update` — it scopes contention to one project and auto-releases at transaction end. They also ask what happens if the Celery broker is down at step 8 (the issue exists but has no activity record).

Interview angle: "How do you generate a per-tenant sequential ID safely under concurrency?" — this flow is your concrete answer (advisory lock vs unique-constraint-retry vs sequence-per-tenant).

Drill: draw the failure timeline if the process crashes between `super().save()` (issue.py:234) and `IssueSequence.objects.create` (issue.py:236). What's inconsistent? Is the atomic block enough?

Self-grade: Basic — you can name the endpoint. Solid — you trace the sequence assignment and the three tasks. Strong — you explain the advisory lock's tradeoff and the crash-window question.

---

## Flow 2: Listing/grouping work items (API read, pagination, N+1 pressure)

Why this flow matters: reads are where performance lives. This endpoint supports grouping, sub-grouping, filtering, ordering, and cursor pagination — a rich-read design worth dissecting.

Open these files first:
- `apps/api/plane/app/views/issue/base.py:253-391` — `IssueViewSet.list`
- `apps/api/plane/app/views/issue/base.py:215-251` — `apply_annotations`

Trace:

| Step | Owner | File | What happens | Data shape | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | Handler | `issue/base.py:260` | `Project.objects.get(pk, slug)` | Project | 500 if missing (no try) — investigate |
| 2 | Filters | `issue/base.py:263-272` | Rich filterset + legacy `issue_filters` merged | QuerySet | two filter systems layered |
| 3 | Annotate | `issue/base.py:278` via `215-251` | Subquery counts for cycle/link/attachment/sub-issues | QuerySet | subqueries, not joins — avoids N+1 |
| 4 | Order | `issue/base.py:281` | `order_issue_queryset` | QuerySet | — |
| 5 | Guest scope | `issue/base.py:299-310` | GUEST + `!guest_view_all_features` → filter to `created_by=user` | QuerySet | **authorization inside the query**, not the decorator |
| 6 | Paginate | `issue/base.py:312-391` | Grouped/sub-grouped/flat via custom paginators | page | group==sub_group rejected (L314-320) |

Validation and authorization: decorator allows ADMIN/MEMBER/GUEST (`issue/base.py:254`), but the *row-level* guest restriction is enforced in the queryset at L299-310 — a second, easy-to-miss authorization layer.

Persistence and side effects: read-only except a `recent_visited_task.delay` (L292) — a write triggered by a read. Note the `@method_decorator(gzip_page)` (L253) compressing large list responses.

Tests that cover it: not confirmed. Investigate.

What juniors usually miss: the guest row-filter at L299-310. A guest sees a *different result set* from the same endpoint — miss it and you've built an IDOR-adjacent leak.

What seniors notice: annotations use correlated subqueries returning counts, deliberately avoiding N+1; the `filtered_issue_queryset = copy.deepcopy(...)` (L275) keeps an unannotated queryset for accurate group totals.

Interview angle: "How do you return counts alongside a list without N+1?" Point at the Subquery annotations. Also "where does authorization for a list endpoint belong — decorator or query?" (answer: both layers here, and why).

Drill: identify every place a query is executed in `list`. How many round-trips for a grouped request?

Self-grade: Basic — names pagination. Solid — explains the guest row-filter. Strong — counts query round-trips and defends the subquery-vs-join choice.

---

## Flow 3: The per-project sequence invariant (persistence)

Why this flow matters: it's the clearest **invariant** in the repo and a classic interview topic (concurrency + uniqueness).

Open these files first:
- `apps/api/plane/db/models/issue.py:206-236`

Trace: on insert (`self._state.adding`), open `transaction.atomic()`, take `pg_advisory_xact_lock(convert_uuid_to_integer(project.id))`, read `Max(sequence)` for the project, set `sequence_id = last + 1`, compute `sort_order` from `Max(sort_order)+10000`, save, then create the `IssueSequence` mirror row.

Validation and authorization: none here — this is a data-integrity layer below authz.

Persistence and side effects: the advisory lock is **transaction-scoped** (`pg_advisory_xact_lock`), so it releases automatically on commit/rollback — no leak risk from a forgotten unlock. Contention is per-project (the lock key is the project UUID hashed to an integer), so two different projects never block each other.

Tests: `apps/api/plane/tests/unit/models/` exists but holds only `test_issue_comment_modal.py` and `test_workspace_model.py` (as of 2026-10-06) — no test of sequence assignment, concurrent or otherwise.

What juniors usually miss: why a plain `Max()+1` without the lock would double-assign under concurrent creates.

What seniors notice: the `sort_order` uses float gaps of 10000 — a fractional-ranking scheme so drag-reorder can insert between two items without renumbering. And they ask: is there still a race between the `Max` read and the insert if the lock were removed? (Yes — that's what the lock closes.) Two more verified details: `Issue.Meta` (`issue.py:174-178`) declares **no** unique constraint on `(project, sequence_id)`, so the lock is the only guard; and the repo ships a repair command, `apps/api/plane/db/management/commands/fix_duplicate_sequences.py`, which takes the *same* advisory lock key (L60-66) to renumber duplicates — which suggests duplicates have occurred in practice. The code doesn't say how. There is no `Issue.objects.bulk_create` outside tests and migrations today, so the cause is unknown (older code, raw imports, or manual data fixes are all possible). Treat it as **investigate** and don't assert a cause.

Interview angle: "Two requests create an issue in the same project at the same instant. How do you guarantee unique, gapless-ish sequence numbers?" This is the anchor.

Drill: compare three designs — advisory lock (this repo), a Postgres sequence per project, and `unique_together` + retry-on-conflict. Name one failure mode of each.

Self-grade: Basic — reads the code. Solid — explains why the lock exists. Strong — compares all three designs with failure modes.

---

## Flow 4: Activity tracking + notification fan-out (async)

Why this flow matters: it's the repo's fan-out pattern — one write triggers a chain of background tasks that themselves trigger more.

Open these files first:
- `apps/api/plane/bgtasks/issue_activities_task.py:1509-1614` — `issue_activity`
- `apps/api/plane/bgtasks/webhook_task.py:255-374` — webhook send

Trace:

| Step | Owner | File | What happens | Risk |
| --- | --- | --- | --- | --- |
| 1 | View | `issue/base.py:410` | `issue_activity.delay(type="issue.activity.created", ...)` | enqueue |
| 2 | Task | `issue_activities_task.py:1545-1586` | `ACTIVITY_MAPPER[type]` dispatches to a per-field tracker; appends to `issue_activities` list | unknown type → silent no-op |
| 3 | Persist | `issue_activities_task.py:1589-1594` | `IssueActivity.objects.bulk_create`; update `last_activity_at` | — |
| 4 | Chain | `issue_activities_task.py:1596-1609` | if `notification=True`, `notifications.delay(...)` with serialized activities | second hop |
| 5 | Redis | `issue_activities_task.py:1533-1536` | store request origin under issue_id key, TTL 600s | ephemeral coupling |

Validation and authorization: none — tasks trust their caller. The actor_id is passed in, not re-derived.

Persistence and side effects: `bulk_create` is one insert for all field-changes. Errors are swallowed by a top-level `try/except log_exception` (L1612-1614) — the task never fails loudly.

Tests: `tests/unit/bg_tasks/` exists (directory confirmed).

What juniors usually miss: that the whole task is wrapped in a bare `except` that logs and returns — so a broken tracker silently drops activity without surfacing anything to the user.

What seniors notice: the **idempotency** question — if Celery retries this task, do you get duplicate IssueActivity rows? (bulk_create isn't guarded by a unique key here — investigate.) And the Redis origin key (L1536) is a side channel used to suppress echo notifications to the originating client.

Interview angle: "Walk me through an async job that fans out. How do you make it idempotent and observable?" Use this chain; contrast with the webhook task, which *does* configure retries.

Drill: compare error handling in `issue_activity` (swallows all) vs `webhook_send_task` (`webhook_task.py:255-260`, autoretry with backoff). Why the difference?

Self-grade: Basic — names Celery. Solid — traces the two-hop chain. Strong — reasons about idempotency and the swallow-vs-retry contrast.

---

## Flow 5: Authentication + authorization boundary

Why this flow matters: every request crosses it, and the design has two surprising choices (CSRF disabled, authz-by-decorator).

Open these files first:
- `apps/api/plane/authentication/session.py:8-11` — CSRF disabled
- `apps/api/plane/app/views/base.py:48-55` — auth/permission class defaults
- `apps/api/plane/app/permissions/base.py:19-88` — the decorator

Trace: request arrives with `session-id` cookie → `BaseSessionAuthentication` authenticates (subclass that no-ops `enforce_csrf`) → DRF `IsAuthenticated` gates authentication → then the per-method `@allow_permission([...])` decorator runs a `WorkspaceMember`/`ProjectMember` existence-and-role query → handler runs or 403.

Validation and authorization: authn is session-cookie based (`SESSION_COOKIE_HTTPONLY=True`, `common.py:332`). For the issue endpoints, authz is **not** a DRF permission class per view — it's a decorator per method (`permissions/base.py`). Repo-wide it's mixed: `@allow_permission` appears 197 times across 38 files under `app/views/`, while 29 view files still set `permission_classes` (e.g. `ProjectBasePermission` in `views/issue/label.py:26`, `ProjectPagePermission` in `views/page/`) drawn from 12 DRF `BasePermission` classes in `app/permissions/{project,workspace,page}.py` (counts as of 2026-10-06). The creator override (`base.py:24-38`) lets a resource owner act regardless of role.

Persistence and side effects: each permission check is 1-2 DB queries (WorkspaceMember/ProjectMember `.exists()`), run on every request. That's a **latency** and query-count cost worth noting.

Tests: `tests/contract/app/test_authentication.py` exists (confirmed).

What juniors usually miss: that authz here queries membership tables on every call rather than reading a claim from the session/JWT. And that CSRF is deliberately disabled for the REST API (`session.py`), relying on cookie `SameSite` + CORS credentialed origins instead.

What seniors notice: disabling CSRF on cookie-auth endpoints is safe *only* if `SameSite` and CORS are locked down — see `05-quality-engineering/05-security-checklist.md`. And the workspace-admin fallback (`base.py:64-78`) means a workspace admin who is an active member of the project (any role) bypasses the project-role check.

Interview angle: "You have session-cookie auth on a REST API. What protects you from CSRF?" This flow is the answer (SameSite + credentialed-CORS allowlist, CSRF middleware intentionally off for the API). Also "where should authorization live?" (middleware vs decorator vs query — this repo uses decorator + in-query, and why).

Drill: enumerate the DB queries a single `retrieve` issue call makes just for auth (hint: decorator with `creator=True` at `issue/base.py:481`).

Self-grade: Basic — knows it's session cookies. Solid — explains CSRF-off + SameSite. Strong — critiques the per-request membership query cost and the admin fallback.

---

## Flow 6: Real-time collaborative page editing (WebSocket, CRDT)

Why this flow matters: it's the most architecturally distinct flow — a separate Node runtime, CRDT state, and a debounced write-back to Django.

Open these files first:
- `apps/live/src/server.ts:42-93` — server init + routes
- `apps/live/src/lib/auth.ts:25-99` — WS auth
- `apps/live/src/extensions/database.ts:27-137` — fetch/store
- `apps/live/src/hocuspocus.ts:40-54` — debounce config

Trace:

| Step | Owner | File | What happens | Risk |
| --- | --- | --- | --- | --- |
| 1 | Client | editor package | Yjs doc update over WebSocket | — |
| 2 | Auth | `live/src/lib/auth.ts:25-75` | parse token → cookie → `currentUser(cookie)` → reject if user id mismatch | trusts Django `/users/me` |
| 3 | Load | `database.ts:27-72` | `fetchDescriptionBinary`; if empty, convert stored HTML → binary and write back | migration-on-read |
| 4 | Merge | Hocuspocus/Yjs | CRDT merges concurrent edits in memory | stateful server |
| 5 | Debounce | `hocuspocus.ts:50` | wait 10s of quiet before persisting | up to 10s data-loss window on crash |
| 6 | Store | `database.ts:74-137` | binary → {binary, html, json}, PATCH Django; 413 → force-close across servers | large docs rejected |
| 7 | Broadcast | `lib/stateless.ts` | relay collaborative events to peers | — |

Validation and authorization: the WS handshake re-authenticates against the Django API (`auth.ts:81`) — the live server has no session store of its own. It checks the token's user id matches the fetched user (`auth.ts:82-84`).

Persistence and side effects: the document's source of truth during a session is the in-memory Yjs doc; Postgres is written on a 10s debounce. On a 413 (too large) the server force-closes connections across all live instances via Redis (`database.ts:120-133`).

Tests: `apps/live/tests/` exists; `apps/live` has `vitest`.

What juniors usually miss: that there are *three* representations of a page (binary CRDT, HTML, JSON) kept in sync, and the live server owns the conversion.

What seniors notice: the 10s debounce is a durability/throughput tradeoff — fewer writes, but a crash loses up to 10s. And the Redis extension + force-close-handler order matters (`extensions/index.ts` comment: ForceCloseHandler "Must be after Redis to receive broadcasts").

Interview angle: "Why not do collaborative editing through your main API?" Answer: request/response doesn't fit stateful CRDT merging + websockets; a dedicated stateful service does. Also "what's your data-loss window and how would you shrink it?"

Drill: what happens to unsaved edits if the live server OOMs at second 8 of a 10s debounce window? How would you cut the window without hammering Postgres?

Self-grade: Basic — "it's websockets." Solid — traces auth + debounce. Strong — reasons about the durability window and the three-format sync.

---

## Flow 7: Anonymous public access (the space app)

Why this flow matters: it's the only path with `AllowAny` — public, unauthenticated reads of published boards. A different authorization model in the same codebase.

Open these files first:
- `apps/api/plane/urls.py:18` — `api/public/` mount
- `apps/api/plane/space/views/issue.py:74, 222-224` — `AllowAny` + conditional auth

Trace: request to `api/public/...` → space views with `permission_classes = [AllowAny]` (L74) → some views switch to `IsAuthenticated` conditionally (L222-224) → data scoped to a published `DeployBoard` rather than a logged-in user.

Validation and authorization: authorization here is by **published-board token/slug**, not user role. The `deploy_board` model (`apps/api/plane/db/models/deploy_board.py`) gates what's public.

Persistence and side effects: mostly reads; anonymous votes/reactions are the writes.

Tests: not confirmed.

What juniors usually miss: that "public" still needs authorization — just keyed on the board's published state, not the user.

What seniors notice: the same `Issue` model serves authenticated and anonymous paths through different views and serializers — a **boundary** where accidentally reusing the authenticated serializer would leak private fields.

Interview angle: "How do you expose a subset of authenticated data publicly without leaking?" Point at the separate space views/serializers and the DeployBoard gate.

Drill: find one field on `Issue` that must never appear in a public serializer. How would you prevent it structurally?

Self-grade: Basic — finds `AllowAny`. Solid — explains board-based authz. Strong — identifies the serializer-leak boundary.

---

## Flow 8: File upload (presigned S3/MinIO)

Why this flow matters: uploads are a classic security + reliability surface (SSRF, unbounded size, orphaned objects).

Open these files first:
- `apps/web/core/services/file-upload.service.ts` and `file.service.ts`
- `apps/api/plane/app/views/asset/` (directory)
- `apps/api/plane/db/models/asset.py` — `FileAsset`, `EntityTypeContext`

Trace: client requests an upload credential from the API → API returns presigned S3/MinIO POST → client uploads directly to storage (bypassing Django) → client confirms → API marks the `FileAsset` row active. `EntityTypeContext.ISSUE_ATTACHMENT` (seen in `issue/base.py:126`) links assets to issues.

Validation and authorization: the API authorizes the *credential request*; the upload itself goes straight to storage. Path sanitization exists (`sanitize_filename`, imported in `db/models/issue.py:20`).

Persistence and side effects: a two-phase pattern — create pending asset row, upload, confirm. Abandoned uploads leave orphaned rows/objects (there's a `file_asset_task.py` and `storage_metadata_task.py` for cleanup).

Tests: not confirmed.

What juniors usually miss: the upload doesn't flow through Django at all — the API only mints credentials. So size/type enforcement must be set on the presigned policy, not in a view.

What seniors notice: the two-phase confirm and the cleanup task exist precisely because presigned uploads can't be transactional with the DB row. This is an **eventual-consistency** boundary.

Interview angle: "Design file upload for a SaaS app." Presigned direct-to-storage vs proxy-through-API; how you prevent orphans; where you enforce size/type.

Drill: what stops a user from confirming an asset they never uploaded, or uploading a 10GB file? Where would each check live?

Self-grade: Basic — "it uploads to S3." Solid — explains presigned + two-phase. Strong — locates size/type enforcement and the orphan-cleanup tradeoff.

---

Each flow above maps to at least one interview question card in `08-interview-prep/`. Cross-references are noted in the Interview angle lines.
