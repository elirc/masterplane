# Learning Rubrics

Observable behaviors per level — not vague traits. Use these to self-assess honestly. The "Interview-ready" column is the bar a mid-level loop tests. Grade yourself as a level only when you can do *every* row's behavior without notes.

## Reading and understanding code

| Skill | Junior | Mid | Senior | Interview-ready |
| --- | --- | --- | --- | --- |
| Locate | finds a file by search | navigates by architecture (knows where authz/persistence live) | predicts where a concern lives before looking | names the file+line for a flow from memory |
| Trace a flow | follows one function | traces UI→API→DB→async end to end | identifies invariants and side effects along the way | narrates a flow aloud in 90s with anchors |
| Spot risk | sees obvious bugs | names failure modes and edge cases | distinguishes bug from designed tradeoff | finds the Blocking issue in a review kata |

## Writing and changing code

| Skill | Junior | Mid | Senior | Interview-ready |
| --- | --- | --- | --- | --- |
| Make a change | edits following a pattern | changes safely across layers with tests | changes with migration + rollback planned | explains a PR's what/why/tested/risks crisply |
| Test | writes a happy-path test | tests validation, permission, edge cases | tests invariants + regression for the bug | writes a cross-tenant/permission test on demand |
| Handle errors | try/catch | rollback + surfacing + logging | idempotency + observability + DLQ thinking | reasons about at-least-once + dedupe aloud |

## Architecture and judgment

| Skill | Junior | Mid | Senior | Interview-ready |
| --- | --- | --- | --- | --- |
| Boundaries | sees layers | names what each owns and one leak | proposes a fix for a leak with its cost | critiques architecture: strength→risk→scoped fix |
| Data modeling | reads a schema | explains soft-delete + uniqueness + FKs | designs safe migrations + invariants | designs per-tenant IDs with 3 alternatives |
| Reliability | knows "use a queue" | retries/backoff/timeout/circuit-break | outbox/DLQ/idempotency/observability | designs reliable delivery naming the gaps |
| Security | knows XSS/CSRF words | maps them to real code | audits an endpoint for IDOR + authz layers | answers "CSRF-off, safe?" with the full reasoning |

## Communication

| Skill | Junior | Mid | Senior | Interview-ready |
| --- | --- | --- | --- | --- |
| Review | comments on style | catches correctness, calibrates severity | kind+specific, protects invariants | separates Blocking from Optional, offers a path |
| Ask for help | "how does X work?" | specific question + what they tried | question + hypothesis + evidence | shows homework, asks one precise question |
| Disagree | capitulates or digs in | states reasoning | evidence + a decision mechanism + willing to be wrong | narrates a real disagreement resolved by evidence |
| Tell a story | lists what happened | STAR structure | tradeoff + risk + impact | 5 STAR stories under 2 min, ≥1 per prompt family |

## Self-assessment checklists

### "I'm ready for a mid-level technical deep-dive" when I can:
- [ ] Trace any of the 8 key flows aloud with file anchors.
- [ ] Explain the event loop / microtasks with a Plane example.
- [ ] Explain optimistic UI + rollback and its failure mode.
- [ ] Explain MobX vs Redux vs React Query and Plane's choice.
- [ ] Answer "any vs unknown at the boundary" concretely.

### "I'm ready for system design" when I can:
- [ ] Design Plane's core in 40 min: requirements→API→data→auth→async→scale.
- [ ] Give a simpler AND a stronger alternative at ≥2 steps.
- [ ] Name 3 failure modes with mitigations.
- [ ] Handle 2 variation prompts (multi-tenancy, 10x traffic).

### "I'm ready for debugging/review rounds" when I can:
- [ ] Reproduce→narrow→falsifiable hypothesis→cheapest probe→regression test, out loud.
- [ ] Distinguish a bug from a designed tradeoff (the live-server debounce).
- [ ] Find every Blocking issue in a review kata and comment kindly+specifically.
- [ ] Refuse to claim a bug I haven't confirmed (the `dispatch` investigate item).

### "I'm ready for behavioral" when I can:
- [ ] Tell 5 STAR stories under 2 min, each ending in impact.
- [ ] Cover conflict, ambiguity, mistake, technical tradeoff, leadership.
- [ ] Cite evidence (a PR, a test, a metric, an anchor) in each.

## Using the rubric

Re-score yourself weekly during the two-week plan. The most common gap for capable juniors isn't knowledge — it's *grounding*: they know the definition but can't attach it to a concrete example. These rubrics all reward grounding (anchors, examples, tradeoffs). If you can't cite a Plane anchor for a skill, you haven't reached the Interview-ready column yet.
