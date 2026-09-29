# Plane Onboarding

This onboarding suite was written from the cloned repository source: manifests, env files, Docker Compose files, Django models/settings/views/serializers, frontend routes/stores/services, live server entry points, tests, and existing docs.

Everyone starts with the shared foundation.

## Shared Foundation

| Doc | Time | Purpose |
| --- | ---: | --- |
| `shared/00-what-is-plane.md` | 15 min | Product/domain map and glossary. |
| `shared/01-repo-structure.md` | 15 min | Apps, packages, configs, and deployment assets. |
| `shared/02-local-setup.md` | 25 min | Setup, env vars, scripts, verification, failure modes. |
| `shared/03-data-models.md` | 35 min | Database model catalog and hidden model behavior. |
| `shared/04-system-architecture.md` | 30 min | Services, diagrams, issue lifecycle traces. |
| `shared/05-review-journal.md` | 15 min | Journal-style review of what the onboarding suite still does not explain. |
| `shared/06-testing-roadmap.md` | 25 min | Testing strategy, valuable future tests, and three documented test blueprints. |

## Junior Path

Start here in 5 minutes: Plane is a Django API plus React apps. The main unit of work is still called `Issue` in backend code, even when the UI says work item.

1. `shared/00-what-is-plane.md`
2. `shared/01-repo-structure.md`
3. `junior/01-your-first-week.md` - 20 min
4. `junior/02-frontend-explained.md` - 30 min
5. `junior/03-backend-explained.md` - 30 min
6. `junior/04-how-to-make-a-change.md` - 25 min
7. `junior/05-things-that-confused-me.md` - 20 min
8. Optional after week one: `shared/05-review-journal.md`, `shared/06-testing-roadmap.md`

## Mid-Level Path

Start here in 5 minutes: Most changes follow the existing chain: route/page or view URL, store/service, serializer, model, tests. The hard part is choosing the right existing pattern.

1. All shared docs
2. `mid/01-architecture-deep-dive.md` - 25 min
3. `mid/02-key-patterns.md` - 30 min
4. `mid/03-feature-walkthrough.md` - 30 min
5. `mid/04-how-to-build-a-feature.md` - 20 min
6. `mid/05-gotchas-and-tradeoffs.md` - 20 min
7. `mid/06-user-stories.md` - 50 min
8. `mid/07-implementation-journal.md` - 25 min
9. `shared/06-testing-roadmap.md` - 25 min

## Senior Path

Start here in 5 minutes: the system does not need a grand rewrite first. The leverage is sharper boundaries, better observability, and tests around issue lifecycle/query/security invariants.

1. `shared/03-data-models.md`
2. `shared/04-system-architecture.md`
3. `senior/01-system-design-analysis.md` - 25 min
4. `senior/02-security-surface.md` - 25 min
5. `senior/03-observability-and-ops.md` - 20 min
6. `senior/04-codebase-health.md` - 20 min
7. `senior/05-leverage-points.md` - 15 min
8. `shared/05-review-journal.md` - 15 min
9. `shared/06-testing-roadmap.md` - 25 min

## Fast File Map

- Main web app: `apps/web`
- Admin app: `apps/admin`
- Public Space app: `apps/space`
- Backend API: `apps/api`
- Live collaboration: `apps/live`
- Shared types/constants/UI/editor: `packages/types`, `packages/constants`, `packages/ui`, `packages/propel`, `packages/editor`
- Database models: `apps/api/plane/db/models`
- Backend tests: `apps/api/plane/tests`
