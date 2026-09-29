# Gotchas And Tradeoffs

## Hard Areas

- Issue lists: `BaseIssuesStore` is large; screen-specific stores adapt it in project/cycle/module/view/profile/draft contexts.
- Backend issue views: `apps/api/plane/app/views/issue/base.py` combines dense query shaping, create/update, detail, meta, and expand behavior.
- Realtime editing: debugging spans cookies, Hocuspocus auth, Redis, document conversion, and backend persistence.

## Performance-Sensitive Areas

- Issue list/detail queries with annotations and expands.
- Relation lists in `IssueRelationViewSet.list()`.
- Cycle analytics aggregation.
- Project list/detail annotations in `apps/api/plane/api/views/project.py`.
- Frontend optimistic issue mutations.

## Caching Tradeoffs

Redis cache exists and `cache_response()` is used in instance/license views. Hot issue endpoints rely more on query shaping and frontend state than server response caching, which preserves freshness but exposes DB load directly.

## Convention Drift

- `Issue` vs work item naming.
- Decorator permissions vs class permissions.
- Legacy `IssueAttachment` vs newer `FileAsset` presigned uploads.
- React Router with Next import shims.
- TODOs around live HMAC, deprecated deploy boards, route-string coupling, temporary roles/types.

## Odd But Reasoned Decisions

- Float `sort_order` and big gaps reduce reorder writes.
- Advisory lock in `Issue.save()` protects sequence assignment.
- Cycle snapshots preserve analytics when issues move.
- Soft delete plus conditional uniqueness supports history and name reuse.

## Don't Copy Without Thinking

- Base dispatch returning `exc`.
- Route-path-dependent frontend logic.
- Deprecated deploy board model patterns.
- Direct API calls inside components when store/service paths exist.
