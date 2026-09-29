# Mid-Level User Stories And Implementation Plans

This document is a practice backlog for a mid-level developer joining Plane. Each story is written as if a project manager is assigning a real product or platform change, then translated into an implementation plan grounded in the current repo.

Use these stories for learning how to read Plane before changing it. The plans intentionally point to existing files and patterns rather than inventing a new architecture.

The stories are divided into five implementation sections. Each section has five stories because a mid-level developer learns faster when related changes are grouped by architectural concern instead of by a long flat backlog.

## How To Use This File

For each story:

1. Read the listed files first.
2. Trace one existing similar flow before writing code.
3. Keep the change small enough to review.
4. Add tests around Plane-specific behavior, not generic framework behavior.
5. Call out permission, performance, and rollout questions in the pull request.

## Section 1: Backend Query And Data Correctness

These stories start near the API and data model layer. They are the best first section because they teach Plane's filtering, recent-visit, activity, relation, and token patterns before a developer moves into broader cross-service work.

## Story 1: Fix Legacy Issue `updated_at` Date Filtering

**PM assignment:** As a project member, I want issue lists filtered by the real last-updated date, so that saved views and incremental syncs do not miss recently changed work items.

**Code paths to read:**

- `apps/api/plane/utils/issue_filters.py`
- `apps/api/plane/utils/filters/filterset.py`
- `apps/api/plane/app/views/issue/base.py`
- `apps/api/plane/tests/contract/api/test_cycles.py`
- `apps/api/plane/tests/contract/api/test_labels.py`

**Acceptance criteria:**

- `updated_at` legacy filters compare against `updated_at`, not `created_at`.
- `created_at` filtering continues to behave as it did before.
- Intake-prefixed issue filters still work when the field path is prefixed.
- The behavior is covered by focused backend tests.

**Implementation plan:**

1. In `apps/api/plane/utils/issue_filters.py`, locate the legacy date filter mapping for `updated_at`.
2. Compare that behavior with the newer filter path in `apps/api/plane/utils/filters/filterset.py`.
3. Change only the incorrect field mapping, keeping query syntax and supported operators stable.
4. Verify `IssueListEndpoint.get` in `apps/api/plane/app/views/issue/base.py` still applies both the filter backend and legacy `issue_filters`.
5. Add contract coverage near the existing API contract tests, using test naming that documents the old bug.

**Test plan:**

- Create issues where `created_at` and `updated_at` fall on different dates.
- Assert an `updated_at` filter includes the issue changed on that date.
- Assert a `created_at` filter still uses creation date.
- Add one prefixed filter case if the intake path still uses `issue__updated_at`.

**Risks and gotchas:**

- Plane has both `ComplexFilterBackend` and legacy query filtering. A small fix in one path can accidentally diverge from the other.
- Date filters use database/server dates. Do not imply user-timezone filtering unless that is implemented.

## Story 2: Add Recent Visits For Cycles And Modules

**PM assignment:** As a workspace user, I want recently opened cycles and modules to appear in my recent visits, so that I can quickly return to planning areas I just viewed.

**Code paths to read:**

- `apps/api/plane/app/views/workspace/recent_visit.py`
- `apps/api/plane/app/serializers/workspace.py`
- `apps/api/plane/bgtasks/recent_visited_task.py`
- `apps/api/plane/app/views/cycle/base.py`
- `apps/api/plane/app/views/module/base.py`
- `apps/api/plane/db/models/recent_visit.py`

**Acceptance criteria:**

- Recent visits can return compact cycle data.
- Recent visits can return compact module data.
- Existing issue, page, and project recent visits keep the same response shape.
- Deleted or unavailable entities do not crash the endpoint.

**Implementation plan:**

1. Read how `UserRecentVisitViewSet` maps `entity_name` to model and serializer.
2. Add compact serializers in `apps/api/plane/app/serializers/workspace.py` for cycle and module recent visits.
3. Extend the mapping in `apps/api/plane/app/views/workspace/recent_visit.py`.
4. Confirm cycle and module detail endpoints already call `recent_visited_task.delay`; if not, add the task call where the detail read happens.
5. Keep the response payload small: identifiers, name, project, dates, and fields the existing home recents UI can use.

**Test plan:**

- Unit-test cycle and module recent visit serializer output.
- Contract-test `GET /api/workspaces/{slug}/recent-visits/` with cycle and module rows.
- Verify missing entity data returns a safe null or empty payload, matching the existing pattern.
- Regression-test issue/page/project recent visits.

**Risks and gotchas:**

- Stored entity names may be lowercase strings even if an enum uses uppercase members.
- The frontend recents widget may need a follow-up to display cycle and module visits if the API starts returning them.

## Story 3: Track `last_activity_at` On Issues

**PM assignment:** As a project lead, I want to find issues with no recent activity, so that I can spot stale work without scanning comments and history manually.

**Code paths to read:**

- `apps/api/plane/db/models/issue.py`
- `apps/api/plane/bgtasks/issue_activities_task.py`
- `apps/api/plane/app/views/issue/base.py`
- `apps/api/plane/app/serializers/issue.py`
- `apps/api/plane/utils/filters/filterset.py`

**Acceptance criteria:**

- `Issue` has a nullable `last_activity_at` field.
- Issue activity creation updates that field consistently.
- Issue list and detail APIs can return the field.
- Filtering stale or active issues is possible through the existing filter style.
- The migration path handles existing issues.

**Implementation plan:**

1. Add `last_activity_at` to `Issue` in `apps/api/plane/db/models/issue.py`.
2. Create a migration. For a first version, keep it nullable and avoid a heavy synchronous backfill in the schema migration.
3. Identify where `issue_activity` is created in `apps/api/plane/bgtasks/issue_activities_task.py` and update the parent issue after activity creation.
4. Expose the field through `IssueSerializer`, list values in `IssueListEndpoint`, and any detail serializers that intentionally return issue metadata.
5. Add filter support in the same style as other issue date fields.

**Test plan:**

- Unit-test that the activity task updates `Issue.last_activity_at`.
- Contract-test list/detail responses include the field when expected.
- Contract-test date filtering for stale and recently active issues.
- Verify archived, draft, and triage semantics remain governed by `Issue.issue_objects`.

**Risks and gotchas:**

- Activity creation is asynchronous, so the field may lag immediately after an API write.
- A full historical backfill could be expensive in large workspaces. Treat that as a separate operational plan if product needs exact historical values.

## Story 4: Validate Bulk Issue Relations Before Insert

**PM assignment:** As a project member, I want relation creation to reject invalid issue IDs clearly, so that I do not create self-relations, cross-project links, or silent no-op relation requests.

**Code paths to read:**

- `apps/api/plane/app/views/issue/relation.py`
- `apps/api/plane/db/models/issue.py`
- `apps/api/plane/utils/issue_relation_mapper.py`
- `apps/api/plane/app/serializers/issue.py`
- `apps/api/plane/app/urls/issue.py`

**Acceptance criteria:**

- Unsupported relation types return a clear `400`.
- Self-relations return a clear `400`.
- Cross-project, deleted, or unavailable issue IDs return a clear `400`.
- Existing duplicate relation handling remains backward compatible unless product signs off on a response change.

**Implementation plan:**

1. Read the current `IssueRelationViewSet` create path and relation mapper.
2. Add validation before `bulk_create`: relation type, source issue, target issue list, workspace, and project scope.
3. Keep `ignore_conflicts=True` if current clients rely on duplicate requests being harmless.
4. Return validation errors before queuing activity tasks.
5. Keep the list response shape stable.

**Test plan:**

- Contract-test a valid `blocked_by` relation.
- Contract-test a valid symmetric `relates_to` relation.
- Contract-test self relation, invalid relation type, cross-project target, deleted target, and duplicate relation.
- Assert no activity task is queued when validation fails.

**Risks and gotchas:**

- Relation aliases are user-facing while the stored relation may be canonicalized differently.
- Changing response shape can break frontend relation stores, so keep this as a validation-first change.

## Story 5: Add API Token Revoke, Reactivate, And Status Filtering

**PM assignment:** As a user, I want to revoke and filter API tokens without deleting them, so that I can audit old integrations while immediately blocking access.

**Code paths to read:**

- `apps/api/plane/app/views/api.py`
- `apps/api/plane/app/serializers/api.py`
- `apps/api/plane/db/models/api.py`
- `apps/api/plane/app/middleware/api_authentication.py`
- `apps/api/plane/tests/contract/app/test_api_token.py`

**Acceptance criteria:**

- A token owner can revoke a non-service token.
- A token owner can reactivate a non-expired token if product allows it.
- Token list supports active and expired filters.
- Revoked tokens fail authentication.
- Token secret values are not exposed after creation.

**Implementation plan:**

1. Inspect `APIToken` fields and current serializer read-only fields.
2. Add a narrow update path for `is_active`; do not allow updates to token, user, workspace, user type, or service-only fields.
3. Add query params such as `active=true|false` and `expired=true|false` to the list endpoint.
4. Confirm `api_authentication.py` checks `is_active` and expiry before accepting the token.
5. Add frontend work only if there is an existing settings UI path for API tokens.

**Test plan:**

- Extend `apps/api/plane/tests/contract/app/test_api_token.py`.
- Test revoke, reactivate, active filter, expired filter, other-user mutation rejection, and auth failure after revoke.
- Test that the token string is hidden in list/detail responses.

**Risks and gotchas:**

- Service tokens may have different ownership semantics. Keep them blocked unless product explicitly includes them.
- `is_active` may currently be read-only in serializers, so this needs a precise exception rather than loosening the whole serializer.

## Section 2: Backend Workflow APIs And First Web UX Changes

These stories bridge API workflows and focused user-facing improvements. They are grouped together because they teach how backend endpoint behavior becomes frontend product experience without requiring a new platform abstraction.

## Story 6: Paginate And Filter Webhook Logs

**PM assignment:** As a workspace admin, I want webhook logs filtered by event and response status, so that I can debug failing integrations without loading every delivery record.

**Code paths to read:**

- `apps/api/plane/app/views/webhook/base.py`
- `apps/api/plane/db/models/webhook.py`
- `apps/api/plane/app/serializers/webhook.py`
- `apps/api/plane/bgtasks/webhook_task.py`
- `apps/web/core/services/webhook.service.ts`

**Acceptance criteria:**

- Webhook logs can be filtered by event type.
- Webhook logs can be filtered by response status.
- Results are ordered newest first and paginated.
- Workspace and webhook scoping stay strict.
- The frontend service can request filtered logs.

**Implementation plan:**

1. Read `WebhookLogsEndpoint` in `apps/api/plane/app/views/webhook/base.py`.
2. Add narrowly scoped query filtering for event type, response status, retry count, and created date if those fields exist in `WebhookLog`.
3. Reuse an existing paginator style from nearby endpoints instead of creating a custom response envelope.
4. Update `apps/web/core/services/webhook.service.ts` only if the service currently hardcodes log fetching.
5. Keep response body previews short and avoid exposing webhook secrets.

**Test plan:**

- Contract-test admin access and non-admin rejection.
- Contract-test workspace isolation.
- Contract-test event and status filters.
- Contract-test empty results and pagination.
- Unit-test fallback log creation in `apps/api/plane/bgtasks/webhook_task.py` if log storage has fallback behavior.

**Risks and gotchas:**

- Webhook logs may be stored through more than one backend path. Do not imply the endpoint covers storage that it does not query.
- Response bodies can contain sensitive receiver output. Keep previews bounded and redact if needed.

## Story 7: Add Intake Duplicate Candidate Suggestions

**PM assignment:** As a triage admin, I want candidate duplicate issues shown for a pending intake item, so that I can mark duplicates faster and reduce repeated work.

**Code paths to read:**

- `apps/api/plane/app/views/intake/base.py`
- `apps/api/plane/app/serializers/intake.py`
- `apps/api/plane/db/models/intake.py`
- `apps/api/plane/db/models/issue.py`
- `apps/api/plane/app/urls/intake.py`

**Acceptance criteria:**

- A read-only endpoint returns candidate duplicate issues for one intake item.
- Candidates are scoped to the same workspace and project.
- Archived, deleted, draft, and self matches are excluded.
- The heuristic is intentionally simple and documented.

**Implementation plan:**

1. Read intake issue detail and mutation patterns in `apps/api/plane/app/views/intake/base.py`.
2. Add a read-only endpoint under the intake issue route for duplicate candidates.
3. Search active same-project issues by a conservative `icontains` name match or another already-supported text field.
4. Return compact issue fields through an existing issue serializer if it fits, or a small intake-specific serializer.
5. Leave full-text ranking, trigram similarity, and OpenSearch as future enhancements.

**Test plan:**

- Create one pending intake item and several existing issues.
- Assert similar active same-project issues are returned.
- Assert unrelated, archived, draft, deleted, and cross-project issues are excluded.
- Test permissions match current intake read rules.

**Risks and gotchas:**

- A naive similarity algorithm can be noisy. Keep this framed as suggestions, not automatic dedupe.
- Search extensions or OpenSearch would expand the scope too much for a mid-level first pass.

## Story 8: Add Cycle Progress Snapshot Refresh Endpoint

**PM assignment:** As a project admin, I want to refresh a cycle's progress snapshot on demand, so that analytics remain correct after issue transfers or manual data repair.

**Code paths to read:**

- `apps/api/plane/app/views/cycle/base.py`
- `apps/api/plane/db/models/cycle.py`
- `apps/api/plane/utils/analytics_plot.py`
- `apps/api/plane/utils/cycle_transfer_issues.py`
- `apps/api/plane/app/serializers/cycle.py`

**Acceptance criteria:**

- Project admins and members can trigger a snapshot refresh if current cycle permissions allow it.
- The refresh recomputes counts from `Issue.issue_objects`.
- `Cycle.progress_snapshot` is updated consistently.
- Existing analytics fallback behavior remains intact.

**Implementation plan:**

1. Read `CycleProgressEndpoint` and `CycleAnalyticsEndpoint`.
2. Extract the duplicated count/distribution logic into a helper if it is currently embedded in a view.
3. Add a small `POST` endpoint for refreshing one cycle's snapshot.
4. Scope the query by workspace slug, project ID, and cycle ID.
5. Increment or update versioning only if the current model semantics require it.

**Test plan:**

- Build a cycle with backlog, started, completed, and cancelled issues.
- Call the refresh endpoint and assert snapshot counts match live issue counts.
- Verify archived, deleted, and draft issues are excluded.
- Verify unauthorized users cannot refresh the snapshot.

**Risks and gotchas:**

- Analytics currently falls back to live queries when no snapshot exists. Do not remove that path.
- Burndown and date labels may have timezone assumptions.

## Story 9: Paste-Friendly Onboarding Invites

**PM assignment:** As a new workspace creator, I want to paste a comma-separated or newline-separated list of email addresses during onboarding, so that I can invite my team without filling one row at a time.

**Code paths to read:**

- `apps/web/core/components/onboarding/root.tsx`
- `apps/web/core/components/onboarding/steps/team/root.tsx`
- `apps/web/core/components/onboarding/steps/common/header.tsx`
- `apps/web/core/services/workspace.service.ts`

**Acceptance criteria:**

- Pasting multiple emails creates multiple invite rows.
- Commas, semicolons, spaces, and newlines are handled.
- Duplicate emails are ignored or clearly flagged.
- Invalid emails do not silently disappear.
- The existing invite payload shape is unchanged.

**Implementation plan:**

1. Read the team onboarding step and identify the form library and `useFieldArray` usage.
2. Add an `onPaste` handler to the email input row.
3. Parse pasted text into candidate emails, trim whitespace, dedupe, and validate.
4. Append valid emails using the existing row mechanism and preserve the default role.
5. Surface invalid pasted values through the existing validation UI.
6. Keep the current "I'll do it later" and submit flows unchanged.

**Test plan:**

- Manual-test single paste, comma paste, newline paste, semicolon paste, duplicates, invalid values, empty rows, role changes, and submit.
- Run `pnpm --filter web check:types`.
- Run `pnpm --filter web check:lint`.

**Risks and gotchas:**

- Existing validation is row-based. Pasted invalid values can accidentally block all submission if error state is not tied to the right row.
- Keep Enter-key behavior from the current form.

## Story 10: Add Notification Sidebar Search

**PM assignment:** As a workspace user, I want to search visible notifications by title, actor, and project, so that I can quickly find a recent update.

**Code paths to read:**

- `apps/web/core/components/workspace-notifications/sidebar/root.tsx`
- `apps/web/core/components/workspace-notifications/sidebar/header/root.tsx`
- `apps/web/core/components/workspace-notifications/sidebar/notification-card/content.tsx`
- `apps/web/core/store/notifications/workspace-notifications.store.ts`
- `apps/web/ce/components/workspace-notifications/list-root.tsx`

**Acceptance criteria:**

- A search input filters the currently loaded notifications.
- Search composes with existing tabs and filters.
- Empty states distinguish "no notifications" from "no search matches."
- Refresh and mark-read actions keep their current behavior.

**Implementation plan:**

1. Read how notification IDs and entities are stored in `workspace-notifications.store.ts`.
2. Decide whether the query should live in component state or store state. Use component state if persistence is not needed.
3. Filter loaded notification IDs client-side by fields already present in the notification data.
4. Add the input near the header or filters without disturbing the detail pane layout.
5. Reuse the existing empty-state component with search-aware text.

**Test plan:**

- Manual-test all notifications, mentions, archived, snoozed, refresh, mark all read, selected notification pane, and empty search states.
- Run `pnpm --filter web check:types`.
- Run `pnpm --filter web check:lint`.

**Risks and gotchas:**

- Notifications are paginated. Client-side search should be described as searching loaded notifications only.
- Do not reset existing filters when the search query changes.

## Section 3: Workspace, Admin, And Public Space UX

These stories live mostly in `apps/web`, `apps/admin`, and `apps/space`. They are grouped together because they are UI-heavy but still require careful respect for existing stores, routing, and permission boundaries.

## Story 11: Add Keyboard Reorder For Home Widgets

**PM assignment:** As a keyboard user, I want to reorder home dashboard widgets without dragging, so that widget customization is accessible.

**Code paths to read:**

- `apps/web/core/components/home/home-dashboard-widgets.tsx`
- `apps/web/core/components/home/widgets/manage/index.tsx`
- `apps/web/core/components/home/widgets/manage/widget-list.tsx`
- `apps/web/core/components/home/widgets/manage/widget-item.tsx`
- `apps/web/core/store/workspace/home.ts`

**Acceptance criteria:**

- Each widget row has keyboard-accessible move-up and move-down controls.
- The first enabled row cannot move up and the last enabled row cannot move down.
- Existing drag-and-drop behavior still works.
- Failed reorder requests roll back the UI.

**Implementation plan:**

1. Read the manage widgets modal and `reorderWidget` store action.
2. Add icon buttons to `widget-item.tsx` with accessible labels.
3. Use the existing `reorderWidget(workspaceSlug, widgetKey, destinationId, edge)` path.
4. Map up/down movement to the current `reorder-above` or below semantics after checking how `orderedWidgets` is sorted.
5. Preserve focus after a successful reorder.

**Test plan:**

- Manual-test first, middle, and last widget movement.
- Manual-test failed API response if the store already has rollback behavior.
- Verify keyboard tab order and screen-reader labels.
- Run `pnpm --filter web check:types`.

**Risks and gotchas:**

- `orderedWidgets` may sort by descending `sort_order`; visual direction and API direction are easy to invert.
- Keep the drag handle intact.

## Story 12: Add Workspace Member Status Filters

**PM assignment:** As a workspace admin, I want quick filters for active members, inactive members, and pending invites, so that I can review workspace access faster.

**Code paths to read:**

- `apps/web/app/(all)/[workspaceSlug]/(settings)/settings/(workspace)/members/page.tsx`
- `apps/web/core/components/workspace/settings/members-list.tsx`
- `apps/web/core/components/workspace/settings/members-list-item.tsx`
- `apps/web/ce/components/workspace/settings/useMemberColumns.tsx`
- `apps/web/core/components/ui/loader/settings/members.tsx`

**Acceptance criteria:**

- The members page has an all/active/inactive/pending filter.
- Search and status filtering work together.
- Non-admin users keep their current view and permissions.
- Pending invites remain visible only where they are already allowed.

**Implementation plan:**

1. Read the members page data fetching and SWR usage.
2. Add a local status filter near existing search controls.
3. Filter current member and invite data client-side.
4. Keep pending invite collapsible behavior for admins.
5. Add zero-result text for each status state.

**Test plan:**

- Manual-test each filter, search plus filter, pending invites, non-admin access, loading state, and empty state.
- Run `pnpm --filter web check:types`.
- Run `pnpm --filter web check:lint`.

**Risks and gotchas:**

- Members and invitations are fetched together. Avoid new network requests for local filters.
- Do not expose pending invites to roles that cannot currently see them.

## Story 13: Add Admin Workspace Search And Sort

**PM assignment:** As an instance admin, I want to search and sort the workspace list, so that I can manage large instances without paging blindly.

**Code paths to read:**

- `apps/admin/app/(all)/(dashboard)/workspace/page.tsx`
- `apps/admin/components/workspace/list-item.tsx`
- `apps/admin/store/workspace.store.ts`
- `apps/admin/hooks/store/use-workspace.tsx`
- `apps/admin/components/common/page-wrapper.tsx`

**Acceptance criteria:**

- Admins can search loaded workspaces by name or slug.
- Admins can sort loaded workspaces by a small set of visible fields.
- The existing load-more flow still works.
- Empty states explain when no loaded workspace matches.

**Implementation plan:**

1. Read the admin workspace page and MobX store.
2. Add local search and sort state above the list.
3. Use `workspaceIds` and `getWorkspaceById` to filter/sort loaded workspaces.
4. Keep load-more controls visible when more workspaces exist.
5. Do not claim server-global search unless a backend endpoint is added.

**Test plan:**

- Manual-test initial loading, search by name, search by slug, sort changes, load more after search, and create workspace link.
- Run `pnpm --filter admin check:types`.
- Run `pnpm --filter admin check:lint`.

**Risks and gotchas:**

- The store may only know loaded pages. A global search would require API work.
- Sorting should not mutate the canonical store order unless the store already supports it.

## Story 14: Add SMTP Security Validation Helper

**PM assignment:** As an instance admin, I want SMTP security settings to flag invalid combinations before save, so that email setup mistakes are easier to fix.

**Code paths to read:**

- `apps/admin/app/(all)/(dashboard)/email/page.tsx`
- `apps/admin/app/(all)/(dashboard)/email/email-config-form.tsx`
- `apps/admin/app/(all)/(dashboard)/email/test-email-modal.tsx`
- `apps/admin/components/common/controller-input.tsx`
- `apps/admin/store/instance.store.ts`

**Acceptance criteria:**

- TLS and SSL cannot be enabled together.
- Common port/security mismatches show a helpful warning.
- Required fields still use the existing form validation style.
- "Send test email" is disabled when the form is invalid.

**Implementation plan:**

1. Read `email-config-form.tsx` and the current `handleEmailSecurityChange` behavior.
2. Add validation or warning logic for TLS/587, SSL/465, and no-security cases.
3. Preserve current config payload values, including string values like `"0"` and `"1"` if that is what the store expects.
4. Disable test email submission while the form has required-field or security-mode errors.
5. Keep warning copy short and specific.

**Test plan:**

- Manual-test TLS, SSL, no security, missing host, missing port, dirty state, save success, save failure, and test-email modal state.
- Run `pnpm --filter admin check:types`.
- Run `pnpm --filter admin check:lint`.

**Risks and gotchas:**

- Instance config values may be strings even when they represent booleans.
- Do not block unusual but valid SMTP setups with overly strict validation. Warnings can be safer than hard errors.

## Story 15: Add Space Due-Date Visibility Toggle

**PM assignment:** As a public Space visitor, I want a simple control to show or hide due dates on issue cards, so that I can scan either compactly or with schedule context.

**Code paths to read:**

- `apps/space/components/issues/navbar/controls.tsx`
- `apps/space/components/issues/issue-layouts/properties/due-date.tsx`
- `apps/space/components/issues/issue-layouts/properties/all-properties.tsx`
- `apps/space/components/issues/issue-layouts/list/block.tsx`
- `apps/space/components/issues/issue-layouts/kanban/block.tsx`
- `apps/space/store/issue-filters.store.ts`
- `apps/space/types/issue.d.ts`

**Acceptance criteria:**

- A public visitor can toggle due-date visibility.
- List and kanban layouts both respect the setting.
- Issues without target dates render cleanly.
- Current filters and layout selection are not broken.

**Implementation plan:**

1. Read Space issue layout property rendering.
2. Add a display preference such as `show_due_date` to the existing filter/display store if that is where comparable display choices live.
3. Add a compact toggle in `controls.tsx`.
4. Gate due-date rendering through `all-properties.tsx` or the nearest shared property component.
5. Decide whether the preference should live only in store state or also in query params.

**Test plan:**

- Manual-test list layout, kanban layout, no due date, overdue date, completed issue, mobile layout, iframe mode, and existing filter query params.
- Run `pnpm --filter space check:types`.

**Risks and gotchas:**

- Space query params are intentionally limited. Adding a display param may affect shared links.
- Keep public Space lightweight; avoid pulling in web-app-only stores or UI assumptions.

## Section 4: Sharing, Collaboration, And Webhook Operations

These stories cross public sharing, live collaboration, and webhook operations. They are grouped together because they all involve trust boundaries: copied public links, collaborative document state, and outbound integration delivery.

## Story 16: Preserve Space Peek Context In Share Links

**PM assignment:** As a public Space visitor, I want copied issue links to preserve filters, layout, selected issue, and peek mode, so that recipients land in the same context.

**Code paths to read:**

- `apps/space/components/issues/peek-overview/header.tsx`
- `apps/space/components/issues/navbar/controls.tsx`
- `apps/space/store/issue-detail.store.ts`
- `apps/space/helpers/query-param-generator.ts`
- `apps/space/app/issues/[anchor]/page.tsx`
- `apps/space/components/issues/peek-overview/layout.tsx`

**Acceptance criteria:**

- Copied links include the selected issue and current peek mode.
- Existing filters and board layout are preserved.
- Invalid or old links still open safely.
- Clipboard failure gives user feedback.

**Implementation plan:**

1. Read how Space currently writes filter query params.
2. Update copy-link construction to include current search params, `peekId`, and a validated peek mode.
3. Initialize the issue detail store from URL params when valid.
4. Keep fallback behavior for links that only contain `peekId`.
5. Preserve the current clipboard permission checks and toast behavior.

**Test plan:**

- Manual-test side, modal, and full peek modes.
- Copy a link, open it in a new tab, and verify the same issue/context opens.
- Test invalid peek mode params and clipboard-denied browsers.
- Run `pnpm --filter space check:types`.

**Risks and gotchas:**

- Full-screen peek mode may not show the same controls as side mode.
- Avoid copying transient state that becomes invalid after an issue is closed.

## Story 17: Add Collaboration Connection State Banner

**PM assignment:** As a project member editing a page, I want clear connection, reconnecting, sync, and forced-close states, so that I know whether my changes are safe.

**Code paths to read:**

- `packages/editor/src/core/hooks/use-yjs-setup.ts`
- `packages/editor/src/core/hooks/use-collaborative-editor.ts`
- `apps/live/src/extensions/force-close-handler.ts`
- `apps/web/core/hooks/use-collaborative-page-actions.tsx`

**Acceptance criteria:**

- Users see a small status indicator for connecting, reconnecting, synced, and failed/forced-close states.
- Forced-close reasons such as document-too-large, page-locked, or page-archived are user-readable.
- Transient reconnects do not block typing unnecessarily.
- Duplicate toasts or banners are avoided.

**Implementation plan:**

1. Read the editor collaboration hooks and identify the current `CollabStage` states.
2. Normalize those states into a small display model.
3. Expose the display model to the page editor UI through an existing hook or a new small component.
4. Use `force-close-handler.ts` reason codes for forced-close messaging.
5. Keep the UI compact and avoid changing document synchronization logic.

**Test plan:**

- Unit-test forced-close code mapping if the helper is exported.
- Manually test reconnect, auth failure, page lock/archive, document-too-large, and normal synced editing.
- Run package/web type checks for changed areas.

**Risks and gotchas:**

- Hocuspocus callbacks can fire quickly. Debounce or collapse display transitions where needed.
- IndexedDB local readiness can look like a successful sync before server sync completes.

## Story 18: Add Live Document Save Failure Telemetry

**PM assignment:** As an operator, I want live document fetch and store failures to include request and document context, so that support can debug collaboration incidents faster.

**Code paths to read:**

- `apps/live/src/extensions/database.ts`
- `apps/live/src/lib/errors.ts`
- `apps/live/src/server.ts`
- `packages/logger/src/config.ts`
- `apps/live/src/utils/broadcast-error.ts`

**Acceptance criteria:**

- Live document load/store failures log safe structured context.
- Logs include operation, document type, page ID where available, and a request or correlation ID.
- User-facing broadcast errors do not leak document content, cookies, or secrets.
- Oversized document handling remains intact.

**Implementation plan:**

1. Read the database extension load/store flow.
2. Add a small request ID propagation or generation mechanism for live operations.
3. Wrap failure logs with safe fields: operation, page ID, document type, workspace slug if already available, and error code.
4. Keep `broadcastError` messages short and sanitized.
5. Do not log document bodies or request headers.

**Test plan:**

- Add Vitest coverage for error wrapping if the helper is isolated.
- Manually verify logs for fetch failure, store failure, and document-too-large.
- Confirm the client only receives safe messages.

**Risks and gotchas:**

- Live uses REST and WebSocket paths. The same context may not be available in both.
- Logs are useful only if they are safe; document content and cookies must stay out.

## Story 19: Add Webhook Delivery Retry Timeline

**PM assignment:** As a workspace admin, I want to inspect each webhook delivery attempt and retry outcome, so that I can fix broken integrations without asking engineering.

**Code paths to read:**

- `apps/api/plane/bgtasks/webhook_task.py`
- `apps/api/plane/db/models/webhook.py`
- `apps/api/plane/app/views/webhook/base.py`
- `apps/api/plane/app/serializers/webhook.py`
- `apps/web/core/services/webhook.service.ts`
- `apps/web/core/store/workspace/webhook.store.ts`
- `apps/web/core/components/web-hooks/webhooks-list-item.tsx`
- `apps/web/core/components/web-hooks/generated-hook-details.tsx`

**Acceptance criteria:**

- Webhook detail UI shows delivery attempts in chronological or newest-first order.
- Each attempt shows status, retry count, timestamp, and a safe error or response preview.
- Secret keys remain hidden.
- Failed deliveries are understandable without reading server logs.

**Implementation plan:**

1. Build on the log filtering work from Story 6 if it exists.
2. Extend backend log serializer fields only as needed for attempt display.
3. Add service/store methods in the existing webhook service and store.
4. Add a timeline section to webhook details or generated hook details.
5. Bound response/request previews and redact sensitive fields.

**Test plan:**

- Backend contract-test log response shape.
- Unit-test fallback log creation in `webhook_task.py` if practical.
- Manually test UI with success, retrying, failed, and deactivated webhook states.

**Risks and gotchas:**

- Logs may exist in Mongo or Postgres depending on the path.
- Response bodies may contain receiver-side secrets. Treat previews as sensitive by default.

## Story 20: Add Safe Manual Webhook Redelivery

**PM assignment:** As a workspace admin, I want to resend a failed webhook delivery, so that I can verify a receiver fix without waiting for a new Plane event.

**Code paths to read:**

- `apps/api/plane/bgtasks/webhook_task.py`
- `apps/api/plane/app/views/webhook/base.py`
- `apps/api/plane/app/urls/webhook.py`
- `apps/web/core/services/webhook.service.ts`
- `apps/web/core/components/web-hooks/webhooks-list-item.tsx`

**Acceptance criteria:**

- Only authorized workspace admins can request redelivery.
- Redelivery uses stored safe payload data.
- Inactive webhooks and malformed logs return clear errors.
- UI shows loading, success, and failure states.

**Implementation plan:**

1. Read the webhook send task and log model.
2. Add a permissioned endpoint for resending one stored log.
3. Reconstruct payload only from fields already stored for delivery.
4. Enqueue the existing send task if it can safely handle redelivery, or add a resend-specific task.
5. Add a redelivery action in the webhook UI only for eligible failed logs.

**Test plan:**

- Contract-test admin-only access.
- Contract-test inactive webhook handling.
- Contract-test malformed or missing log payload.
- Task-test outbound request behavior with a mocked HTTP call.
- Manual-test disabled/loading states in the UI.

**Risks and gotchas:**

- Old logs may not contain enough request data to resend.
- Re-signing payloads must be done carefully so receivers can trust the retry.

## Section 5: Operations, Security, And Test Infrastructure

These stories are intentionally last. They involve operational semantics, observability, authentication hardening, and test infrastructure, so they should be implemented after a developer understands Plane's API, frontend, and live-service conventions.

## Story 21: Improve Export Job Status Clarity

**PM assignment:** As a workspace admin exporting issues, I want export status, failure reason, and expiry to be clear, so that I know whether to retry or download.

**Code paths to read:**

- `apps/api/plane/bgtasks/export_task.py`
- `apps/api/plane/bgtasks/exporter_expired_task.py`
- `apps/api/plane/app/views/exporter/base.py`
- `apps/api/plane/db/models/exporter.py`
- `apps/web/core/services/integrations/integration.service.ts`
- `apps/web/app/(all)/[workspaceSlug]/(settings)/settings/(workspace)/exports/page.tsx`

**Acceptance criteria:**

- Export rows show queued, processing, completed, failed, and expired states clearly.
- Failure reason is surfaced when available.
- Download availability reflects expiry behavior.
- Frontend polls or refreshes while an export is in progress.

**Implementation plan:**

1. Read `ExporterHistory` fields and the exporter task.
2. Confirm which fields the exporter API returns today.
3. Add missing safe fields to the serializer or view response.
4. Update the exports settings page to render status, reason, and expiry copy.
5. Add a small polling loop while any export is queued or processing.

**Test plan:**

- Unit-test invalid provider or failed storage marks an export failed with a reason.
- Manual-test queued, processing, completed, failed, and expired states.
- Verify expired signed URLs are not exposed as active downloads.
- Run web type checks for the settings page.

**Risks and gotchas:**

- S3 and MinIO behavior may differ.
- Large exports can take time; do not make the UI feel stuck while waiting.

## Story 22: Add Celery Beat Job Inventory Endpoint

**PM assignment:** As a self-hosted instance admin, I want a read-only list of scheduled background jobs, so that I can confirm cleanup, notifications, and automation are configured.

**Code paths to read:**

- `apps/api/plane/celery.py`
- `apps/api/plane/settings/common.py`
- `apps/api/plane/app/views/workspace/base.py`
- `apps/api/plane/app/views/api.py`
- `apps/api/plane/tests/contract/app/test_authentication.py`

**Acceptance criteria:**

- An authorized admin can see configured beat job names, task paths, and schedule summaries.
- Non-admin users cannot access the endpoint.
- No secrets or environment-specific credentials are returned.
- The endpoint is read-only.

**Implementation plan:**

1. Read `apps/api/plane/celery.py` and identify where beat schedules are defined.
2. Choose an existing admin or instance API pattern for permissioning.
3. Add a small endpoint that serializes schedule name, task, and human-readable schedule.
4. Avoid exposing task args if they may contain sensitive values.
5. Add tests before adding any UI.

**Test plan:**

- Contract-test authorized and unauthorized access.
- Unit-test the serializer/helper returns known configured jobs.
- Verify the response contains no env values or secrets.

**Risks and gotchas:**

- The project uses `django_celery_beat.schedulers.DatabaseScheduler`; runtime schedules may differ from static config.
- This endpoint should be inventory only, not a job control plane.

## Story 23: Add API Activity Log Redaction

**PM assignment:** As a security-conscious admin, I want external API activity logs to redact sensitive headers and tokens, so that observability does not create a new data leak.

**Code paths to read:**

- `apps/api/plane/middleware/logger.py`
- `apps/api/plane/bgtasks/logger_task.py`
- `apps/api/plane/db/models/api.py`
- `apps/api/plane/tests/unit/middleware/test_db_routing.py`
- `apps/api/plane/tests/conftest_external.py`

**Acceptance criteria:**

- `Authorization`, `Cookie`, and API-key style headers are redacted before logging.
- Obvious token fields in request or response payloads are redacted where payload logging exists.
- Route, status, duration, and method fields remain useful.
- Binary or non-JSON bodies do not crash logging.

**Implementation plan:**

1. Read the current API logging middleware and background logger task.
2. Add a shared redaction helper near the logging code.
3. Apply the helper before dispatching log payloads to background work.
4. Add tests for headers, JSON bodies, malformed bodies, and binary bodies.
5. Keep the helper explicit and easy to audit.

**Test plan:**

- Unit-test header redaction.
- Unit-test body redaction for token-like keys.
- Middleware-test that `process_logs.delay` receives redacted data.
- Regression-test that timing/status metadata remains present.

**Risks and gotchas:**

- Current logging may stringify headers. Redacting after stringification is more fragile than redacting structured data first.
- Generated tokens in responses must not be preserved in logs.

## Story 24: Upgrade Live Shared Secret Checks To HMAC

**PM assignment:** As a platform engineer, I want live-server protected endpoints to use signed requests, so that a leaked static header is less useful.

**Code paths to read:**

- `apps/live/src/lib/auth-middleware.ts`
- `apps/live/src/controllers/document.controller.ts`
- `apps/live/src/controllers/pdf-export.controller.ts`
- `apps/live/src/env.ts`
- `apps/api/plane/settings/common.py`
- `.env.example`
- `docs/onboarding/shared/02-local-setup.md`

**Acceptance criteria:**

- Live protected endpoints accept timestamped HMAC-signed requests.
- Requests outside an allowed clock skew are rejected.
- The old static secret can be accepted temporarily during rollout if needed.
- Rejected requests are logged without dumping signatures or secrets.
- Local setup documentation is updated.

**Implementation plan:**

1. Read the current live auth middleware and env parsing.
2. Define the signed payload shape: method, path, timestamp, body hash, and shared secret.
3. Add HMAC validation with a short clock-skew window.
4. Add temporary legacy fallback if deployments need a compatibility window.
5. Update API callers that contact live protected endpoints.
6. Update `.env.example` and `docs/onboarding/shared/02-local-setup.md`.

**Test plan:**

- Vitest-test valid signature, expired timestamp, wrong body, missing headers, and legacy fallback.
- Manual-test document and PDF export endpoints.
- Verify logs do not include secrets or signatures.

**Risks and gotchas:**

- Body parsing can change the bytes used for signing. Define the canonical body carefully.
- This is a cross-service rollout. Compatibility matters more than cleverness.

## Story 25: Add A Frontend Service And Store Test Harness

**PM assignment:** As a mid-level frontend developer, I want a small repeatable test pattern for web services and MobX stores, so that changes to settings, webhooks, and integrations are safer.

**Code paths to read:**

- `apps/web/package.json`
- `apps/web/core/services/webhook.service.ts`
- `apps/web/core/store/workspace/webhook.store.ts`
- `apps/web/core/services/integrations/integration.service.ts`
- `apps/live/vitest.config.ts`
- `docs/onboarding/shared/06-testing-roadmap.md`

**Acceptance criteria:**

- `apps/web` has a minimal test command or documented path toward one.
- The first tests are network-free and deterministic.
- Service tests cover API path construction.
- Store tests cover create, update, delete, and failure rollback for one store.
- The pattern is documented for future frontend tests.

**Implementation plan:**

1. Read `apps/live/vitest.config.ts` as a nearby TypeScript test reference.
2. Inspect `apps/web/package.json` scripts and path aliases.
3. Add the smallest viable Vitest setup for service/store tests.
4. Start with `webhook.service.ts` path construction tests.
5. Add `WebhookStore` tests using mocked services rather than rendering React.
6. Document the pattern in `docs/onboarding/shared/06-testing-roadmap.md` after the harness is real.

**Test plan:**

- Run `pnpm --filter web check:types`.
- Run the new web test command.
- Verify tests do not require browser rendering, network access, or a running API.

**Risks and gotchas:**

- The web app currently has less test infrastructure than the live app.
- React Router and app aliases may complicate module resolution. Keep the first harness focused on non-rendering service/store tests.
