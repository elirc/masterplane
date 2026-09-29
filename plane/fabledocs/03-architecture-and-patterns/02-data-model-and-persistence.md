# Data Model and Persistence

## The base-model hierarchy

Almost every model inherits a stack of mixins (`apps/api/plane/db/mixins.py`):
- `TimeAuditModel` — `created_at`/`updated_at`.
- `UserAuditModel` — `created_by`/`updated_by` (SET_NULL on user delete).
- `SoftDeleteModel` — `deleted_at`, a `SoftDeletionManager` as `objects`, `all_objects` for everything.
- `AuditModel` combines all three (`mixins.py:85-89`).
- `ChangeTrackerMixin` — optional dirty-checking (`mixins.py:92-221`).

Then `BaseModel` (`db/models/base.py`) and `ProjectBaseModel`/`WorkspaceBaseModel` add the tenant FKs. So `Issue(ProjectBaseModel)` gets workspace, project, audit fields, and soft-delete for free.

**Invariant this establishes**: every row knows its tenant (workspace/project), who touched it, and whether it's soft-deleted — uniformly, across ~31 model modules.

## Key entities and relationships

```
Workspace 1──* WorkspaceMember *──1 User
Workspace 1──* Project 1──* ProjectMember
Project 1──* Issue
  Issue *──* Label       (through IssueLabel)
  Issue *──* User        (through IssueAssignee)   assignees
  Issue *──1 State       (workflow status, grouped by StateGroup)
  Issue *──1 EstimatePoint
  Issue 1──* IssueActivity  (audit/history)
  Issue *──* Cycle       (through CycleIssue)       sprint membership
  Issue *──* Module      (through ModuleIssue)      deliverable membership
  Issue 1──* IssueRelation (blocks / duplicates / relates_to …)
  Issue 1──* IssueLink / FileAsset / IssueReaction / IssueSubscriber
  Issue 1──1 IssueSequence  (the human PROJ-123 number mirror)
```

## Invariants worth knowing

1. **Per-project sequence** (`issue.py:206-236`): assigned under a Postgres transaction-scoped advisory lock so concurrent creates don't collide. Mirrored into `IssueSequence`. This is *the* persistence-invariant interview story.
2. **Float sort_order with gaps** (`issue.py:157, 228-232`): `Max(sort_order)+10000` on insert; drag-reorder inserts a fractional value between neighbors without renumbering. Eventually precision runs out (a known limitation of float-ranking) and needs rebalancing.
3. **Soft-delete + partial uniqueness**: `IssueRelation` has both `unique_together = [issue, related_issue, deleted_at]` and a `UniqueConstraint` conditioned on `deleted_at IS NULL` (`issue.py:298-306`). Without the partial constraint, you couldn't recreate a relation you'd soft-deleted.
4. **Manager-enforced visibility**: `Issue.issue_objects` excludes triage/archived/drafts (`issue.py:93-102`); `Issue.objects` doesn't. Choosing the wrong manager silently changes results.
5. **State-driven `completed_at`**: setting a state in the "completed" group stamps `completed_at`; leaving it clears it (`issue.py:199-202`).

## Transaction boundaries

Explicit `transaction.atomic()` appears where multi-step consistency matters — the sequence assignment block wraps the save + IssueSequence create (`issue.py:207-236`). Most single-row writes rely on Django's autocommit. The advisory lock is *inside* the atomic block so it holds for the transaction's duration and releases on commit/rollback.

**Consistency expectation**: within the atomic block, sequence assignment is serialized per project. Across the async boundary (activity/webhook tasks fired after commit), consistency is *eventual* — the issue exists before its activity record does.

## How to safely change the schema

1. **Add, don't rename** when possible — a rename breaks the frontend's hand-maintained `@plane/types` contract with no compile error (see `02-stack-and-language-mastery/03`).
2. **Backfill in a data migration**, separate from the schema migration, so a failed backfill doesn't block the DDL.
3. **Nullable-then-populate-then-constrain** for new required columns, to avoid locking a large table on default backfill.
4. **Respect soft-delete in constraints** — any new unique constraint needs a `deleted_at IS NULL` condition or you can't recreate deleted rows.
5. **Index new filter columns** — e.g. anything a guest/permission query filters on (see the `created_by` guest filter, `views/issue/base.py:309`).
6. **Test with `--nomigrations` awareness** — the test suite runs `--nomigrations` (`pytest.ini`), so migration-specific behavior needs its own test path.

## Drill

The `sort_order` float scheme eventually exhausts precision after many reorders between the same two items. Design a rebalancing strategy: when do you trigger it, how do you avoid a global renumber, and how do you keep it consistent under concurrent reorders? Compare to an integer `LexoRank`-style scheme. (This is a real Linear/Jira interview question.)

Self-grade: Basic — reads the schema. Solid — explains soft-delete + partial uniqueness. Strong — reasons about sequence contention, float-rank exhaustion, and a safe migration plan.
