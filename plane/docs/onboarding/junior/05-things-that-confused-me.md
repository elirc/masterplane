# Things That Confused Me

## 1. `Issue.objects` vs `Issue.issue_objects`

`Issue.issue_objects` excludes triage, archived, archived-project, and draft issues. Use it for normal visible issues.

## 2. Triage Is A State Group

`StateGroup.TRIAGE` sits beside `BACKLOG`, `STARTED`, and `COMPLETED`. Default `State.objects` hides it; `State.triage_objects` returns it.

## 3. Issue Numbers Are Created In `save()`

`Issue.save()` locks per project, reads `IssueSequence`, sets `sequence_id`, and creates a new sequence row.

## 4. Soft Delete Is Everywhere

Default managers hide rows with `deleted_at`. `all_objects` includes them.

## 5. Unique Constraints Include `deleted_at`

Active rows stay unique while soft-deleted names can be reused.

## 6. The Frontend Has Both SWR And MobX

SWR preloads reference data. MobX stores manage issue boards, pagination, grouping, and optimistic updates.

## 7. `next/navigation` Imports In React Router

`apps/web/vite.config.ts` aliases Next-style imports to local shims.

## 8. Assets Are Created Before Upload

Upload endpoints create `FileAsset`, return presigned upload data, then PATCH `is_uploaded=True`.

## 9. `ProjectBaseModel` Fills Workspace

Many project-scoped models have `project` and `workspace`; `ProjectBaseModel.save()` sets workspace from project.

## 10. Some Updates Return `204`

The frontend often already updated MobX optimistically, so success can mean "keep your local update."

## 11. Live Auth Uses Cookies

`apps/live/src/lib/auth.ts` checks the user's cookie against Django `/api/users/me/`.

## 12. Base API Exception Handling Is Odd

`BaseViewSet.dispatch()` computes a handled response but returns `exc`. If you work on errors, test failure cases directly.
