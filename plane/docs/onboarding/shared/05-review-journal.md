# Review Journal: What The Onboarding Suite Still Does Not Explain

This note is intentionally written like a staff-engineer review journal. The first onboarding pass mapped the Plane repo from real files: the apps in `apps/`, the backend models in `apps/api/plane/db/models`, the API views in `apps/api/plane/app/views`, the React Router app in `apps/web/app`, the MobX stores in `apps/web/core/store`, and the existing tests under `apps/api/plane/tests`, `apps/live/tests`, and `packages/codemods/tests`.

That pass produced a useful map. It is not the same thing as walking every street.

## Entry 1: The Current Docs Teach The Shape, Not Every Edge

The onboarding suite explains the main product concepts, repo layout, local setup, data models, major services, and the main issue flows. That is enough for a new developer to orient themselves without guessing.

What it does not do yet is catalog every route, every serializer, every permission branch, every background task, every frontend route module, or every package export. Plane is large enough that a "complete list of everything" would become stale quickly. The better next layer is a set of focused reference docs that can be owned by the teams changing those areas.

## Entry 2: Permissions Need Their Own Matrix

The senior security doc describes where authentication and authorization appear, including backend permission usage in `apps/api/plane/app/views` and membership models in `apps/api/plane/db/models`. That is not the same as a full permission matrix.

Missing explanation:

- Which endpoints require workspace membership only.
- Which endpoints require project membership.
- Which endpoints allow guests.
- Which endpoints treat admins, members, viewers, guests, bots, and API tokens differently.
- Which permissions are enforced in DRF permission classes, view methods, querysets, or serializer validation.

Why it matters: a developer adding a field to an issue API can accidentally expose data if they only check authentication and forget project-level authorization. The onboarding docs say "look for permissions"; they do not yet give a table that says "this endpoint is safe because this class enforces this check."

Good next documentation topic: a permissions matrix built from `apps/api/plane/app/views`, `apps/api/plane/app/permissions`, and the membership models.

## Entry 3: The API Surface Is Bigger Than The Walkthroughs

The docs trace issue creation and issue state movement. They also mention app API, public API, and internal services. They do not yet provide an endpoint catalog.

Missing explanation:

- The difference between app routes under `apps/api/plane/app`.
- Public API behavior under `apps/api/plane/api`.
- Space/public sharing behavior under `apps/api/plane/space`.
- Admin/instance behavior under `apps/api/plane/admin`.
- How route naming maps from URL modules to view classes.

Why it matters: new developers often find the same domain noun in multiple API surfaces. For example, "issue" is not one endpoint family; it appears in app workflows, public API workflows, import/export flows, and background side effects.

Good next documentation topic: an API surface map organized by URL module and viewset.

## Entry 4: The Frontend Needs A Route-To-Store Index

The frontend docs explain that `apps/web/app/root.tsx`, `apps/web/app/routes.ts`, and `apps/web/app/routes/core.ts` define the app shell and route tree. They also explain that MobX stores under `apps/web/core/store` coordinate much of the client state, and that service classes under `apps/web/core/services` call the backend.

Missing explanation:

- For each major route, which page component renders first.
- Which MobX store owns the data for that route.
- Which service class performs the network call.
- Which package supplies the UI primitives.
- Which SWR keys or store keys should be reused instead of creating new ones.

Why it matters: the quickest way to make an over-engineered frontend change in Plane is to bypass the existing route, store, and service pattern for a one-off fetch.

Good next documentation topic: a frontend route-to-store index.

## Entry 5: Background Work Is Under-Explained

The architecture docs mention workers and background jobs, and the testing docs found unit tests under `apps/api/plane/tests/unit/bg_tasks`. That still leaves gaps.

Missing explanation:

- Which Celery tasks exist and what triggers each one.
- Which jobs are expected to be idempotent.
- Which jobs write user-visible data.
- Which jobs call external systems.
- What happens when a job fails halfway through.
- Which jobs should be safe to retry.

Why it matters: background work is where product behavior can become hard to reason about. A request may return successfully while the real side effect is still queued.

Good next documentation topic: a background job catalog built from the task modules and `apps/api/plane/tests/unit/bg_tasks`.

## Entry 6: Database Migrations Deserve A Developer Guide

The data model doc explains the model classes in `apps/api/plane/db/models`, including relationships and hidden behavior like `Issue.save()`. It does not teach migration practice deeply.

Missing explanation:

- How migrations are named in this repo.
- Which migrations are data migrations.
- How large-table migrations should be staged.
- Which models are soft-deleted or archived rather than removed.
- How to validate a migration on real-ish local data.
- How to handle backfills safely.

Why it matters: Plane has high-cardinality tables like issues, comments, activities, notifications, and membership records. A migration that looks harmless in development may be risky in production.

Good next documentation topic: a migrations and data lifecycle guide.

## Entry 7: The Live App Needs A Deeper Protocol Note

The senior docs mention `apps/live/src/lib/auth.ts`, `apps/live/src/extensions/database.ts`, and `apps/live/src/extensions/redis.ts`. That is enough to orient someone, but not enough to safely modify collaboration behavior.

Missing explanation:

- The exact document identity model.
- How editor state is persisted.
- How Redis participates in collaboration.
- How authentication is tied to a live document session.
- What consistency guarantees clients should expect.
- Which failures lead to dropped updates, retries, or stale clients.

Why it matters: real-time collaboration bugs are often timing bugs. A developer needs more than "this uses WebSockets"; they need to know what state is authoritative at each point.

Good next documentation topic: a live collaboration protocol note.

## Entry 8: Local Setup Covers The Happy Path, Not Every Deployment Shape

The local setup doc is derived from actual scripts, Docker Compose files, environment examples, and Makefiles. It is intentionally developer-focused.

Missing explanation:

- How the local Docker setup differs from production.
- Which services are optional locally but required in production.
- What the all-in-one deployment changes.
- How reverse proxies and trusted origins are expected to be configured.
- How storage, Redis, email, OpenSearch, and workers should be monitored.

Why it matters: new developers can run Plane locally without understanding which assumptions disappear in production.

Good next documentation topic: a deployment operating model.

## Entry 9: Observability Needs Runbooks, Not Just Assessment

The senior observability doc explains what logging, health checks, and error tracking appear to exist. It does not yet give incident-style runbooks.

Missing explanation:

- How to debug a slow issue list endpoint step by step.
- How to debug missing notifications.
- How to debug stuck background jobs.
- How to debug live collaboration disconnects.
- How to tell whether a problem is API, worker, Redis, database, storage, or frontend cache.

Why it matters: onboarding docs should eventually help someone operate the system under stress, not only read it calmly.

Good next documentation topic: senior-level ops runbooks.

## Entry 10: Testing Is The Biggest Documentation Gap

The existing onboarding suite calls out test locations and test gaps. It does not yet give a practical testing strategy.

Missing explanation:

- Which invariants deserve backend unit tests.
- Which flows deserve API contract tests.
- Which frontend store behaviors need isolated tests.
- Which flows need browser-level tests.
- How to avoid writing brittle tests against implementation details.
- Which three tests should be added first.

That gap is now addressed in `docs/onboarding/shared/06-testing-roadmap.md`, but it should keep evolving as real tests are added.

## What I Would Add Next

The highest-value follow-up docs would be:

1. A permissions matrix for endpoint-level access control.
2. An API surface map for app, public, Space, and admin APIs.
3. A background job catalog for Celery tasks, side effects, retries, and failure modes.
4. A frontend route-to-store index for route-to-component-to-store ownership.
5. A migrations and data lifecycle guide for schema changes, backfills, and deletes.

These would make the onboarding suite less narrative and more operational. The current suite answers "how does Plane work?" The next layer should answer "where exactly do I change this without breaking something adjacent?"
