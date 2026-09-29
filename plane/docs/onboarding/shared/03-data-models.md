# Data Models

The database schema lives primarily in `apps/api/plane/db/models`. Instance/admin installation models live in `apps/api/plane/license/models/instance.py`. Most models inherit `BaseModel`, which gives UUID primary keys, created/updated audit fields, and soft deletion through `deleted_at`.

```mermaid
erDiagram
  Workspace ||--o{ WorkspaceMember : has
  Workspace ||--o{ Project : owns
  Project ||--o{ ProjectMember : has
  Project ||--o{ State : defines
  Project ||--o{ Issue : contains
  Project ||--o{ Cycle : plans
  Project ||--o{ Module : groups
  Project ||--o{ Label : categorizes
  Project ||--o{ Intake : receives
  Project ||--o{ Page : documents
  Issue ||--o{ IssueAssignee : assigns
  Issue ||--o{ IssueLabel : labels
  Issue ||--o{ IssueComment : discusses
  Issue ||--o{ IssueRelation : relates
  Issue ||--o{ FileAsset : attaches
  Issue }o--o{ Cycle : CycleIssue
  Issue }o--o{ Module : ModuleIssue
  User ||--o{ WorkspaceMember : joins
  User ||--o{ ProjectMember : joins
  User ||--o{ Notification : receives
```

## Hidden Model Mechanics

- `SoftDeletionManager` hides rows where `deleted_at` is not null; `all_objects` includes them.
- Many uniqueness rules include `deleted_at` plus conditional unique constraints for active rows.
- `ProjectBaseModel.save()` and `WorkspaceBaseModel.save()` auto-fill `workspace`.
- `BaseModel.save()` auto-populates `created_by` and `updated_by` from the current request user.
- `Issue.save()` assigns default state, sets/clears `completed_at`, creates per-project `sequence_id` under a PostgreSQL advisory lock, strips HTML, sets sort order, and creates `IssueSequence`.
- `State.objects` excludes triage; use `State.triage_objects` for intake triage.

## Model Catalog

| File | Model | Represents |
| --- | --- | --- |
| `analytic.py` | `AnalyticView` | Workspace analytic view with saved query. |
| `api.py` | `APIToken`, `APIActivityLog` | External API tokens and request logs. |
| `asset.py` | `FileAsset` | S3/MinIO-backed file metadata for avatars, covers, descriptions, attachments, pages, comments, drafts. |
| `cycle.py` | `Cycle`, `CycleIssue`, `CycleUserProperties` | Delivery windows, issue joins, per-user cycle preferences. |
| `deploy_board.py` | `DeployBoard` | Public board configuration. |
| `description.py` | `Description`, `DescriptionVersion` | Shared rich-text storage and versions. |
| `device.py` | `Device`, `DeviceSession` | Device/session metadata. |
| `draft.py` | `DraftIssue`, `DraftIssueAssignee`, `DraftIssueLabel`, `DraftIssueModule`, `DraftIssueCycle` | Draft work items and joins. |
| `estimate.py` | `Estimate`, `EstimatePoint` | Project estimate scale and values. |
| `exporter.py` | `ExporterHistory` | Export job/download history. |
| `favorite.py` | `UserFavorite` | User favorite for workspace/project entities. |
| `importer.py` | `Importer` | Project import metadata. |
| `intake.py` | `Intake`, `IntakeIssue` | Intake config and intake queue items. |
| `integration/base.py` | `Integration`, `WorkspaceIntegration` | Third-party integration definitions and installs. |
| `integration/github.py` | `GithubRepository`, `GithubRepositorySync`, `GithubIssueSync`, `GithubCommentSync` | GitHub integration mapping/sync. |
| `integration/slack.py` | `SlackProjectSync` | Slack sync configuration. |
| `issue.py` | `Issue` | Main work item. |
| `issue.py` | `IssueBlocker`, `IssueRelation`, `IssueMention`, `IssueAssignee`, `IssueLink`, `IssueAttachment`, `IssueActivity`, `IssueComment`, `IssueLabel`, `IssueSequence`, `IssueSubscriber`, `IssueReaction`, `CommentReaction`, `IssueVote`, `IssueVersion`, `IssueDescriptionVersion` | Issue relationships, activity, content, reactions, votes, and history. |
| `issue_type.py` | `IssueType`, `ProjectIssueType` | Workspace issue types and project enablement. |
| `label.py` | `Label` | Workspace/project labels. |
| `module.py` | `Module`, `ModuleMember`, `ModuleIssue`, `ModuleLink`, `ModuleUserProperties` | Feature areas, joins, links, preferences. |
| `notification.py` | `Notification`, `UserNotificationPreference`, `EmailNotificationLog` | Notifications and preferences/logs. |
| `page.py` | `Page`, `PageLog`, `PageLabel`, `ProjectPage`, `PageVersion` | Rich-text pages and versions. |
| `project.py` | `Project`, `ProjectMemberInvite`, `ProjectMember`, `ProjectIdentifier`, `ProjectDeployBoard`, `ProjectPublicMember`, `ProjectUserProperty` | Projects, memberships, identifiers, deprecated public board, preferences. |
| `recent_visit.py` | `UserRecentVisit` | Recently visited entities. |
| `session.py` | `Session`, `SessionStore` | Custom Django session model/store. |
| `social_connection.py` | `SocialLoginConnection` | OAuth/social login link. |
| `state.py` | `State` | Workflow states. |
| `sticky.py` | `Sticky` | Sticky notes. |
| `user.py` | `User`, `Profile`, `Account` | Auth users, profile data, OAuth account tokens. |
| `view.py` | `IssueView` | Saved issue views. |
| `webhook.py` | `Webhook`, `WebhookLog`, `ProjectWebhook` | Webhooks and delivery logs. |
| `workspace.py` | `Workspace`, `WorkspaceMember`, `WorkspaceMemberInvite`, `Team`, `WorkspaceTheme`, `WorkspaceUserProperties`, `WorkspaceUserLink`, `WorkspaceHomePreference`, `WorkspaceUserPreference` | Tenancy, membership, teams, preferences. |
| `license/models/instance.py` | `Instance`, `InstanceAdmin`, `InstanceConfiguration`, `ChangeLog` | Self-managed instance/admin/config/release metadata. |

## Non-Obvious Business Logic

- `Issue.issue_objects` excludes triage, archived, archived-project, and draft issues.
- Triage is a state group, not a separate queue table.
- `IssueRelationChoices` stores canonical relation types; helper functions map UI aliases.
- Assets are created before upload and marked `is_uploaded` later.
- `Workspace.delete()` appends deletion timestamp to the slug.
- `Project.save()` uppercases/trims `identifier` and copies workspace timezone on creation.
- `ProjectMember.save()` creates `ProjectUserProperty`.
- `IssueComment` stores rich content and links to `Description`.
