# Two-Week Cram Plan

Fourteen days to interview-ready for a mid-level fullstack role, using Plane as your evidence base. ~2-3 focused hours/day. Each day pairs *input* (learn) with *output* (produce/rehearse). Checkpoints at day 7 and 14.

Rule for the whole plan: **every concept must be attached to a Plane anchor you can cite aloud.** A definition you can't ground in code is not ready.

## Week 1 — build the evidence base

**Day 1 — Orientation.** Read `00-fast-track.md` and `01-codebase-cartography/01-system-map.md`. Get the app running (or at least the API tests). Output: draw the system map from memory; list the four API mounts and what each is for.

**Day 2 — The canonical write flow.** Study `01-codebase-cartography/05-key-flows.md` Flow 1 (create) + Flow 3 (sequence invariant). Output: teach-back the create flow in 90 seconds, naming the advisory lock.

**Day 3 — Read flow + performance.** Flow 2 (list) + `05-quality-engineering/04-performance-thinking.md`. Output: count the SQL queries a grouped list issues; explain N+1 avoidance via subqueries.

**Day 4 — Auth + security.** Flow 5 + `03-architecture-and-patterns/03` + `05-quality-engineering/05-security-checklist.md`. Output: answer "session-cookie API with CSRF off — safe?" and "what's your IDOR defense?" aloud.

**Day 5 — Async + reliability.** Flow 4 + `03-architecture-and-patterns/04`. Output: design reliable webhook delivery (retries/backoff/HMAC/SSRF + outbox/DLQ gaps).

**Day 6 — Frontend.** `02-stack-and-language-mastery/02` (React/MobX) + `08-interview-prep/02` cards Q1-Q5, Q9. Output: explain optimistic update + rollback with the `base-issues.store.ts:554-588` anchor.

**Day 7 — CHECKPOINT + real-time.** Flow 6 (live server) + self-assess. Output: a mock **system-design** run of `08-interview-prep/04` Steps 0-4, timed 20 min, recorded.
Checkpoint test (score yourself): can you (a) draw the architecture, (b) trace create end-to-end, (c) explain the sequence invariant, (d) justify CSRF-off, (e) design webhook delivery? If any is shaky, reread that flow before Week 2.

## Week 2 — drill, simulate, rehearse

**Day 8 — JS/TS deep dive.** `08-interview-prep/01` cards Q1-Q8. Output: answer 5 aloud, 90s each; note misses, reread the senior tier.

**Day 9 — JS/TS + types.** `01` Q9-Q15 + `02-stack-and-language-mastery/03`. Output: answer "any vs unknown at the boundary" and "how do you keep FE/BE types in sync" with anchors.

**Day 10 — API/data modeling.** `08-interview-prep/03` cards Q1-Q8. Output: whiteboard the per-tenant sequence design (3 alternatives) and pagination design.

**Day 11 — System design full run.** `08-interview-prep/04` end to end + 2 variation prompts (add multi-tenancy, 10x traffic). Output: 40-min recorded run; check against the rehearsal checklist.

**Day 12 — Debugging rounds.** `08-interview-prep/05` Debugging Rounds 1-3, timed. Output: narrate each; confirm you reproduce/measure before concluding.

**Day 13 — Code-review rounds + behavioral.** `08-interview-prep/05` Review Rounds 1-3 + draft 5 STAR stories from `06` (do one real ticket if you haven't). Output: 5 stories under 2 min each.

**Day 14 — CHECKPOINT + full mock loop.** Simulate a loop: 1 technical deep-dive (5 cards), 1 system design (20 min), 1 debugging round, 3 behavioral stories. Output: honest self-score.
Final checkpoint (interview-ready if all true):
- [ ] Trace any of the 8 key flows aloud with anchors.
- [ ] Design the system in 40 min with tradeoffs + alternatives.
- [ ] Answer 10 question cards without notes, each with a concrete example + tradeoff + failure mode.
- [ ] Run a debugging round: reproduce → narrow → falsifiable hypothesis → cheapest probe → regression test.
- [ ] Find the Blocking issue in a review kata and comment kindly + specifically.
- [ ] Tell 5 STAR stories, ≥1 per prompt family, each ending in impact.

## If you have less time

- **One weekend**: Days 1-2, 4, 7 (system design), 8. You'll have the create flow, auth, and one system-design run — enough for a screen + basic deep-dive.
- **One week**: Days 1-7 + Day 11 + Day 12. Skip the behavioral polish.

## The mindset to carry in

You are not reciting facts; you are reasoning from a real system you understand. When asked anything, reach for the Plane example, state the tradeoff, and name what breaks. That's the mid-level bar, and this repo has given you a concrete answer for almost every common question.
