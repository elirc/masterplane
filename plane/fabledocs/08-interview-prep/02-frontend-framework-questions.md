# Frontend Framework Questions

Twelve cards on React, MobX, and routing, anchored to Plane's frontend. Answer with example + tradeoff + failure mode.

---

## Q1: Explain React's render vs commit phases.
Round: frontend. Testing: rendering model. Anchor: conceptual; applies to `apps/web` list components.
Junior: "render draws the UI." Mid: render *computes* the next element tree and must be pure (can run multiple times, be thrown away); commit applies the diff and runs effects. Senior: side effects in render break under concurrent features / double-invocation; that's why data fetching lives in effects/stores, not render bodies. Failure mode cited: a component that mutates a store during render causes cascading re-renders.
Follow-ups: why must render be pure; what runs in commit. Drill: explain why Plane fetches via services in effects, not in render.

## Q2: How does MobX know what to re-render?
Round: frontend. Anchor: `apps/web/core/store/issue/helpers/base-issues.store.ts:207-251` (`makeObservable`).
Junior: "it watches state." Mid: `observer` components track which observables they *read* during render and re-render only when those change — fine-grained, no manual selectors. Senior: reading an observable outside an `observer` doesn't subscribe (a common bug); mutations should be in actions (`runInAction`, L605) so observers see consistent state. Failure mode: destructuring an observable early can lose reactivity.
Follow-ups: MobX vs Redux vs React Query. Drill: why is `removeIssue`'s list mutation wrapped in `runInAction` (`base-issues.store.ts:605`)?

## Q3: MobX vs Redux vs React Query — when each?
Round: frontend. Anchor: Plane uses MobX for client state + a services layer for server state, no React Query.
Junior: "they're state managers." Mid: Redux = explicit immutable actions/reducers, great for auditability; MobX = implicit fine-grained reactivity, less boilerplate; React Query = server-state cache (fetching/caching/invalidation), not client state. Senior: Plane's choice (MobX + services) means it hand-rolls server-state concerns (optimistic updates, refetch) in stores — more control, more code, and the risk React Query would eliminate (stale cache handling). Failure mode: without a query cache, optimistic rollback + refetch is manual (`base-issues.store.ts`).
Follow-ups: what React Query would replace here. Drill: identify one thing Plane's store does that React Query gives free.

## Q4: What's a stale closure and where would it bite here?
Round: frontend. Anchor: conceptual; effect-heavy list stores.
Junior: "old variable in a callback." Mid: a callback/effect captures variables from its creation render; wrong deps → it sees old values. Senior: in a large list with per-row callbacks, a memoized handler with a missing dep operates on a stale issue; the fix is correct deps or reading latest from the store/ref. Failure mode: a drag handler capturing an old `sort_order`.
Follow-ups: useEffect deps; useCallback identity. Drill: how would you avoid a stale closure in a per-row action handler?

## Q5: Why do list keys matter, and what breaks with `key={index}`?
Round: frontend. Anchor: Plane's kanban/spreadsheet/gantt list stores.
Junior: "keys help React." Mid: keys are identity for reconciliation; `key={index}` on a reorderable list attaches component state (and inputs) to positions, not items — reorder and state jumps to the wrong row. Senior: use a stable id (issue id); this is acute in draggable boards where reorder is the core interaction. Failure mode: editing an inline field, then a reorder, moves your edit to another card.
Follow-ups: when index keys are OK (static lists). Drill: why is `key={issue.id}` essential in the kanban view?

## Q6: How would you virtualize a 5,000-issue spreadsheet view?
Round: frontend/performance. Anchor: `apps/web/core/store/issue` view stores.
Junior: "paginate." Mid: windowing (render only visible rows) via a virtualization lib; keeps DOM nodes bounded. Senior: combine windowing with the server's grouped pagination (`views/issue/base.py`), stable keys, and memoized rows; measure with the profiler first. Failure mode: variable row heights break naive windowing.
Follow-ups: windowing vs pagination vs infinite scroll. Drill: what server support does the client already have for this (grouped/cursor pagination)?

## Q7: The app is client-only (no SSR). What does that cost and gain?
Round: frontend/architecture. Anchor: `apps/web/app/routes.ts` (no loaders); data via services.
Junior: "it's a SPA." Mid: no SSR = simpler (no hydration mismatches), but slower first meaningful paint and no SEO. Senior: Plane offloads public/SEO content to the separate `space` app; the authenticated app doesn't need SEO, so client-only is a reasonable tradeoff. Failure mode: a slow initial bundle on low-end devices.
Follow-ups: when SSR/RSC is worth it. Drill: why is client-only acceptable for `web` but not `space`?

## Q8: How does the frontend handle auth expiry?
Round: frontend. Anchor: `apps/web/core/services/api.service.ts:29-34`.
Junior: "redirect to login." Mid: an axios response interceptor catches 401 globally and redirects with `next_path`, so every service inherits it — no per-call handling. Senior: centralizing it avoids scattered 401 logic, but a hard `window.location.replace` loses in-memory state; a softer approach would preserve unsaved work. Failure mode: mid-edit expiry loses the edit.
Follow-ups: refresh tokens vs redirect. Drill: how would you preserve an unsaved issue form across a 401 redirect?

## Q9: Explain optimistic updates as implemented here.
Round: frontend. Anchor: `apps/web/core/store/issue/helpers/base-issues.store.ts:554-588`.
(Full treatment in `01-js-ts-node-deep-dive.md` Q2.) Mid: snapshot → mutate → API → rollback on catch. Senior: overlapping updates + derived counts are the failure modes. Drill: construct the interleaving that corrupts state.

## Q10: How would you structure state for a feature spanning many components?
Round: frontend. Anchor: `apps/web/core/store/issue/root.store.ts:55-85` (composite root store).
Junior: "lift state up / context." Mid: a domain store composed into a root store; components read via `observer`. Senior: the composite root (15+ sub-stores) enables cross-domain reads but risks tight coupling and circular refs (it even imports EE stores directly, L12-26). Alternative: more isolated stores + explicit dependencies. Failure mode: a sub-store reading another that hasn't loaded.
Follow-ups: prop drilling vs context vs store. Drill: trace how the issue store reads the member map.

## Q11: Accessibility — what would you check on the issue create form?
Round: frontend. Anchor: `apps/web/core/components` forms.
Junior: "add alt text." Mid: labels tied to inputs, keyboard navigation, focus management on open/close, ARIA on custom widgets (the dropdowns use Headless UI which helps), error announcement. Senior: keyboard-first for a power-user tool (issue creation is high-frequency); test with a screen reader; the drag-and-drop board needs keyboard alternatives. Failure mode: a custom dropdown that traps or loses focus.
Follow-ups: ARIA live regions; focus trap in modals. Drill: how do you make a drag-reorder board keyboard-accessible?

## Q12: How do you keep the bundle small in this monorepo?
Round: frontend/tooling. Anchor: `store/issue/root.store.ts:7` (`lodash-es` named import); pnpm catalog.
Junior: "import less." Mid: ESM + tree-shaking + named imports (`lodash-es` not `lodash`); code-split by route (React Router does this). Senior: catalog-pinned deps keep versions consistent; a stray whole-lib or dynamic import defeats shaking; measure with build stats. Failure mode: `import _ from "lodash"` pulls the whole lib.
Follow-ups: `sideEffects: false`; dynamic import. Drill: audit one import for tree-shakeability.

---

Highest-signal for a mid-level frontend round: Q1, Q2, Q3, Q5, Q9. Rehearse those cold with the anchors open.
