# Performance Thinking

The rule above all: **measure first.** A guess about the hotspot is usually wrong. Plane gives you a built-in probe — the DEBUG dispatch prints `METHOD - /path of Queries: N` (`apps/api/plane/app/views/base.py:115-118`), so query count is one log line away.

## Performance domains in this repo

| Domain | Where it lives | How to find problems |
| --- | --- | --- |
| Render | React lists (kanban/spreadsheet/gantt) | React devtools profiler; look for large lists re-rendering wholesale |
| Network | axios services, payload size | devtools Network; `?fields=`/`?expand=` to trim payloads |
| Server | DRF views, querysets | the DEBUG query-count print; Django debug toolbar |
| DB | Postgres queries, indexes | `EXPLAIN ANALYZE`; slow-query log |
| Bundle | Vite build | build stats; check for whole-lib imports |
| Memory | live server (in-mem docs) | Node heap profiling; watch per-doc size |
| Cache | Redis/Valkey | hit/miss ratios |

## Likely hotspots (with anchors)

1. **The issue list query** (`views/issue/base.py:253-391`). It layers two filter systems, many correlated-subquery annotations (`215-251`), grouping, and `distinct()`. Each subquery is a per-row correlated query the planner must handle. Probe: the query count for a grouped, expanded list. Mitigation: ensure indexes back the subquery joins; drop annotations when `fields`/`expand` don't need them (the code already conditionally annotates at `104-108`).

2. **The post-create re-query** (`views/issue/base.py:421-460`). After saving, the view re-queries with full annotations to build the response. That's a second heavy query on the write path. Mitigation: return the serializer's own representation where possible.

3. **Per-request permission queries** (`permissions/base.py`). Every request runs 1-2 `.exists()` membership queries; a `creator=True` decorator adds another. At high RPS this is real DB load. Mitigation: cache membership/role in the session or a short-TTL Redis key.

4. **N+1 risks in serializers with `expand`** (`webhook_task.py:87-91` uses explicit `Prefetch` to avoid it; other expand paths should too). Probe: query count with `?expand=assignees,labels`.

5. **Large collaborative docs** (`live/src/extensions/database.ts`). Converting a big Yjs doc to HTML/JSON is CPU on the single-threaded loop; a 413 triggers force-close (`120-133`). Mitigation: size limits (already present) and offloading conversion.

6. **Bundle size** (web). Standardizing on `lodash-es` named imports (`store/issue/root.store.ts:7`) keeps tree-shaking working; a stray whole-lib import regresses it.

## How to find each class of problem

- **N+1**: turn on the query-count print; if count scales with row count, you have one. Fix with `select_related`/`prefetch_related`/annotations.
- **Serial async**: read for `await` on independent calls in sequence (frontend stores); replace with `Promise.all`.
- **Expensive renders**: React profiler; look for a parent re-rendering all children on one item's change (memoization/keys).
- **Oversized bundles**: build stats; grep for `import _ from "lodash"` (CJS whole-lib) or large default imports.
- **Missing indexes**: `EXPLAIN` a slow query; a `Seq Scan` on a filtered column is the tell (e.g. a guest `created_by` filter without an index — Ticket 8).
- **Unbounded queries**: any endpoint returning a full table without pagination; the issue list is paginated, but audit new ones.

## The "measure first" discipline, concretely

Before optimizing the issue list: (1) reproduce with a realistic project size, (2) read the DEBUG query count, (3) `EXPLAIN ANALYZE` the actual SQL (Django debug toolbar shows it), (4) find the dominant cost (a subquery? a missing index? the re-query?), (5) change *one* thing, (6) re-measure. Optimizing without step 1-4 is how you speed up the 2% that doesn't matter.

## Interview angle

- "How do you find an N+1?" → query-count instrumentation; count scales with rows.
- "You're told the API is slow. First three steps?" → reproduce, measure (query count + EXPLAIN), find the dominant cost — don't guess.
- "How do you keep a bundle small in a monorepo?" → ESM + tree-shaking, named imports, catalog-pinned deps.

## Drill

Take the issue `list` endpoint. Without running it, count the *number of SQL queries* a grouped+expanded request issues (annotations, group values, pagination totals, the recent-visit write). Then predict which one `EXPLAIN` would flag first and why. Compare with a colleague or the code.
