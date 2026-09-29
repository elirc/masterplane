# What Is Plane?

Plane is a self-hostable project and product work-management system. `README.md` describes it as software for "tracking issues, epics, and product roadmaps." The codebase models that around workspaces, projects, issues/work items, states, cycles, modules, views, pages, intake, assets, notifications, and realtime collaboration.

The product problem is coordination: teams need one place to capture work, organize it by project, prioritize it, group it into delivery windows or feature areas, collaborate on rich text, and expose selected project data publicly through Spaces.

## Core Domain Concepts

| Concept | Code source | Precise meaning in Plane |
| --- | --- | --- |
| Workspace | `Workspace` in `apps/api/plane/db/models/workspace.py` | Top-level tenant. Owns projects, members, teams, themes, user preferences, and workspace assets. Its `slug` is globally unique and is changed on soft delete. |
| Project | `Project` in `apps/api/plane/db/models/project.py` | Workspace-scoped container for work. Has an uppercase `identifier`, feature toggles (`cycle_view`, `module_view`, `page_view`, `intake_view`), membership, default state, and archive/close settings. |
| Issue / Work Item | `Issue` in `apps/api/plane/db/models/issue.py`; `EIssueServiceType.WORK_ITEMS` in `packages/types/src/issues/issue.ts` | Main unit of work. Belongs to one project/workspace and can have parent, state, priority, dates, labels, assignees, estimate point, issue type, links, relations, comments, attachments, votes, reactions, and rich text. |
| State | `State` and `StateGroup` in `apps/api/plane/db/models/state.py` | Project workflow state. Groups are `backlog`, `unstarted`, `started`, `completed`, `cancelled`, and `triage`. The default manager hides triage states. |
| Cycle | `Cycle` and `CycleIssue` in `apps/api/plane/db/models/cycle.py` | Project delivery window with dates, owner, progress snapshot, timezone, and joined issues. |
| Module | `Module` and `ModuleIssue` in `apps/api/plane/db/models/module.py` | Project feature area/initiative with lead, members, dates, status, links, user properties, and joined issues. |
| Page | `Page`, `ProjectPage`, `PageVersion` in `apps/api/plane/db/models/page.py` | Rich-text documentation/content. Live collaboration stores/syncs page content through `apps/live/src/extensions/database.ts`. |
| Intake | `Intake` and `IntakeIssue` in `apps/api/plane/db/models/intake.py` | Project intake queue. Intake uses statuses and the hidden triage-state path. |
| View | `IssueView` in `apps/api/plane/db/models/view.py` | Saved filtered/sorted issue view with filters, display filters, display properties, rich filters, logo props, and access. |
| Space / Deploy Board | `apps/space`, `DeployBoard`, `ProjectDeployBoard` | Public-facing project/issue surfaces. `ProjectDeployBoard` is marked deprecated in `project.py`. |

## Glossary

| Term | Meaning in this repo |
| --- | --- |
| Admin / Member / Guest | Role values `20`, `15`, `5`; checked by `allow_permission()` and membership rows. |
| API token | External API auth token stored in `APIToken`; sent as `X-Api-Key`. |
| Archive | `archived_at` fields on issues/projects/cycles/modules; default issue manager excludes archived rows. |
| Assignee | User assigned to an issue through `IssueAssignee`; frontend field `assignee_ids`. |
| Attachment / Asset | Files are mostly `FileAsset` rows with S3/MinIO storage and `is_uploaded`; legacy `IssueAttachment` also exists. |
| BaseModel | Abstract UUID/audit/soft-delete base in `apps/api/plane/db/models/base.py`. |
| CE | Community Edition; community-specific web code appears under `apps/web/ce`. |
| Celery | Background job system configured in `apps/api/plane/celery.py`. |
| CORS | Cross-Origin Resource Sharing; configured in `apps/api/plane/settings/common.py`. |
| CSRF | Cross-Site Request Forgery; Django middleware exists, while `BaseSessionAuthentication` disables DRF CSRF enforcement. |
| Draft issue | Draft work item models in `apps/api/plane/db/models/draft.py`; frontend store type `WORKSPACE_DRAFT`. |
| Estimate | `Estimate` and `EstimatePoint`; issue field `estimate_point`. |
| Hocuspocus / Yjs | Collaboration server/document model used by `apps/live`. |
| Identifier | Short uppercase project key; issue display IDs combine project identifier and `sequence_id`. |
| Instance | Self-managed installation metadata in `apps/api/plane/license/models/instance.py`; admin UI calls it god-mode. |
| Label | Project/workspace label assigned through `IssueLabel`. |
| Live | Node/Express/Hocuspocus service in `apps/live`. |
| Redis | Django cache, magic-code auth storage, live pub/sub. |
| S3 / MinIO | Object storage; local compose runs MinIO and Django uses `S3Storage`. |
| Session | Django-backed session; normal cookie `session-id`, admin cookie `admin-session-id`. |
| Soft delete | `deleted_at` from `SoftDeleteModel`; default managers hide deleted rows. |
| Sort order | Float ordering used by issues/cycles/modules/user properties. |
| Triage | Hidden state group used by intake; `State.objects` excludes it. |
| Webhook | `Webhook`, `WebhookLog`, `ProjectWebhook`; model validators allow HTTP/HTTPS and reject literal localhost/127.0.0.1. |

## Existing Docs

Already covered: `README.md`, `CONTRIBUTING.md`, `docs/linting.md`, `apps/api/plane/tests/README.md`, `apps/api/plane/tests/TESTING_GUIDE.md`, and deployment READMEs under `deployments/*`.

Missing before this suite: codebase-specific architecture, model inventory, request lifecycles, frontend state/data-fetching patterns, backend permission/auth details, and level-specific onboarding paths.
