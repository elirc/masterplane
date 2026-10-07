# Language and Runtime Model

## JavaScript: the event loop from first principles

One thread runs your JS. It maintains a **call stack**, a **macrotask queue** (timers, I/O callbacks, WebSocket frames), and a **microtask queue** (promise continuations, `queueMicrotask`). The loop: run the current task to completion, drain *all* microtasks, render if needed, then take the next macrotask. Two rules matter:

1. Microtasks run before the next macrotask — a resolved-promise chain runs before a `setTimeout(…,0)`.
2. Nothing preempts a running task — a synchronous 500ms loop freezes everything, including other users' WebSocket handlers.

Where this bites in Plane: the live server (`apps/live`) is single-threaded Node. A CPU-heavy operation like the HTML↔binary conversion in `apps/live/src/extensions/database.ts:43-58, 83-93` runs *on the event loop*. If a conversion blocked for 500ms, every connected editor's frames would stall until it finished. That's why heavy work should be small, batched (the 10s debounce, `apps/live/src/hocuspocus.ts:50`), or offloaded to worker threads.

`await` desugars to "register a continuation as a microtask." In `apps/web/core/store/issue/helpers/base-issues.store.ts:534`, `const response = await this.issueService.createIssue(...)` suspends the function; the network completion (a macrotask) schedules the continuation (a microtask) that runs `addIssue`.

Pitfall checklist:
- Serial awaits on independent work = wasted latency. Use `Promise.all` (see `08-interview-prep/01`, Q8).
- `Promise.all` rejects fast and doesn't cancel siblings; JS promises aren't cancelable (need `AbortController` on the underlying request).
- A synchronous CPU spike blocks *all* connections in a Node service.
- Unhandled promise rejections crash Node (by default in modern versions) — always attach a `.catch` or `try/catch` around awaits with side effects.

Drill: in `base-issues.store.ts`, `createIssue` (526-543) has no try/catch but `issueUpdate` (554-588) does. What happens to the caller if `fetchParentStats` throws in each?

## Node vs browser constraints

| Concern | Browser (web SPA) | Node (live/api-adjacent) |
| --- | --- | --- |
| APIs | DOM, `window`, `fetch`, IndexedDB | `fs`, `http`, `crypto`, `worker_threads` |
| Auth state | cookies (`withCredentials`) | reads cookie, delegates to Django (`live/src/lib/auth.ts`) |
| Blocking | jank one tab | stalls all connections |
| Module system | ESM bundled by Vite | ESM (`"type": "module"` in `apps/live/package.json`) |

The web app is **client-only** — no SSR data fetching. React Router 7 is used for routing + build, but data comes from axios services after mount (`apps/web/core/services`), not from route loaders. That's a deliberate simplification: no server render means no hydration mismatch class of bugs, at the cost of slower first meaningful paint and no SEO. The `space` app handles public content differently: it builds with `ssr: true` (`apps/space/react-router.config.ts`) and uses a server `loader` + `meta` to fetch published-issue metadata (`apps/space/app/issues/[anchor]/layout.tsx:32`).

## Module systems and the monorepo

Packages export via `workspace:*` deps (`apps/web/package.json`). `@plane/types`, `@plane/services`, etc. resolve to sibling packages. Path aliases (`@/*`, `plane-web`) in tsconfig/vite config resolve CE vs EE implementations — this is how one import site picks up different code per edition (`apps/web/core/store/issue/root.store.ts:12-26`).

## Python/Django runtime (the API side)

Django is synchronous request/response by default: a WSGI/ASGI worker handles one request at a time (concurrency comes from multiple workers/processes, not threads-per-request). Key runtime facts for this repo:
- The ORM is lazy — a queryset isn't executed until iterated/sliced. The issue list builds a queryset through many `.annotate()`/`.filter()` calls (`apps/api/plane/app/views/issue/base.py:266-290`) and only hits the DB at pagination.
- `transaction.atomic()` (`db/models/issue.py:207`) opens a DB transaction; the advisory lock inside is released at transaction end.
- Celery workers run in *separate processes* with no request/user context — that's why tasks receive `actor_id`, `origin`, etc. as explicit args (`bgtasks/issue_activities_task.py:1509-1521`), not from a request.

Pitfall checklist (Python):
- Lazy querysets mean a queryset passed around can be re-executed multiple times — `copy.deepcopy` is used deliberately at `issue/base.py:275` to snapshot one.
- `.exists()` per permission check (`permissions/base.py`) is a real query — N permission checks = N queries.
- Signals/save-overrides hide side effects; `Issue.save()` does non-obvious work.

## Interview angle

- "Explain the event loop and where a Node service can stall." → cite the live server's single-threaded conversion risk. (`08-interview-prep/01` Q1, Q12)
- "Serial vs parallel async — show me a real example." → the fan-out enqueues vs a hypothetical parallel fetch. (Q8)
- "How is Django's concurrency model different from Node's?" → process-per-request vs event loop; workers have no request context.
- "Why is the web app client-only and what does that cost?" → simpler (no hydration bugs), slower first paint, SEO handled by the separate space app.
