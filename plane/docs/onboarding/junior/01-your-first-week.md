# Your First Week

The goal this week is not to learn every file. The goal is to build a map: where the app starts, where data lives, how one work item moves from screen to database, and how to make a small safe change.

## Day 1: See The Product Shape

Concept: Plane is organized around workspaces, projects, and issues/work items.

Read carefully: `README.md`, then `docs/onboarding/shared/00-what-is-plane.md`.

Run or click: start the local stack from `docs/onboarding/shared/02-local-setup.md`, open `http://localhost:3001/god-mode/`, then `http://localhost:3000`.

Question: What is the difference between a workspace and a project?

Answer: A workspace is the top-level tenant in `Workspace`. A project is inside a workspace and contains issues, states, cycles, modules, pages, members, and settings.

## Day 2: Find The Front Door

Concept: A frontend app has a root, providers, routes, and screens.

Read carefully: `apps/web/app/root.tsx`.

Run or click: open the main app and navigate to a project issues page. Match the URL to `apps/web/app/routes/core.ts`.

Question: Where does the main app route list live?

Answer: `apps/web/app/routes.ts` combines `coreRoutes` from `apps/web/app/routes/core.ts` and `extendedRoutes` from `apps/web/app/routes/extended.ts`.

## Day 3: Follow One API Request

Concept: The frontend calls the Django API; it does not talk to the database.

Read carefully: `apps/web/core/services/issue/issue.service.ts`.

Run or click: create one issue/work item and inspect the browser network request.

Question: Which frontend class sends the issue create request?

Answer: `IssueService`; its `createIssue()` method uses Axios through `APIService`.

## Day 4: Meet The Backend

Concept: Django receives a URL, chooses a view, validates data with a serializer, and saves a model.

Read carefully: `apps/api/plane/app/views/issue/base.py`, especially `IssueViewSet.create()`.

Run or click: after creating an issue, check API logs for the request.

Question: Which serializer validates new issues?

Answer: `IssueCreateSerializer` in `apps/api/plane/app/serializers/issue.py`.

## Day 5: Understand One Piece Of Magic

Concept: Some behavior happens inside model `save()` methods.

Read carefully: `Issue.save()` in `apps/api/plane/db/models/issue.py`.

Run or click: create two issues in one project and notice their sequence numbers increase.

Question: Why does issue numbering use a PostgreSQL advisory lock?

Answer: so two requests creating issues in the same project do not both pick the same next `sequence_id`.

## End-Of-Week Check

You are in good shape if you can explain this sentence:

"The web app renders routes from `apps/web/app/routes/core.ts`, stores issue data in MobX stores under `apps/web/core/store/issue`, calls Django through `IssueService`, and Django validates/saves issues through `IssueViewSet`, `IssueCreateSerializer`, and `Issue.save()`."
