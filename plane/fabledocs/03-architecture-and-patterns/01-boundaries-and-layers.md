# Boundaries and Layers

A **boundary** is a line across which a contract is enforced; a **layer** is a horizontal slice with a single responsibility. Good boundaries let you change one side without breaking the other. This page maps Plane's layers, shows where they hold, and — more usefully — where they leak.

## The layers (request path)

```
Component (render, local UX)
  → MobX store (client state, optimistic writes)
    → Service (HTTP, URL, error unwrap)
      ═══ network boundary ═══
      → DRF view (auth, permission, orchestration)
        → Serializer (validation, sanitization, representation)
        → Queryset/Model (persistence, invariants)
          → Postgres
      → Celery enqueue (async side effects)
```

Each layer *should* own one thing and delegate the rest. What each owns and must not own is tabulated in `01-codebase-cartography/01-system-map.md`.

## Where the boundaries hold well

- **Service layer as the only HTTP site**: components and stores never touch axios; all HTTP lives in `apps/web/core/services`. Change the base URL or add an interceptor in one place (`api.service.ts:25-35`) and every call inherits it. Clean boundary.
- **Serializer owns validation**: date and HTML validation live in the serializer (`serializers/issue.py:123-141`), not the view. The view trusts validated `attrs`.
- **Model owns the sequence invariant**: sequence/sort assignment is in `Issue.save()` (`db/models/issue.py:206-236`), so *any* code path that creates an issue gets it — a boundary that can't be bypassed by a new caller.
- **Live server delegates auth**: it has no session store; it re-checks against the API (`apps/live/src/lib/auth.ts:77-99`). The auth boundary stays in one system.

## Where the boundaries leak (study these)

1. **Authorization inside the queryset.** The permission decorator says GUEST may list issues (`views/issue/base.py:254`), but a *second* authorization rule — guests see only their own issues — lives in the query (`base.py:299-310`). Authz is split across two layers. Blast radius: a new list-like endpoint that copies the decorator but forgets the query filter leaks data. **Senior noticing**: authorization that lives partly in the query must be applied to every derived queryset (list, totals, group counts).

2. **Business logic in `save()`.** `Issue.save()` assigns sequence numbers, strips HTML, and sets `completed_at` based on state group (`issue.py:180-244`). This is convenient (unbypassable) but couples persistence to business rules — testing sequence logic requires a DB, and a bulk-import path must replicate or bypass it. Tradeoff, not a bug.

3. **The view builds the response from a second query.** `create` validates+saves via the serializer, then *re-queries* with annotations to build the response (`base.py:421-460`). The write path and read path use different serializations — a field added to one can be forgotten in the other.

4. **Two filter systems.** `list` applies both a rich `ComplexFilterBackend`/`IssueFilterSet` and a legacy `issue_filters` dict (`base.py:263-272`). Two ways to express the same intent is a maintenance boundary smell.

5. **The root store imports EE code.** `apps/web/core/store/issue/root.store.ts:12-26` imports `@/plane-web/*` stores directly, so the CE/EE seam runs through the core root store rather than being cleanly injected.

## The strongest boundary: the live server as a separate service

Real-time editing is carved off into its own runtime (`apps/live`) precisely because its needs (stateful CRDT, WebSockets, in-memory docs) violate the API's request/response model. This is a textbook example of *splitting on a boundary of differing constraints* — the single best "why microservice" story in the repo (see `08-interview-prep/04` Step 4).

## Drill

Pick the guest list-filter leak (#1). Design a change that moves *all* guest authorization into one place so a new endpoint can't forget it. What's the tradeoff of your approach (e.g. a shared queryset helper vs a permission-aware manager)? Write it up as if proposing to a maintainer.

Self-grade: Basic — you can name the layers. Solid — you can point at one real boundary leak and explain the risk. Strong — you can propose a fix for a leak *and* name what your fix costs.
