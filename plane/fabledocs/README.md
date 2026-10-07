# Plane Upskill Curriculum

A training lab built from the Plane codebase for one learner: a **junior fullstack JS engineer** (React/Node/TS CRUD background) who wants to reach mid-level fast, build senior judgment, and pass interviews for mid-level fullstack roles. Every module teaches two things at once: *where things live in this repo* and *the transferable pattern you can name in any repo — and in an interview*.

## What this repo is

Plane (v1.3.1, AGPL-3.0) is an open-source project management platform — work items, cycles (sprints), modules, pages, intake, and public publishing — positioned against Jira/Linear. It is a pnpm + Turborepo monorepo with three React Router 7 + Vite + MobX frontends (`apps/web` the main app and `apps/admin` instance admin, both built with `ssr: false`; `apps/space` the anonymous/public site, built with `ssr: true` — see each app's `react-router.config.ts`), a Django REST Framework API with Celery background workers (`apps/api`), and a Node.js real-time collaboration server built on Hocuspocus/Yjs for collaborative page editing (`apps/live`). Fifteen shared packages (`packages/*`) carry the TipTap editor, typed API clients, UI kit, types, and i18n. Persistence is Postgres (plus Redis/Valkey for cache + pubsub, RabbitMQ for Celery, MinIO/S3 for files, optional Mongo for webhook logs). A Caddy proxy fronts everything (`apps/proxy`). One codebase spans two languages, five runtimes, and every architectural boundary a mid-level interview can ask about — that's why it makes a good gym.

Unusual for its size: the main frontend (`apps/web`) is a client-only SPA (no SSR data loading; only the public `space` app server-renders, using a route `loader` for published-issue metadata at `apps/space/app/issues/[anchor]/layout.tsx:32`), the Django API disables CSRF for its session-cookie REST endpoints (`apps/api/plane/authentication/session.py:8-11` — studied in the security module), and CE/EE editions are split by module aliasing rather than branches.

## Learning tracks

| Track | Directory | What you get |
| --- | --- | --- |
| Cartography | `01-codebase-cartography/` | System map, reading order, glossary, 8 traced flows |
| Stack mastery | `02-stack-and-language-mastery/` | JS/TS/React/Node/Django mental models anchored to real files |
| Architecture | `03-architecture-and-patterns/` | Boundaries, data model, authz, async reliability, 20 pattern cards, critique |
| Reading gym | `04-code-reading-gym/` | Annotation drills, trace tables, fake-code contrasts, review katas |
| Quality | `05-quality-engineering/` | Testing, debugging, performance, security, observability |
| Contribution | `06-contribution-practice/` | 18 junior tickets, 12 mid-level tickets, 6 senior projects, katas |
| Career | `07-career-and-collaboration/` | Review mindset, PRs/RFCs, maintainer communication |
| **Interview prep** | `08-interview-prep/` | 40 question cards (15 JS/TS/Node + 12 frontend + 13 API/data; ≥60% repo-anchored), system design walkthrough, 6 timed debugging/review rounds, 10 STAR stories, 2-week cram plan |
| Reference | `09-reference/` | Command cheatsheet, risk register, rubrics, verification log |

## How to use it

- **One weekend**: `00-fast-track.md` start to finish. Get it running, trace two flows, make one safe change.
- **Two weeks**: fast track → `01-cartography` (all) → `03-architecture/05-pattern-catalog.md` → two tickets from `06-contribution-practice/01-good-first-tickets.md` → `04-code-reading-gym` drills as daily warm-ups.
- **Eight weeks**: all tracks in order, one module per ~4 days; ship 4+ tickets and one mid-level ticket; finish with `03-architecture/06-architecture-critique.md` as a written exercise you compare against ours.
- **Ongoing contributor**: `06-contribution-practice/` as backlog, `07-career/` before your first PR, `09-reference/risk-register.md` for issues worth reporting upstream.

## Recommended paths by profile

- **Brand-new junior**: 00 → 01 (all) → 02 (all) → 04 drills → first ticket. Skip 03-06/06-critique until you've shipped something.
- **Junior with React/Node familiarity**: 00 → 01/05-key-flows → 02/03-type-system → 03 (all) → 06 tickets.
- **Mid-level, new to this repo**: 01/01-system-map + 01/05-key-flows → 03/05-pattern-catalog → 03/06-critique → 06/02-mid-level tickets.
- **Senior doing architecture review**: 01/01-system-map → 03/06-architecture-critique → 09/risk-register → 05/05-security-checklist.
- **Interview in two weeks**: go directly to `08-interview-prep/07-two-week-cram-plan.md`. It schedules the rest.

## Conventions in these docs

- **Anchors**: `path/to/file.py:24-60` means open that file at those lines. Line numbers were confirmed against the working tree on 2026-07-11; if the repo has moved, search for the quoted identifier instead. *Status 2026-10-06: Python/TS anchors for the core seams (advisory lock `issue.py:206-236`, `allow_permission` `permissions/base.py:19-88`, guest row filter `views/issue/base.py:299-310`, CSRF no-op `session.py:8-11`, CORS fallback `common.py:136-148`) re-checked against the snapshot commit and still exact; drifted `package.json`/`setup.sh` anchors were corrected.*
- **Fake code**: every snippet not from this repo begins with `// Illustrative fake code: not from this repo` (or the `#` equivalent). Everything else is real.
- **__verified__ / __inferred__**: commands marked __verified__ were actually run while writing these docs; __inferred__ means read from manifests/CI but not executed. See `09-reference/verification-log.md`.
- **investigate**: a suspicion, not a confirmed bug. Confirmed oddities live in `09-reference/risk-register.md` with evidence.
- **Drills and self-grading**: most sections end with a task and a Basic/Solid/Strong rubric. Do the drill before reading the rubric.
- **Interview angle**: sections flag how the material surfaces in interviews and what junior/mid/senior answers sound like. Vocabulary in **bold** (invariant, boundary, contract, idempotency, blast radius…) is interview vocabulary — defined where first used.

## The mindset ladder

- **Junior asks**: "How do I make it work?" — find the file, follow the pattern, ship the change.
- **Mid-level asks**: "Is this the right pattern?" — knows the alternatives, names the tradeoff, tests the failure mode.
- **Senior asks**: "What does this commit us to, who pays the cost, and how do we reduce risk?" — sees the **blast radius**, plans the migration, writes the rollback.

Interviews for mid-level roles test exactly the second and third questions. A definition gets you nothing; a concrete example from a real codebase, with a tradeoff and a failure mode attached, is the whole game. This repo is your supply of concrete examples.
