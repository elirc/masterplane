# JS / TS / Node Deep Dive — Interview Question Cards

Fifteen cards on the language and runtime, ≥60% anchored to real Plane code. Practice answering aloud: a definition scores nothing; a **concrete example + tradeoff + failure mode** is the mid/senior signal. Use the anchors as the "concrete example" you cite.

Format per card: what it's really testing → repo anchor → junior/mid/senior answer → follow-ups → drill.

---

## Q1: Walk me through what happens after `await this.issueService.createIssue(...)` resolves.

Round: JS/TS deep-dive. Testing: event loop, microtask queue, promise resolution.

Repo anchor: `apps/web/core/store/issue/helpers/base-issues.store.ts:526-543`.

Junior answer: "the code after `await` runs once the promise resolves."

Mid adds: `await` yields to the event loop; the continuation is scheduled as a **microtask**, so it runs after the current call stack unwinds but before the next macrotask (timers, I/O). The axios promise resolves off a network callback (a macrotask), which then queues the `.then`/continuation microtask.

Senior includes: the ordering **invariant** — microtasks drain completely before the next macrotask, so a flood of resolved promises can starve rendering/timers. In this store, `addIssue` and `fetchParentStats` run in continuation order; if `fetchParentStats` throws, it rejects the `createIssue` promise (no try/catch here, unlike `issueUpdate` at `554-588`).

Follow-ups: microtask vs macrotask ordering; what `Promise.resolve().then()` vs `setTimeout(…,0)` prints first.

Drill: predict the console order of a `setTimeout`, a resolved `Promise.then`, and a synchronous log. Then explain why.

---

## Q2: `issueUpdate` catches an error and restores a snapshot. Why is that correct, and when isn't it?

Round: JS/TS deep-dive. Testing: async error handling, closures, references.

Repo anchor: `apps/web/core/store/issue/helpers/base-issues.store.ts:554-588`.

Junior: "it reverts on failure."

Mid adds: `issueBeforeUpdate = clone(...)` captures a *deep copy* before mutation, so the `catch` restores a true prior state, not a live reference that already changed. The `await patchIssue` is in `try`; the `catch` re-writes both the issue and the list.

Senior includes: the failure mode — overlapping updates. If update B's snapshot is taken *after* update A's optimistic mutation, B's rollback restores A's un-confirmed state. Correct optimistic UI needs either serialization per entity or version reconciliation. Also: `clone` (lodash) deep-copies, which is O(size) — fine for one issue, costly for large objects.

Follow-ups: why deep clone not shallow; how to serialize concurrent updates.

Drill: write the interleaving of two `issueUpdate` calls where the rollback corrupts state.

---

## Q3: Explain `withCredentials: true` and the 401 interceptor. What are the security implications?

Round: JS/TS + security. Testing: cookies, CORS, XHR.

Repo anchor: `apps/web/core/services/api.service.ts:17-35`.

Junior: "it sends cookies with requests."

Mid adds: `withCredentials` makes axios include cookies on cross-origin requests, required because Plane authenticates with a session cookie. The response interceptor catches 401 and redirects to login with a `next_path`.

Senior includes: credentialed requests force the server's CORS to specify exact origins (`Access-Control-Allow-Origin` can't be `*` with credentials) — see `CORS_ALLOW_CREDENTIALS=True` and the allowlist (`apps/api/plane/settings/common.py:136-148`). This is *why* Plane can disable CSRF middleware on the API (`authentication/session.py`): the cookie is `SameSite`-scoped and only credentialed origins on the allowlist can send it. Break the allowlist (or set `SameSite=None` carelessly) and you reopen CSRF. Senior catch: with no `CORS_ALLOWED_ORIGINS` configured, `common.py:145` falls back to `CORS_ALLOW_ALL_ORIGINS=True` while credentials stay on. That fallback is a config default, so the "explicit allowlist" safety argument only holds if deployment actually sets the env var (see `09-reference/risk-register.md` #14).

Follow-ups: why can't you use `*` origin with credentials; what `SameSite=Lax` vs `Strict` vs `None` change.

Drill: trace what an attacker's page can and can't do against this API given the cookie flags.

---

## Q4: The `APIService` is `abstract` and subclasses set the type. Explain TS abstract classes vs interfaces here.

Round: TS types. Testing: class modeling, structural typing.

Repo anchor: `apps/web/core/services/api.service.ts:11` (`abstract class`) and `apps/web/core/services/issue/issue.service.ts:24` (`extends APIService`).

Junior: "abstract classes can't be instantiated."

Mid adds: `APIService` provides *implementation* (the axios instance, verb methods, interceptor) that subclasses inherit — an interface can't carry implementation. Subclasses like `IssueService` add typed domain methods and reuse `this.get/post`.

Senior includes: the tradeoff — inheritance couples every service to the base's axios choice and its untyped error rethrow (`error.response.data` is `any`). An alternative is composition (inject an http client), which is more testable (swap the client) but more verbose. Interfaces would be right if you only needed the *shape*; here you want shared behavior, so abstract class fits.

Follow-ups: when interface vs abstract class; how you'd mock the http layer in tests.

Drill: refactor `IssueService` to take an injected client instead of extending. What do tests gain?

---

## Q5: `EIssueServiceType` and `TIssueServiceType` — enum vs type alias. Why both?

Round: TS types. Testing: enums, union types, `const`.

Repo anchor: `apps/web/core/services/issue/issue.service.ts:9, 25-29`.

Junior: "enums are named constants."

Mid adds: `EIssueServiceType` is a runtime enum (values exist at runtime, usable as defaults like `= EIssueServiceType.ISSUES`); `TIssueServiceType` is a compile-time type (the union of allowed string literals) used to constrain the parameter. The enum gives you a value; the type gives you a constraint.

Senior includes: TS enums have gotchas — numeric enums are bidirectional-mapped and bloat output; `const enum` inlines but breaks under isolated modules/bundlers. Many teams prefer `as const` object + `typeof`-derived union to avoid enum footguns. Plane uses a runtime enum where it needs a default value and the literal-union type where it only needs the constraint.

Follow-ups: `const enum` pitfalls; `as const` alternative.

Drill: rewrite the enum as an `as const` object + derived union. What changes at the call site?

---

## Q6: In the live server, `onAuthenticate` parses a token then falls back to headers. Walk the control flow and its failure modes.

Round: Node + async. Testing: try/catch/finally, error propagation.

Repo anchor: `apps/live/src/lib/auth.ts:25-99`.

Junior: "it authenticates the websocket."

Mid adds: it `JSON.parse`s the token in `try`; on parse failure it logs and, in `finally`, falls back to the header cookie. Then it re-fetches the current user from Django (`currentUser(cookie)`) and rejects on user-id mismatch — the live server has no session store, so it delegates trust to the API.

Senior includes: the `finally` runs regardless of the `try` outcome, which is why the fallback is placed there — even a thrown parse still gets a chance to recover the cookie. Failure mode: if Django `/users/me` is slow or down, every WS connect stalls/fails — the live server's availability is coupled to the API's. And the mismatch check (`user.id !== userId`) is the only thing binding the claimed id to the session.

Follow-ups: why `finally` not `catch`; what happens under API latency.

Drill: what error does a client see if the token is valid JSON but the cookie is expired?

---

## Q7: Explain the singleton in `HocusPocusServerManager` and why it exposes `resetInstance`.

Round: Node/JS + testing. Testing: module state, singletons, testability.

Repo anchor: `apps/live/src/hocuspocus.ts:17-68`.

Junior: "it makes sure there's one server."

Mid adds: private constructor + static `getInstance` guarantees a single instance per process; `initialize` is idempotent (returns the existing server if present). `resetInstance` exists so tests can get a fresh instance between cases.

Senior includes: singletons are global mutable state — the reset seam is the tell that the author felt the testability pain. In Node, module-level state persists across imports within a process, so without reset, test A's server leaks into test B. Better long-term: dependency injection, but the singleton is pragmatic for a process-wide resource.

Follow-ups: module caching in Node/ESM; why global state hurts tests.

Drill: write a failing test that only passes because `resetInstance` is called in `beforeEach`.

---

## Q8: `Promise.all` vs sequential awaits — where does this repo do serial async that could be parallel?

Round: JS async performance. Testing: concurrency, latency.

Repo anchor (conceptual + real): the create handler fires three `.delay()` enqueues sequentially (`apps/api/plane/app/views/issue/base.py:410-477`) — those are cheap enqueues, fine serial. Contrast: any place awaiting independent network calls in series is a latency bug.

```js
// Illustrative fake code: not from this repo
const a = await fetchA(); // 100ms
const b = await fetchB(); // 100ms -> 200ms total, but they're independent
// better:
const [a, b] = await Promise.all([fetchA(), fetchB()]); // ~100ms
```

Junior: "`Promise.all` runs them together."

Mid adds: use `Promise.all` for *independent* work; keep sequential when B depends on A. `Promise.all` rejects on the first rejection (fail-fast); `Promise.allSettled` waits for all.

Senior includes: `Promise.all` shares a failure mode — one rejection abandons the others' results (but doesn't cancel the in-flight work; JS promises aren't cancelable). For partial success use `allSettled`. For concurrency limits use a pool (independent calls but bounded).

Follow-ups: `all` vs `allSettled` vs `race`; cancellation with `AbortController`.

Drill: find a frontend service method that awaits two independent requests in series and parallelize it.

---

## Q9: What is `reflect-metadata` doing in the decorators package?

Round: Node/TS advanced. Testing: decorators, metadata reflection.

Repo anchor: `packages/decorators/src/rest.ts:7-57`.

Junior: "decorators add behavior to classes/methods."

Mid adds: `@Get("/:id")` calls `Reflect.defineMetadata("route", …)` to *store* routing info on the method; a registrar later reads it with `Reflect.getMetadata` and wires Express (`apps/live/src/server.ts:91-93`). The metadata lives beside the code instead of a central route table.

Senior includes: this needs `experimentalDecorators` + `emitDecoratorMetadata` and the `reflect-metadata` polyfill imported once. Tradeoff: ergonomic (NestJS-style) but the route→handler mapping is invisible to `grep "/pages/:id"`; discoverability drops. Decorator evaluation order also matters (`@Middleware` pushes onto an array).

Follow-ups: TC39 decorators vs legacy TS decorators; why order matters.

Drill: given `@Controller("/pages")` + `@Get("/:id")`, what URL registers and where does the prefix come from?

---

## Q10: `description_html` is sanitized server-side. Why can't the client be trusted, and what's the TS type story?

Round: TS + security. Testing: `unknown` vs `any`, trust boundaries.

Repo anchor: `apps/api/plane/app/serializers/issue.py:134-141` (server sanitize); client sends `Partial<TIssue>` (`issue.service.ts:32`).

Junior: "sanitize to prevent XSS."

Mid adds: the client's `Partial<TIssue>` is a *compile-time* promise, not a runtime guarantee — anyone can POST arbitrary JSON. The server must validate/sanitize regardless (`validate_html_content`). Types describe intent, not enforcement.

Senior includes: this is the `any` vs `unknown` lesson at the boundary — data crossing the network should be treated as `unknown` and parsed/validated, never cast to a trusted type. The repo enforces at the DRF serializer; a TS equivalent would be a runtime schema (zod/valibot — note `valibot` is in the pnpm overrides) at the API edge, not a cast.

Follow-ups: why `any` is unsafe at boundaries; runtime validation libraries.

Drill: where would you add a runtime schema check on the client, and why is it *not* a substitute for the server check?

---

## Q11: Explain `satisfies` vs a type annotation, and where a config object benefits.

Round: TS types. Testing: `satisfies`, inference preservation.

Repo anchor: conceptual — no single anchor; applies to config objects like the extensions list (`apps/live/src/extensions/index.ts:13-19`) and route configs (`apps/web/app/routes.ts`).

Junior: "`satisfies` checks a type."

Mid adds: `const x: T = {...}` widens `x` to `T` (you lose literal precision); `const x = {...} satisfies T` checks conformance to `T` but keeps the *narrow inferred* type, so keys/values stay literal for later use.

Senior includes: use `satisfies` for config/lookup tables where you want both validation and precise autocomplete on the result; use annotation when you deliberately want to program against the wider interface. Failure mode: `satisfies` doesn't add index signatures, so dynamic key access still needs care.

Follow-ups: `as const` + `satisfies` combo; when annotation is actually better.

Drill: take the extensions array and express its element type with `satisfies` so each entry is checked but the array stays tuple-precise.

---

## Q12: Node is single-threaded — how does the live server handle many concurrent editors?

Round: Node runtime. Testing: event loop, non-blocking I/O.

Repo anchor: `apps/live/src/server.ts:27-104`.

Junior: "Node uses async."

Mid adds: one thread runs the event loop; WebSocket frames and I/O are non-blocking, so thousands of connections are fine as long as no handler *blocks* the loop. CRDT merges are CPU work but small per update.

Senior includes: the risk is a **CPU-bound** operation (a huge Yjs merge, a big HTML→binary conversion in `database.ts`) blocking the loop and stalling all connections. Mitigations: keep per-update work small, offload heavy conversion to worker threads, and scale horizontally (multiple live instances coordinated via Redis, `extensions/redis.ts`). The debounce (10s) also batches writes to keep the loop free.

Follow-ups: libuv thread pool; when to use `worker_threads`; horizontal scaling of stateful WS servers (sticky sessions / shared state).

Drill: what symptom would a synchronous 500ms conversion in `storeDocument` produce across *other* users' sessions?

---

## Q13: The `dispatch` override returns `exc` in its except branch. Is that a bug? Reason about it in TS/JS terms of error handling.

Round: debugging/code-review. Testing: exception handling, control flow.

Repo anchor: `apps/api/plane/app/views/base.py:111-123` and `206-218`.

Junior: "it handles the exception."

Mid adds: it computes `response = self.handle_exception(exc)` but then `return exc` — returning the *exception object*, not the response. That looks wrong: DRF expects a `Response`. (This is Python, but the reasoning transfers: assigning a value and returning a different one is a classic slip.)

Senior includes: label it **investigate** — it may be masked because `handle_exception` in the outer DRF machinery already produced a response earlier, or because exceptions rarely reach this branch (most are handled inside `handle_exception`'s own try). Either way it's a code smell worth a test. This is exactly the kind of thing an interviewer plants in a review round: spot it, don't hand-wave, propose a test.

Follow-ups: how would you prove whether it's reachable; what test would you write.

Drill: write the request that reaches this branch and assert on the response type.

---

## Q14: `lodash-es` vs `lodash` and tree-shaking — why does the import style matter for bundle size?

Round: tooling/frontend. Testing: ES modules, bundling.

Repo anchor: `apps/web/core/store/issue/root.store.ts:7` (`import { isEmpty } from "lodash-es"`) and pnpm overrides pinning both `lodash-es` and `lodash` (root `package.json`).

Junior: "import what you need."

Mid adds: `lodash-es` ships ES modules, so a bundler can tree-shake unused functions; named imports (`import { isEmpty }`) let dead code elimination drop the rest. `import _ from "lodash"` (CJS, default) pulls the whole library.

Senior includes: tree-shaking needs ESM + `sideEffects: false` + a production bundler pass; a stray `import "lodash/fp"` or dynamic access defeats it. The repo standardizes on `lodash-es` via catalog to keep this consistent across packages — a monorepo-wide bundle-hygiene decision.

Follow-ups: what breaks tree-shaking; `sideEffects` in package.json.

Drill: find a `lodash-es` import and confirm it's a named import; what would `import * as _` cost here?

---

## Q15: How does the monorepo share types between the Python API and the TS frontend? (Trick — it doesn't, directly.)

Round: architecture/TS. Testing: contracts across language boundaries.

Repo anchor: `packages/types/` (TS types) vs `apps/api/plane/app/serializers/` (Python serializers); the client `TIssue` (`@plane/types`) is hand-maintained to match the serializer output.

Junior: "shared types package."

Mid adds: `@plane/types` is shared across *TS* apps/packages, but the Python API has no compile-time link to it. The **contract** between them is the JSON serializer output, matched by hand — drift is possible.

Senior includes: this is a classic cross-language contract gap. Options: generate TS types from the DRF schema (drf-spectacular is wired at `apps/api/plane/urls.py:25-38` behind a flag — an OpenAPI source of truth), or contract tests that assert the JSON shape. The risk: a serializer field rename ships without a TS compile error; only a runtime failure or a contract test catches it.

Follow-ups: OpenAPI codegen; consumer-driven contract tests.

Drill: pick one `TIssue` field and find the serializer field it corresponds to. What would break if the Python side renamed it?

---

Practice protocol: answer 5 cards aloud per day, timed to 90 seconds each, then read the senior tier and note what you missed. Cards Q1, Q2, Q6, Q12, Q13 are the highest-signal for a mid-level loop.
