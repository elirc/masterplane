# Leverage Points

## Highest ROI

1. Stabilize issue query surfaces.
   - Add query-plan/performance tests for issue list/detail/relation.
   - Document supported `fields`, `expand`, grouping, and filters.

2. Harden auth/security defaults.
   - Replace live shared-secret header with HMAC/signed service auth.
   - Review DRF CSRF bypass against cookie/CORS deployment posture.
   - Hash API tokens if plaintext.
   - Expand webhook SSRF protection.

3. Add observability primitives.
   - Request IDs.
   - Queue depth/failed task metrics.
   - Health checks for DB/Redis/RabbitMQ/S3.
   - Slow-query visibility.

4. Test expensive invariants.
   - Issue sequence concurrency.
   - `completed_at` state transitions.
   - Relation direction mapping.
   - Asset upload lifecycle.
   - Cycle snapshots.

5. Reduce issue-store cognitive load.
   - Document store responsibilities.
   - Extract only repeated, bug-prone patterns.

## Worthwhile Refactors

- Split `apps/api/plane/app/views/issue/base.py` by responsibility after tests.
- Extract shared issue annotation builders if duplication causes bugs.
- Make relation mapping a fully tested helper boundary.
- Centralize `FileAsset` upload lifecycle rules.
- Replace route-string-dependent frontend logic where it has real risk.

## Leave Alone For Now

- Renaming backend `Issue` to `WorkItem`.
- Replacing MobX wholesale.
- Moving all model logic out of models.
- Adding a service layer everywhere.

## Highest-Risk Areas

- `Issue.save()` and `IssueCreateSerializer`.
- `BaseIssuesStore.issueUpdate()`.
- `allow_permission()`.
- Asset upload/mark-uploaded flow.
- Cycle transfer/snapshot analytics.
- Live `Database` extension.
- Session middleware and API auth base classes.

## Instrument First

Before touching high-risk paths, add request/query timing, Celery task duration/failure metrics, asset upload counters, live document save failure counters, and tests for current behavior.

Senior leverage here is not a rewrite. It is making existing boundaries sharper, observable, tested, and safer to change.
