# Domain Glossary

Product nouns and where they live in code. Plane borrows Jira/Linear vocabulary but renames some things — the confusing pairs are flagged.

| Term | What it means | Code location |
| --- | --- | --- |
| **Workspace** | Top-level tenant; a company/team's container. Slug-addressed (`/api/workspaces/{slug}/...`). | `apps/api/plane/db/models/workspace.py` |
| **Project** | A container of work items within a workspace. Has members, states, a default assignee. | `apps/api/plane/db/models/project.py` |
| **Work item / Issue** | The atomic unit of work. Code calls it `Issue`; newer UI calls it "work item". **These are the same thing.** | `apps/api/plane/db/models/issue.py:105` |
| **Epic** | A large work item type. In code, an issue with `is_epic`/epic service type (`EIssueServiceType.EPICS`). | `apps/web/core/store/issue/.../epic`, `issue.service.ts:118-120` |
| **Cycle** | A sprint — a time-boxed set of issues. `CycleIssue` is the join. | `db/models/cycle.py`, `views/cycle/` |
| **Module** | A grouping of issues toward a deliverable (epic-like, but distinct from Epic). `ModuleIssue` is the join. **Don't confuse Module (product) with a code module.** | `db/models/module.py`, `views/module/` |
| **State** | The workflow status of an issue (e.g. Todo/In Progress/Done), grouped by `StateGroup` (backlog/unstarted/started/completed/cancelled/triage). | `db/models/state.py` |
| **Intake** | The triage inbox — externally/loosely submitted items awaiting acceptance into a project. `IntakeIssue` links them. | `db/models/intake.py`, `views/intake/` |
| **Triage** | A special state group for un-accepted items; `IssueManager` *excludes* triage from `issue_objects`. | `issue.py:98`, `state.py` StateGroup.TRIAGE |
| **Page** | A collaborative rich-text document (wiki-style). Edited via the live server. Stored in three formats. | `db/models/page.py`, `apps/live/` |
| **Label** | A tag on issues (M2M via `IssueLabel`). | `db/models/label.py` |
| **Estimate / Estimate Point** | Story-point-like sizing; `EstimatePoint` is the FK target on an issue. | `db/models/estimate.py`, `issue.py:128` |
| **View** | A saved filter/layout over issues (list/kanban/calendar/gantt/spreadsheet). | `db/models/view.py`, `store/issue/project-views` |
| **Sticky** | A personal sticky note (not attached to an issue). | `db/models/sticky.py` |
| **Deploy Board** | The published/public configuration for a project or view — what the `space` app serves anonymously. | `db/models/deploy_board.py` |
| **Space** | The anonymous public-facing app + API (`api/public/`). Reads published boards. | `apps/space`, `apps/api/plane/space` |
| **Favorite** | A user's pinned entity (project/view/etc.). | `db/models/favorite.py` |
| **Recent visit** | Tracking of what a user recently opened (written async on reads). | `db/models/recent_visit.py`, `bgtasks/recent_visited_task.py` |
| **Member / Role** | Workspace or Project membership carrying a role: ADMIN=20, MEMBER=15, GUEST=5. | `permissions/base.py:13-17`, `db/models/workspace.py`, `project.py` |
| **Webhook** | A user-configured outbound HTTP callback on events; HMAC-signed, auto-disabled after failures. | `db/models/webhook.py`, `bgtasks/webhook_task.py` |
| **Activity** | An audit record of a field change on an issue; feeds the history UI and notifications. | `db/models/issue.py` (IssueActivity), `bgtasks/issue_activities_task.py` |
| **Asset / FileAsset** | An uploaded file, linked to an entity via `EntityTypeContext`. Uploaded direct-to-storage. | `db/models/asset.py`, `views/asset/` |
| **Instance** | A single self-hosted deployment's configuration (license, admin). Managed by the `admin` app. | `apps/api/plane/license`, `apps/admin` |
| **CE / EE** | Community Edition / Enterprise Edition. Split by module aliasing (`plane-web`), not branches. | `apps/web/core` vs `apps/web/ce`, `@/plane-web/*` |

## Confusing pairs to keep straight

- **Issue vs Work item**: same entity, different era of naming. Model = `Issue`.
- **Module (product feature) vs module (code file)**: the product "Module" groups issues; a code module is just a file. Context disambiguates.
- **Cycle vs Module**: both group issues, but Cycle is time-boxed (a sprint) and Module is scope-boxed (a deliverable). An issue can be in one cycle and multiple modules.
- **State vs StateGroup**: State is the specific status ("In Review"); StateGroup is the category ("started"). Grouping/filtering often keys on the group.
- **Intake vs Triage**: Intake is the feature (the inbox); Triage is the state group items sit in before acceptance.
- **Space vs Workspace**: Space = public/anonymous app; Workspace = the tenant. Unrelated despite the rhyme.
- **`objects` vs `issue_objects`**: two managers on `Issue`. `issue_objects` excludes triage/archived/drafts; `objects` includes them. Using the wrong one changes results silently.

Drill: for five of these terms, find both the model and one view that uses it. Grade yourself on whether you can explain Cycle-vs-Module and Intake-vs-Triage to a new hire in two sentences each.
