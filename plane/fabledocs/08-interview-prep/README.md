# 08 — Interview Prep

A first-class module. Target: **mid-level fullstack JS interviews.** At least 60% of the question cards are anchored to real Plane code, so you practice answering with concrete evidence instead of memorized definitions.

## How mid-level fullstack loops are structured

Typical stages:
1. **Recruiter/screen** — motivation, basics, resume walk-through.
2. **Technical deep-dive** — language/framework internals, your past work. (`01`, `02`)
3. **Practical coding** — build/modify something small, often API + UI. (drills across `04`, `06`)
4. **System design** — design a product/feature; tradeoffs. (`04-system-design-from-this-repo.md`)
5. **Behavioral** — collaboration, conflict, ambiguity, mistakes. (`06`)

Some loops fold in a **debugging** or **code-review** round (`05`).

## Files

1. `01-js-ts-node-deep-dive.md` — 15 cards on language/runtime.
2. `02-frontend-framework-questions.md` — 12 cards on React/MobX/routing.
3. `03-api-and-data-modeling-questions.md` — 13 cards on API/schema/persistence.
4. `04-system-design-from-this-repo.md` — the full whiteboard walkthrough.
5. `05-debugging-and-code-review-rounds.md` — timed simulations from earlier modules.
6. `06-behavioral-star-stories.md` — 10 STAR worksheets sourced from the tickets/projects.
7. `07-two-week-cram-plan.md` — day-by-day plan.

## The golden rule

Answer with a **concrete example, a tradeoff, and a failure mode** — not a definition. "Optimistic UI updates the client before the server confirms" is a definition. "In Plane's issue store, `issueUpdate` snapshots the issue, mutates optimistically, and rolls back on failure (`base-issues.store.ts:554-588`) — the tradeoff is overlapping updates can restore stale state" is a mid-level answer. The anchors in these cards are your supply of concrete examples; learn a handful cold.

Cross-links back into the curriculum are noted on each card. Start with `07-two-week-cram-plan.md` if you're time-boxed.
