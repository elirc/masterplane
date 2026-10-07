# Framework Mental Models

Each framework in Plane, first-principles, with the repo's usage and sharp edges.

## React: render vs commit

React runs in two phases. **Render** = call your components to compute the next element tree (must be pure, no side effects). **Commit** = apply the diff to the DOM and run effects. Consequences:
- A component can render multiple times before a commit; never rely on render-time side effects.
- `useEffect` runs after commit; `useLayoutEffect` runs before paint (use sparingly).
- **Stale closures**: an effect/callback captures the variables from the render it was created in. If deps are wrong, it sees old values.
- **Keys**: identity for list reconciliation — wrong keys cause state to attach to the wrong row (a real bug source in issue lists/kanban boards).

Plane's UI is heavily list-driven (list, kanban, spreadsheet, calendar, gantt layouts; the per-layout view stores are `apps/web/core/store/issue/issue_{kanban,calendar,gantt}_view.store.ts`). The interview-relevant risks are memoization of large lists and correct keys on draggable items.

Pitfall checklist: missing effect deps (stale closures), unstable callback identities forcing child re-renders, deriving state that should be computed, `key={index}` on reorderable lists.

## MobX: observable state + reactions

MobX makes state observable; components wrapped in `observer` (mobx-react) re-render when the observables they *read* change. Mental model: you mutate plain-ish objects, MobX tracks reads/writes, and only the components that read a changed value update. This is why Plane can hold a huge normalized issue map and update one row cheaply.

- Stores declare observables/actions via `makeObservable` (`apps/web/core/store/issue/helpers/base-issues.store.ts:207-251`).
- `runInAction` batches mutations (`base-issues.store.ts:605`) so observers see one consistent update.
- `action.bound` methods are the write API; reads outside actions are fine but writes should be in actions (strict mode).

Sharp edges: reading an observable outside an `observer` component won't subscribe; mutating outside an action triggers warnings; the deep store graph (root store composing ~15 sub-stores, `issue/root.store.ts:55-85`) makes "who updates when" non-obvious.

Interview contrast: MobX (mutable, fine-grained, implicit subscriptions) vs Redux (immutable, explicit actions/reducers, selectors) vs React Query (server-state cache, not client state). Plane uses MobX for client/UI state and a services layer for server state — no React Query.

## React Router 7 (framework mode, client-only here)

Used for routing and the build pipeline (`react-router build`, typegen). Routes are config-driven (`apps/web/app/routes.ts`) merging core + extended entries and appending a catch-all 404. Because Plane doesn't use route loaders for data, RR7 here is mostly: URL → component tree + code splitting. The `plane-web` extended routes are the EE injection point.

## Django REST Framework

The API layer. Mental model: a request flows through authentication → permission → view method → serializer → queryset → renderer. Plane customizes:
- Base classes (`apps/api/plane/app/views/base.py`) set defaults and centralize exception→HTTP mapping.
- Authorization is a **decorator**, not a permission class per view (`permissions/base.py`).
- Serializers validate and sanitize (`serializers/issue.py:123-141`).
- The `fields`/`expand` query params implement sparse fieldsets (`base.py:138-146`).

Sharp edges: two filter systems layered (rich filterset + legacy `issue_filters`), heavy annotation querysets, and business logic in `save()` rather than services.

## Celery + RabbitMQ

Distributed task queue. Producer (`task.delay(...)`) serializes args and pushes to RabbitMQ; a worker process deserializes and runs. Mental model: tasks are *fire-and-forget from the request's view*, run later, in another process, possibly retried. Plane uses `@shared_task` (`bgtasks/*`), with `autoretry_for`/`retry_backoff` on the webhook sender (`webhook_task.py:255-260`) and a beat scheduler for periodic tasks.

Sharp edges: no request context in tasks (pass everything explicitly), at-least-once delivery (design for idempotency), swallowed exceptions hide failures (`issue_activities_task.py:1612-1614`).

## Hocuspocus + Yjs (the live server)

Yjs is a CRDT — a data structure where concurrent edits merge deterministically without a central lock. Hocuspocus is a server framework around it: it manages document lifecycle, connections, and extensions (auth, persistence, redis). Mental model: the *document* is the shared state; clients send updates, the server merges and rebroadcasts, and an extension persists on a debounce. Plane's extensions (`apps/live/src/extensions/index.ts`) layer Logger → Database → Redis → TitleSync → ForceCloseHandler, and order matters (ForceCloseHandler must follow Redis to receive broadcasts).

Sharp edges: stateful server (in-memory docs), durability window (debounce), multi-instance coordination (Redis), and force-close semantics on oversized docs.

## Interview angle

- "React render vs commit — why can't you do side effects in render?" (purity, multiple renders per commit)
- "MobX vs Redux vs React Query — when each?" → Plane: MobX for client state, services for server state, no React Query. (`08-interview-prep/02`)
- "How does DRF process a request?" → auth→permission→view→serializer→queryset; note Plane's decorator authz deviation.
- "Explain a CRDT to a junior." → deterministic merge, no lock; that's why editing is a separate stateful service. (`08-interview-prep/04` Step 4)
- "At-least-once task delivery — how do you stay correct?" → idempotency keys, dedupe.
