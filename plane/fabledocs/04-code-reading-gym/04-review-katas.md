# Review Katas

Ten fake PRs to review. For each: read the intent + diff summary, then write findings graded **Blocking** (must fix before merge), **Important** (should fix), **Optional** (nice-to-have). Diffs are illustrative fake code, not from this repo, but each resembles real Plane code you can open. Practice *kind, specific* review language — the example comments model the tone.

---

## Kata 1: New "list all issues by assignee" endpoint
Author intent: add an endpoint returning issues for a given assignee.
Fake diff summary: adds `AssigneeIssuesEndpoint.get` that does `Issue.objects.filter(assignees=user_id)` and returns them, decorated `@allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST])`.
Resembles: `apps/api/plane/app/views/issue/base.py:80-194`.
Expected findings:
- **Blocking**: no workspace/project scoping — this returns issues across tenants (IDOR). Must filter `workspace__slug`/`project_id`.
- **Blocking**: uses `Issue.objects` not `issue_objects` — leaks drafts/archived/triage.
- **Important**: no guest row-level filter (`created_by`) like the list endpoint has (`base.py:299-310`).
- Optional: no pagination.
Good comment: > This looks close! One thing before merge: the query isn't scoped to the workspace/project from the URL, so a member of one workspace could read another's issues. Compare `retrieve` at `issue/base.py:485-490` for the tenant-scoped pattern. Also consider `issue_objects` to exclude drafts.

---

## Kata 2: "Speed up" issue create by removing the advisory lock
Author intent: create latency is high under load; remove the lock.
Fake diff: deletes the `pg_advisory_xact_lock` lines from `Issue.save()`, keeps `Max(sequence)+1`.
Resembles: `apps/api/plane/db/models/issue.py:206-236`.
Expected findings:
- **Blocking**: removing the lock reintroduces a read-then-insert race — concurrent creates in one project can get duplicate `sequence_id`. The lock is the invariant.
- **Important**: if latency is the real problem, measure whether the lock or the re-query is the cost first.
Good comment: > I get the goal, but this lock is load-bearing — it's what stops two simultaneous creates from getting the same sequence number. Before removing it, can we confirm with a query-count/timing measurement that the lock (not the post-save re-query at `base.py:421-460`) is the actual bottleneck? If it is, a per-project sequence table might beat both.

---

## Kata 3: Add a webhook without HMAC
Author intent: new internal integration doesn't need signing.
Fake diff: a new send path posts the payload without the `X-Plane-Signature` header.
Resembles: `apps/api/plane/bgtasks/webhook_task.py:314-322`.
Expected findings:
- **Important**: skipping HMAC means the receiver can't verify authenticity; even "internal" endpoints can be spoofed on a shared network.
- **Blocking (if URL is user-supplied)**: also skips the `validate_url` SSRF check — confirm it still runs.
Good comment: > For internal-only this is tempting, but we lose the receiver's ability to verify the payload came from us. Reusing the existing HMAC path (`webhook_task.py:314-322`) is cheap. Separately — does this path still re-validate the URL at send time?

---

## Kata 4: Optimistic update, no rollback
Author intent: make status changes feel instant.
Fake diff: sets the store value and calls `service.patch` without try/catch.
Resembles: `apps/web/core/store/issue/helpers/base-issues.store.ts:554-588`.
Expected findings:
- **Blocking**: on API failure the UI shows a change the server rejected. Needs the snapshot+rollback the base store already implements.
- Optional: surface the error to the user (toast).
Good comment: > The instant feel is great. We just need the rollback so a failed save doesn't leave the UI lying — `issueUpdate` in the base store clones `issueBeforeUpdate` and restores it in `catch`. Mind mirroring that here?

---

## Kata 5: `except Exception: pass` in a new task
Author intent: don't let a logging failure crash the task.
Fake diff: wraps the task body in a bare `except: pass`.
Resembles: `apps/api/plane/bgtasks/issue_activities_task.py:1612-1614`.
Expected findings:
- **Important**: swallowing *all* exceptions with no log hides failures — at least `log_exception` with context, ideally a metric.
- Optional: catch specific exceptions, not `Exception`.
Good comment: > Understandable instinct, but a silent `pass` means we'll never know when this breaks. Even the existing activity task logs (`issue_activities_task.py:1612-1614`) — can we add `log_exception(e, context={...})` and, if easy, a dropped-count metric?

---

## Kata 6: Add an index-less filter to a hot query
Author intent: filter the issue list by a new `external_source` column.
Fake diff: adds `.filter(external_source=...)` to the list queryset; no migration for an index.
Resembles: `apps/api/plane/app/views/issue/base.py:263-272`.
Expected findings:
- **Important**: filtering a large table on an unindexed column → sequential scans on a hot path. Add an index (with the write-cost caveat).
- Optional: confirm the column's selectivity justifies an index.
Good comment: > Works functionally; my only concern is performance on large projects — `external_source` isn't indexed, so this scans. Worth an index migration, noting it adds write cost. Have we checked selectivity?

---

## Kata 7: Cross-tenant "search" helper
Author intent: reuse a search function across workspaces.
Fake diff: a helper `search_issues(query)` that queries all issues, called from a workspace-scoped view.
Resembles: `apps/api/plane/app/views/search/`.
Expected findings:
- **Blocking**: the helper isn't tenant-scoped; the caller must pass and enforce the workspace. As written, it can return other tenants' data.
Good comment: > The helper is handy, but it needs the workspace/project as a required argument and must filter on it — otherwise any caller can accidentally search across tenants. Can we make the scope non-optional in the signature?

---

## Kata 8: Rename a serializer field
Author intent: `name` → `title` for clarity.
Fake diff: renames the field in `IssueSerializer` only.
Resembles: `apps/api/plane/app/serializers/issue.py`.
Expected findings:
- **Blocking**: breaks the frontend `@plane/types` `TIssue.name` with no compile error; the client silently gets `undefined`.
- **Important**: also breaks the external `api/v1/` contract and any integrations.
Good comment: > This is a public-contract change even though it's one line. `@plane/types` and the external API both expect `name`, and there's no compile-time link to catch the drift. Can we add `title` as an alias, update the TS types + a contract test together, and deprecate `name` over a release?

---

## Kata 9: Fetch two independent resources serially
Author intent: load an issue and its members.
Fake diff: `const issue = await getIssue(); const members = await getMembers();` where the two are independent.
Resembles: service call sites in `apps/web/core/store`.
Expected findings:
- **Important**: independent awaits run serially, doubling latency. Use `Promise.all`.
- Optional: consider error handling (`allSettled` if partial is acceptable).
Good comment: > These two calls don't depend on each other, so `Promise.all([...])` would roughly halve the load time. If one failing shouldn't block the other, `allSettled` is an option.

---

## Kata 10: Add a public endpoint reusing the authenticated serializer
Author intent: expose issues on the public space app.
Fake diff: a `space` view with `AllowAny` that returns `IssueSerializer(...).data` (the full authenticated serializer).
Resembles: `apps/api/plane/space/views/issue.py`.
Expected findings:
- **Blocking**: the authenticated serializer may expose private fields (assignee emails, internal ids) to anonymous users. Public endpoints need a dedicated, minimal serializer.
- **Important**: confirm the data is gated by a published DeployBoard, not just `AllowAny`.
Good comment: > Reusing `IssueSerializer` here risks leaking fields that are fine for members but not the public (e.g. assignee details). The space app should use a purpose-built public serializer, and the query should be gated on the board being published. Want to pair on the field list?

---

## Grading yourself

For each kata: did you catch every Blocking issue? (Missing a Blocking = a merged bug.) Were your comments *specific* (named a file/line and a fix) and *kind* (assumed good intent, offered a path)? Convert two of these into timed interview rounds in `08-interview-prep/05`.
