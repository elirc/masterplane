# Implementation Journal For The 25-Story Backlog

This journal explains how I would implement the 25 mid-level stories in `docs/onboarding/mid/06-user-stories.md`, and records the first implemented slice. It is written for junior and mid-level engineers who want to learn not only what changed, but why the work was sequenced that way.

## Scope Reality

The 25 stories span Django API filters, database models, migrations, token auth, webhook delivery, React app UX, admin settings, public Space, live collaboration, HMAC signing, observability, Celery, and frontend test infrastructure.

That is not one healthy pull request. It is a program of work.

The responsible implementation strategy is:

1. Group related stories by architectural layer.
2. Start with the smallest correctness fix that has clear tests.
3. Build outward from backend invariants to frontend experiences.
4. Leave migration-heavy and cross-service security changes until the team has reviewed rollout constraints.
5. Keep a journal entry for each implementation slice so future developers can copy the decision process.

## The Five Sections

### Section 1: Backend Query And Data Correctness

Stories:

1. Fix legacy issue `updated_at` date filtering.
2. Add recent visits for cycles and modules.
3. Track `last_activity_at` on issues.
4. Validate bulk issue relations before insert.
5. Add API token revoke, reactivate, and status filtering.

Why this section comes first:

These changes teach the core backend shape: utility filters, serializers, API views, model behavior, authorization, and tests. Story 1 is especially good as the first implementation because it has no migration, no frontend dependency, and a clear regression test.

### Section 2: Backend Workflow APIs And First Web UX Changes

Stories:

6. Paginate and filter webhook logs.
7. Add intake duplicate candidate suggestions.
8. Add cycle progress snapshot refresh endpoint.
9. Paste-friendly onboarding invites.
10. Add notification sidebar search.

Architectural connection:

This section shows how workflow-specific backend endpoints and small web improvements should be built using existing view, service, and store patterns.

### Section 3: Workspace, Admin, And Public Space UX

Stories:

11. Add keyboard reorder for home widgets.
12. Add workspace member status filters.
13. Add admin workspace search and sort.
14. Add SMTP security validation helper.
15. Add Space due-date visibility toggle.

Architectural connection:

These are mostly UI changes, but they are not just component work. They require understanding where Plane stores workspace state, admin instance state, and public Space filter state.

### Section 4: Sharing, Collaboration, And Webhook Operations

Stories:

16. Preserve Space peek context in share links.
17. Add collaboration connection state banner.
18. Add live document save failure telemetry.
19. Add webhook delivery retry timeline.
20. Add safe manual webhook redelivery.

Architectural connection:

These stories cross trust boundaries. A public URL should preserve context without leaking unsafe state. A live editor should tell the truth about sync without scaring users. A webhook retry UI should help admins without exposing secrets.

### Section 5: Operations, Security, And Test Infrastructure

Stories:

21. Improve export job status clarity.
22. Add Celery beat job inventory endpoint.
23. Add API activity log redaction.
24. Upgrade live shared secret checks to HMAC.
25. Add a frontend service and store test harness.

Architectural connection:

These are leverage stories. They make the system easier to operate, safer to observe, and easier to test. They also have rollout risk, so they should come after the team has warmed up on smaller backend and UI changes.

## Journal Entry 1: Reorganizing The Backlog

Decision:

I split the flat 25-story backlog into five sections of five stories each.

Why:

A flat backlog is easy to count but hard to learn from. Grouping by architectural concern lets a junior engineer see "these stories belong together" and lets a mid-level engineer understand sequencing. Backend correctness comes before UI refinements because UI code is easier to trust when the API contracts are stable.

What changed:

- `docs/onboarding/mid/06-user-stories.md` now has five section headings.
- Each section explains why those five stories belong together.

What to emulate:

When you inherit a large backlog, do not immediately pick the most visible feature. First ask which stories share the same architectural surface. Then choose the smallest story that validates your understanding of that surface.

## Journal Entry 2: Implementing Story 1 First

Story:

Fix legacy issue `updated_at` date filtering.

Files read:

- `apps/api/plane/utils/issue_filters.py`
- `apps/api/plane/utils/filters/filterset.py`
- `apps/api/plane/app/views/issue/base.py`
- `apps/api/plane/tests/TESTING_GUIDE.md`
- Existing tests under `apps/api/plane/tests/unit/utils`

What I found:

`filter_updated_at` accepted `updated_at` query parameters but passed `created_at__date` into `date_filter`. That means legacy `updated_at` filters could return issues based on creation date instead of last update date.

Decision:

I changed only the field term from `created_at__date` to `updated_at__date` in both GET and non-GET filter paths.

Why:

This is a pure correctness fix. It does not change query syntax, response shape, permissions, pagination, or frontend behavior. The safest patch is the one that fixes the wrong field without redesigning the filter layer.

Tests added:

- `test_get_updated_at_filter_uses_updated_at_date_field`
- `test_get_created_at_filter_still_uses_created_at_date_field`
- `test_prefixed_updated_at_filter_preserves_prefix`
- `test_post_updated_at_filter_uses_updated_at_date_field`

Why these tests:

The bug was not in the database query execution. It was in the dictionary produced by `issue_filters`. A unit test at that layer is faster, clearer, and less brittle than building full API fixtures just to prove the field name changed.

What a junior engineer should notice:

The test names describe the behavior in plain English. That matters. When a future developer breaks this again, the failing test should explain the bug before they even open the file.

What a mid-level engineer should notice:

I also tested `created_at` and the prefixed path. Those are regression boundaries. A fix is not complete if it only proves the new behavior; it should also prove adjacent behavior stayed stable.

## Next Implementation Order

Recommended next slices:

1. Story 2, recent visits for cycles and modules, because it stays in the backend and builds on serializer/view patterns.
2. Story 4, bulk issue relation validation, because it protects data integrity without a schema migration.
3. Story 6, webhook log filtering, because Story 19 and Story 20 build on it.
4. Story 9 or Story 10, because they are small web changes after backend confidence is established.
5. Story 25, frontend service/store test harness, before taking on larger web behavior changes.

Stories I would not start first:

- Story 3 requires a migration and async activity semantics.
- Story 18 requires live-service observability decisions.
- Story 24 requires a cross-service HMAC rollout.
- Story 22 exposes operational state and needs careful permission design.

The architectural reason is simple: start where the blast radius is smallest and the feedback loop is fastest, then move toward changes that cross service boundaries.

## Journal Entry 3: Implementing Story 2

Story:

Add recent visits for cycles and modules.

Files read:

- `apps/api/plane/app/views/workspace/recent_visit.py`
- `apps/api/plane/app/serializers/workspace.py`
- `apps/api/plane/bgtasks/recent_visited_task.py`
- `apps/api/plane/app/views/cycle/base.py`
- `apps/api/plane/app/views/module/base.py`
- `apps/api/plane/db/models/recent_visit.py`

What I found:

Cycle and module detail views already call `recent_visited_task.delay` with `entity_name="cycle"` and `entity_name="module"`. The missing piece was the read side: `UserRecentVisitViewSet.list` filtered recent visits down to `issue`, `page`, and `project`, and `get_entity_model_and_serializer` had no cycle or module mapping.

Decision:

I added compact serializers for `Cycle` and `Module`, then extended the existing entity map and allow-list.

Why:

The task writer already knew about cycles and modules. Creating a second recent-visits mechanism would split the concept in two. The smallest correct implementation is to teach the existing read path about the entity names the write path already emits.

Tests added:

- `test_cycle_recent_visit_serializer_returns_compact_cycle_data`
- `test_module_recent_visit_serializer_returns_compact_module_data`

What a junior engineer should notice:

Before adding new code, look for the half that already exists. Here the write path existed, so the feature was not "build recents"; it was "complete the recents read path."

What a mid-level engineer should notice:

The serializers are intentionally compact. Recent visits are a navigation affordance, not a full cycle or module detail API. Keeping payloads small reduces accidental coupling.

Verification note:

The local Python environment is missing backend test dependencies such as `celery`, so pytest cannot import `plane.tests.conftest`. The tests were added in the repo's existing style, but they need the backend test environment from `apps/api/requirements/test.txt` before they can run locally.

## Journal Entry 4: Implementing Story 3

Story:

Track `last_activity_at` on issues.

Decision:

I added a nullable `Issue.last_activity_at` field, exposed it through issue serializers and issue list values, added it to the newer issue filterset, and updated the issue activity task to bump the timestamp when issue activity rows are created.

Why:

Stale-work filtering is a query problem. Keeping the latest activity timestamp on `Issue` avoids joining against `IssueActivity` for every issue list. The field is nullable so the migration is low-risk and existing rows keep working without a heavy synchronous backfill.

Junior note:

Nullable fields are often the safest first version of a production column. They let old data continue to exist while new writes begin filling the value.

Mid-level note:

The update lives in `apps/api/plane/bgtasks/issue_activities_task.py`, close to the source of activity events. That avoids scattering timestamp updates across every API view that can change an issue.

## Journal Entry 5: Implementing Story 4

Story:

Validate bulk issue relations before insert.

Decision:

I added validation for unsupported relation types, empty issue lists, invalid UUIDs, self-relations, missing source issues, and target issues outside the same active project.

Why:

The existing endpoint performed `bulk_create` directly from request data. That was compact, but it made bad requests hard to understand. The new validation happens before any insert, so invalid requests do not create partial data and do not enqueue relation activity.

Junior note:

Validate the full request before writing. If an endpoint accepts a list, check the entire list first so the user does not end up with half a successful operation.

Mid-level note:

I preserved `ignore_conflicts=True` for duplicate relation creation. That keeps existing retry behavior stable while rejecting inputs that are truly invalid.

## Journal Entry 6: Implementing Story 5

Story:

Add API token revoke, reactivate, and status filtering.

Decision:

I allowed `is_active` to be patched on non-service user API tokens, added `active` and `expired` list filters, fixed read serialization so revoked tokens report inactive, and kept service tokens hidden from user token detail and update paths.

Why:

Revocation should not require deletion. Keeping the token row supports auditing while `APIKeyAuthentication` already rejects inactive tokens.

Junior note:

Do not expose token secrets in read responses. Creation is the one moment where the API can show the secret.

Mid-level note:

The serializer change is deliberately narrow: ownership and secret fields remain read-only, while `is_active` can now change through the owner-scoped endpoint.

## Journal Entry 7: Implementing Story 11

Story:

Add keyboard reorder for home widgets.

Decision:

I added move-up and move-down icon buttons to each widget row and wired them to the existing `reorderWidget` action.

Why:

Drag-and-drop already used the correct optimistic update and rollback path. Keyboard reorder should share that path so failed requests behave the same way and sort-order semantics stay centralized.

## Journal Entry 8: Implementing Story 12

Story:

Add workspace member status filters.

Decision:

I added local all, active, inactive, and pending filters beside the existing search and role filter controls.

Why:

The page already fetches members and invitations together. Filtering the loaded data client-side keeps the permissions and invite visibility behavior unchanged while making access review faster.

## Journal Entry 9: Implementing Story 13

Story:

Add admin workspace search and sort.

Decision:

I added local search over loaded workspace name and slug, plus sort options for visible fields.

Why:

The admin store only has loaded pages. A local filter is honest about that boundary, preserves load-more, and avoids implying a server-wide search API that does not exist in this slice.

## Journal Entry 10: Implementing Story 14

Story:

Add SMTP security validation helper.

Decision:

I added a small SMTP security validation helper that blocks TLS and SSL being enabled together and warns on common port mismatches.

Why:

Some SMTP providers use unusual ports, so port mismatches are warnings instead of hard failures. The only hard block is the invalid TLS-plus-SSL combination, and the test-email button now follows the same form validity check.

## Journal Entry 11: Implementing Story 15

Story:

Add Space due-date visibility toggle.

Decision:

I added a `show_due_date` display preference to the Space issue filter store and a compact navbar toggle.

Why:

Due-date visibility is a display preference, not a data filter. Keeping it in the existing Space filter store lets list and kanban cards share the same rendering gate without adding web-app-only state.

## Journal Entry 12: Implementing Story 16

Story:

Preserve Space peek context in share links.

Decision:

I preserved current query parameters when opening and copying issue peek links, added a validated `peekMode` URL parameter, and kept clipboard failure feedback explicit.

Why:

The safest share link is the current context with only the selected issue and peek mode normalized. Invalid old links still fall back to the default side peek because URL values are validated before updating the store.

## Journal Entry 13: Implementing Story 6

Story:

Paginate and filter webhook logs.

Decision:

I added admin-only filtering by event type, response status, retry count, and created date to the existing webhook log endpoint, then returned logs through the shared cursor paginator newest-first.

Why:

Webhook logs can grow quickly. Keeping filters in the scoped endpoint gives admins useful debugging controls without exposing logs across workspaces or inventing a new response envelope.

Junior note:

Filter after confirming the parent webhook belongs to the workspace. Empty results are fine; cross-workspace ambiguity is not.

Mid-level note:

The serializer now returns bounded request and response previews instead of full headers and bodies. Logs are operational data, but receiver output can still be sensitive.

## Journal Entry 14: Implementing Story 7

Story:

Add intake duplicate candidate suggestions.

Decision:

I added a read-only duplicate-candidates route for intake and inbox issues that searches active same-project work items by a simple name `icontains` match.

Why:

The first version should be predictable. Same workspace, same project, non-draft, non-archived, non-triage issues are enough to help triage without introducing ranking infrastructure.

Junior note:

Simple heuristics should say what they are. A short code comment makes it clear these are suggestions, not automatic duplicate decisions.

Mid-level note:

The endpoint reuses intake read permission checks and a compact issue serializer, so it does not create a wider issue search surface.

## Journal Entry 15: Implementing Story 8

Story:

Add cycle progress snapshot refresh endpoint.

Decision:

I added a member/admin POST endpoint that recomputes `Cycle.progress_snapshot` from `Issue.issue_objects` and returns the refreshed snapshot.

Why:

Cycle analytics already know how to fall back to live data when no snapshot exists. The refresh endpoint updates the stored snapshot without removing that fallback path.

Junior note:

Use the same manager the product path uses. `Issue.issue_objects` already excludes deleted, archived, draft, and triage work items.

Mid-level note:

The helper builds count, label, assignee, and estimate distributions so the refreshed snapshot has the same shape analytics expects after transfers.

## Journal Entry 16: Implementing Story 9

Story:

Paste-friendly onboarding invites.

Decision:

I added paste handling to the onboarding invite email rows. Pasted text is split on commas, semicolons, spaces, and newlines; duplicates are skipped with a warning; invalid values remain in rows for validation.

Why:

The invite API already accepts the right payload. The UX problem was row entry, so the fix stays in the existing field-array form instead of changing the submit shape.

Junior note:

Do not silently drop invalid user input. If a pasted token is bad, keep it visible where the user can correct it.

Mid-level note:

The disabled state now considers all filled rows, so one valid pasted email cannot mask another invalid pasted row.

## Journal Entry 17: Implementing Story 10

Story:

Add notification sidebar search.

Decision:

I added local component state for a sidebar search query and filtered the currently loaded notification IDs by title, actor, work-item key/name, and project ID.

Why:

Notifications are already loaded and filtered by tab/store state. A local search composes with that state without changing refresh, pagination, or mark-read behavior.

Junior note:

Search empty states should tell the truth. No loaded notifications and no matches for a query are different outcomes.

Mid-level note:

The list component accepts optional filtered IDs, while the store remains the source of tab/filter ordering. That keeps search as a UI refinement rather than persistent notification state.

## Journal Entry 18: Implementing Story 17

Story:

Add collaboration connection state banner.

Decision:

I added a collaboration display model in `@plane/editor`, mapped forced-close reasons to user-readable copy, and rendered a compact non-blocking status indicator from the editor package.

Why:

The editor package already owns the Yjs/Hocuspocus lifecycle state. Normalizing `connecting`, `reconnecting`, `synced`, and `disconnected` there keeps the web app from duplicating connection-state interpretation.

Junior note:

Status UI should not invent new behavior. Reconnects still allow typing; the banner only tells the user what the sync layer is doing.

Mid-level note:

Forced-close stateless messages are parsed before the WebSocket close event, so reasons like document-too-large can be shown without adding duplicate toasts.

## Journal Entry 19: Implementing Story 18

Story:

Add live document save failure telemetry.

Decision:

I added a safe live document log-context helper and used it around database fetch/store failures.

Why:

Operators need request and document context, but logs must not include cookies, headers, or document bodies. The helper records operation, document type, page ID, workspace/project/user IDs, request ID, status, and error code only.

Junior note:

Good logs are structured and boring. They should help debugging without becoming a second copy of sensitive user data.

Mid-level note:

`AppError` now preserves caller-provided context for wrapped errors, so existing logger calls can carry safe metadata consistently.

## Journal Entry 20: Story 19 Ownership Boundary

Story:

Add webhook delivery retry timeline.

Decision:

No webhook API or UI files were changed in this slice because the assigned ownership was editor collaboration, live telemetry/auth, backend export/Celery/log redaction, the web test harness, and journal docs.

Why:

Webhook delivery timelines belong in the webhook backend/view/store/UI surface. Changing that area without ownership would create review risk in a security-sensitive section.

Junior note:

When ownership is explicit, treat it as a boundary, not a suggestion.

Mid-level note:

The new web test harness uses webhook service/store tests as the first deterministic pattern, which will make the eventual timeline UI safer to implement.

## Journal Entry 21: Story 20 Ownership Boundary

Story:

Add safe manual webhook redelivery.

Decision:

No redelivery endpoint or webhook UI action was added in this slice for the same ownership reason as Story 19.

Why:

Manual redelivery must reconstruct and sign stored webhook payloads. That is not a docs-only or test-harness-only change, and it should be reviewed with the webhook delivery code.

Junior note:

Security work sometimes means saying exactly what was not changed.

Mid-level note:

The future implementation should build on backend webhook log shape and permissions first, then add UI loading/success/failure states.

## Journal Entry 22: Implementing Story 21

Story:

Improve export job status clarity.

Decision:

I extended the export history serializer with computed `display_status`, `reason`, `expires_at`, and `download_available` fields, and hid expired download URLs from the active URL field.

Why:

This gives the frontend clear queued, processing, completed, failed, and expired semantics without a migration or stored-status rewrite.

Junior note:

Computed serializer fields are useful when the API needs clearer language but the database model should stay stable.

Mid-level note:

Expiry remains compatible with the existing cleanup task: old rows can be displayed as expired even before the scheduled task clears the stored URL.

## Journal Entry 23: Implementing Story 22

Story:

Add Celery beat job inventory endpoint.

Decision:

I added a small helper that serializes configured beat job names, task paths, and schedule strings, then exposed it through a staff/superuser-only read endpoint.

Why:

The endpoint is inventory only. It does not expose task args, kwargs, environment values, or any job-control operation.

Junior note:

Read-only operational endpoints should return the smallest useful shape.

Mid-level note:

The helper lives beside the Celery app configuration, so tests can verify the inventory shape without exercising the whole API stack.

## Journal Entry 24: Implementing Story 23

Story:

Add API activity log redaction.

Decision:

I added explicit header and JSON-body redaction before API activity logs are sent to Celery.

Why:

Both Mongo and Postgres logging paths consume the Celery payload, so redacting before enqueueing protects every storage backend with one narrow change.

Junior note:

Redact structured data while it is still structured. It is much harder to safely redact after everything becomes one string.

Mid-level note:

Malformed and binary bodies are preserved as safe placeholders instead of raising logging errors.

## Journal Entry 25: Implementing Story 24

Story:

Upgrade live shared secret checks to HMAC.

Decision:

I added timestamped HMAC validation for protected live endpoints and kept the legacy static secret header as a temporary rollout fallback.

Why:

Cross-service auth changes need compatibility. Signed requests reduce the usefulness of a leaked static header, while the fallback prevents existing API callers from breaking immediately.

Junior note:

Clock-skew checks are part of the security feature. A valid signature should still expire.

Mid-level note:

The signature payload is canonical: method, path, timestamp, and a stable body hash. Rejected requests are logged without signatures or secrets.

## Journal Entry 26: Implementing Story 25

Story:

Add a frontend service and store test harness.

Decision:

I added a minimal `apps/web` Vitest config, test scripts, network-free webhook service tests, and webhook store tests for create, update, delete, and failure rollback.

Why:

The main web app already has service and MobX store logic that can be tested without rendering React. Starting there keeps the harness deterministic.

Junior note:

The first tests in a new harness should be small and reliable, so future developers trust the command.

Mid-level note:

The service tests protect API path construction, while the store tests mock services directly and assert state transitions. That is the repeatable pattern for settings, integrations, and webhook work.
