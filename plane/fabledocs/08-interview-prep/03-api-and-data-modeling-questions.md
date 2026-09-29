# API and Data Modeling Questions

Thirteen cards on REST/RPC design, validation, pagination, auth, schema, migrations, transactions, and caching — anchored to Plane's API and schema.

---

## Q1: Design a per-tenant sequential ID (PROJ-123) safely under concurrency.
Round: API/data. Anchor: `apps/api/plane/db/models/issue.py:206-236`.
Junior: "auto-increment." Mid: a global auto-increment isn't per-project or gapless-per-tenant; Plane takes a Postgres **transaction-scoped advisory lock** on the project id, reads `Max(sequence)+1`, saves, mirrors to `IssueSequence`. Senior: alternatives are a per-project sequence table or `unique_together`+retry; the advisory lock scopes contention to one project and auto-releases on commit. Failure mode: removing the lock reopens a read-then-insert race; the lock serializes creates per project (a bulk-import bottleneck).
Follow-ups: what if you shard by project; hi-lo allocation. Drill: compare all three designs' failure modes.

## Q2: How do you return a list with per-row counts without N+1?
Round: API/data. Anchor: `views/issue/base.py:215-251`.
Junior: "loop and count." Mid: correlated-subquery annotations compute counts in one query (`Subquery(...).annotate(count=Count())`). Senior: many subqueries widen the query; `prefetch_related`+Python count is an alternative for small sets; choose by measuring at scale. Failure mode: missing index → seq scans; `distinct()` interactions.
Follow-ups: annotation vs prefetch. Drill: rewrite one count both ways, reason about 10k rows.

## Q3: Design pagination for a groupable, filterable issue list.
Round: API/data. Anchor: `views/issue/base.py:312-391` (Grouped/SubGrouped/Offset paginators).
Junior: "limit/offset." Mid: offset pagination is simple but drifts on inserts and is slow at high offsets; Plane has custom grouped paginators that also return per-group counts using a separate unannotated queryset (`base.py:275`). Senior: cursor pagination is better for stable, deep lists; grouping complicates cursors. Failure mode: group==sub_group is explicitly rejected (`base.py:314-320`).
Follow-ups: cursor vs offset; total-count cost. Drill: why keep a separate `filtered_issue_queryset` for counts?

## Q4: Where does validation belong — client, serializer, or DB?
Round: API/data. Anchor: `serializers/issue.py:123-141`.
Junior: "validate on the client." Mid: all three, layered — client for UX, serializer for the real gate (date order, HTML sanitize), DB constraints as the last line. The client type is not runtime enforcement. Senior: sanitize server-side (XSS boundary); DB constraints catch what the app misses (unique, check). Failure mode: trusting the client's `Partial<TIssue>`.
Follow-ups: defense in depth. Drill: name a check that must be at the DB even if the serializer has it.

## Q5: How do you implement soft delete without breaking uniqueness?
Round: API/data. Anchor: `db/mixins.py:48-82`, `db/models/issue.py:298-306`.
Junior: "add a deleted flag." Mid: a `deleted_at` column + a manager that filters it; but a plain unique constraint then blocks recreating a "deleted" row. Plane uses a **partial unique constraint** conditioned on `deleted_at IS NULL` (`IssueRelation`). Senior: default manager hides deleted (`objects`), `all_objects` sees them; cascading delete is async (`soft_delete_related_objects.delay`). Failure mode: reports using `objects` silently exclude deleted data; GDPR needs true hard delete.
Follow-ups: partial indexes. Drill: why both `unique_together` and the conditional `UniqueConstraint`?

## Q6: How would you version an API?
Round: API/data. Anchor: `apps/api/plane/urls.py:17-22` (`api/` app, `api/v1/` external).
Junior: "put v1 in the URL." Mid: Plane separates the internal app API (`api/`, versioned by convention, coupled to its own frontend) from the external `api/v1/` (a stable public contract, API-key auth, documented via drf-spectacular). Senior: the split lets the frontend evolve fast while the external contract stays stable; breaking the external API needs a v2. Failure mode: treating the internal API as public.
Follow-ups: URL vs header versioning; deprecation. Drill: which mount can you change freely and which can't?

## Q7: Explain transactions and where they're used here.
Round: API/data. Anchor: `db/models/issue.py:207-236`.
Junior: "all or nothing." Mid: `transaction.atomic()` wraps the sequence assignment + IssueSequence create so a failure rolls both back; the advisory lock inside holds for the transaction. Senior: most single-row writes rely on autocommit; the explicit transaction is where multi-step consistency matters. Failure mode: a crash mid-block rolls back cleanly, but effects enqueued after commit are eventual.
Follow-ups: isolation levels; select_for_update vs advisory lock. Drill: what's inconsistent if the IssueSequence create weren't in the atomic block?

## Q8: Design authorization for a multi-tenant API.
Round: API/data. Anchor: `permissions/base.py:19-88`, `views/issue/base.py:485-490`.
Junior: "check the role." Mid: two things — authentication (session cookie), authorization (per-method role decorator querying membership), plus tenant-scoped lookups so ids can't cross tenants (IDOR defense). Senior: note the workspace-admin fallback and creator override as privilege paths; row-level authz (guest sees own) must apply to every derived queryset. Failure mode: a bare `pk` lookup leaks across tenants.
Follow-ups: RBAC vs ABAC; where authz lives. Drill: audit an endpoint for tenant scoping.

## Q9: How would you cache the issue list, and what breaks?
Round: API/data. Anchor: Redis/Valkey infra; no explicit list cache found.
Junior: "cache the response." Mid: caching a filtered/grouped/paginated list is hard — the cache key must include all params, and any issue write invalidates many keys. Senior: cache expensive *sub-results* (group counts) with targeted invalidation, or use short TTLs; the guest row-filter means the cache key must include the user's role/identity or you leak. Failure mode: a shared cache key serving guests and members leaks data.
Follow-ups: cache invalidation strategies. Drill: what must be in the cache key given the guest filter?

## Q10: How do you evolve the schema safely on a large table?
Round: API/data. Anchor: `03-architecture-and-patterns/02`.
Junior: "add the column." Mid: nullable → backfill (separate data migration) → constrain; add indexes concurrently; never NOT NULL+default in one step on a big table (lock). Senior: respect soft-delete in new constraints; update `@plane/types` + a contract test in lockstep (no compile link). Failure mode: a serializer field rename ships with no TS error.
Follow-ups: online migrations; zero-downtime. Drill: sequence a required-field addition.

## Q11: Design reliable webhook delivery.
Round: API/data/system. Anchor: `bgtasks/webhook_task.py:255-374`.
Junior: "POST on the event." Mid: async task with retries + backoff + jitter, HMAC signing, SSRF validation, timeout, circuit-break on repeated failure (all present). Senior: add an outbox (survive broker outage), a DLQ, and replay protection (timestamp in signature) — the gaps. Failure mode: broker down at enqueue loses the event.
Follow-ups: at-least-once vs exactly-once. Drill: name three ways this could still lose/duplicate.

## Q12: REST vs RPC vs GraphQL for this app?
Round: API/data. Anchor: `?fields=`/`?expand=` sparse fieldsets (`views/base.py:138-146`).
Junior: "REST is standard." Mid: Plane is REST with sparse fieldsets to control payload — a lightweight alternative to GraphQL's field selection without its complexity. Senior: GraphQL would help the deeply nested issue detail (relations, reactions, links) but adds caching/complexity cost; the `-detail/` endpoint switch (`issue.service.ts:47-49`) is a pragmatic REST compromise. Failure mode: over/under-fetching without fieldsets.
Follow-ups: when GraphQL earns its cost. Drill: what does `?expand=issue_relation` change server-side?

## Q13: How do you model many-to-many with metadata (issue↔cycle)?
Round: API/data. Anchor: `CycleIssue`, `ModuleIssue` through models; `db/models/issue.py:148-156`.
Junior: "a join table." Mid: an explicit through model (`CycleIssue`) when the relationship carries data or needs soft-delete/audit; Django's `ManyToManyField(through=...)`. Senior: the through model lets you soft-delete a membership and query it (the cycle_id subquery filters `deleted_at__isnull=True`, `base.py:113-115`). Failure mode: a plain M2M can't carry per-link metadata or soft-delete.
Follow-ups: implicit vs explicit through. Drill: why is `CycleIssue` a model, not a bare M2M?

---

Highest-signal: Q1, Q2, Q5, Q8, Q11. These map directly to the flows in `01-codebase-cartography/05-key-flows.md` — trace the anchor before you rehearse.
