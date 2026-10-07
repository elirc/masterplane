# Verification Log

Running log of what was inspected while building this curriculum. Every claim in these docs traces back to an entry here. Date: 2026-07-11. Repo state: fresh clone of makeplane/plane v1.3.1 (no local `.git` directory inside `plane/` — version from root `package.json:3`).

> **Status 2026-10-06:** the enclosing `masterplane/` folder is now a git repo holding a single snapshot commit ("Back up Desktop workspace snapshot"); `plane/` itself still has no `.git`, and the version is still 1.3.1 in every app manifest. A static re-check against that snapshot confirmed the seam anchors (`issue.py:206-236`, `permissions/base.py:19-88`, `views/issue/base.py:299-310`, `session.py:8-11`, `common.py:136-148`) and corrected the drifts noted inline below (package/test counts, file line counts, `package.json`/`setup.sh` anchors). Still static only — nothing was installed, built, or run.

## Commands run

| Command | Result | Notes |
| --- | --- | --- |
| `ls` at repo root, `apps/*`, `packages/*` | ✅ | Monorepo layout confirmed: 6 apps, 15 packages (originally logged as 16; corrected 2026-10-06) |
| `cat package.json` (root, web, live) | ✅ | Scripts, pnpm 10.32.1, node >=22.18.0, turbo 2.9.4 |
| `cat turbo.json` | ✅ | Task graph, globalEnv list |
| `cat apps/api/pytest.ini` | ✅ | `plane.settings.test`, markers unit/contract/smoke/slow, `--reuse-db --nomigrations` |
| `grep` over docker-compose.yml | ✅ | Services: web, admin, space, api, worker, beat-worker, migrator, live, plane-db (postgres:15.7-alpine), plane-redis (valkey 7.2.11), plane-mq (rabbitmq 3.13.6), plane-minio, proxy |
| **No build, dev server, tests, or migrations were executed.** | — | All run commands in these docs are marked __inferred__ unless stated otherwise |

## Files read (full or targeted)

| File | What was verified |
| --- | --- |
| `apps/api/plane/app/views/base.py` (all 236 lines) | BaseViewSet/BaseAPIView shape; `handle_exception` mapping; `dispatch` except-branch returns `exc` not `response` (L111–123, L206–218); `fields`/`expand` query params |
| `apps/api/plane/app/permissions/base.py` (all 88 lines) | ROLE enum (ADMIN=20, MEMBER=15, GUEST=5); `allow_permission` decorator incl. creator override and workspace-admin fallback |
| `apps/api/plane/app/views/issue/base.py` (L1–620 read; method map via grep) | IssueListEndpoint, IssueViewSet list/create/retrieve; annotations; guest `created_by` scoping (L299–310); triple task dispatch on create (L410–477); class/method line map L616–1196 confirmed by grep only |
| `apps/api/plane/db/models/issue.py` (L1–319) | IssueManager exclusions; Issue fields incl. 4 description formats; `save()` advisory-lock sequence block (L206–236); IssueRelation choices + partial unique constraint |
| `apps/api/plane/app/serializers/issue.py` (L82–142 via grep -A) | IssueCreateSerializer fields, `validate()` date check + `validate_html_content` |
| `apps/api/plane/authentication/session.py` (all 11 lines) | `enforce_csrf` no-op |
| `apps/api/plane/authentication/rate_limit.py` (L1–40) | AuthenticationThrottle 30/minute; EmailVerificationThrottle 3/hour |
| `apps/api/plane/settings/common.py` (grep: CORS/SESSION/CSRF lines 136–348) | CORS_ALLOW_CREDENTIALS, cookie flags, CSRF_TRUSTED_ORIGINS |
| `apps/api/plane/urls.py` (all) | URL mounts: `api/`, `api/public/`, `api/instances/`, `api/v1/`, `auth/`; drf-spectacular behind flag; debug toolbar in DEBUG |
| `apps/api/plane/bgtasks/issue_activities_task.py` (L1–60, L1495–1614) | `issue_activity` task, ACTIVITY_MAPPER, bulk_create, chained `notifications.delay`, redis origin key with 600s TTL |
| `apps/api/plane/bgtasks/webhook_task.py` (L1–200, L255–404) | autoretry config (backoff 600, max 5, jitter), HMAC signing, `validate_url` at send time, deactivation after max retries, Mongo-with-Postgres-fallback logging |
| `apps/api/plane/api/views/base.py` (grep L36–75) | External v1 API: ServiceTokenRateThrottle / ApiKeyRateThrottle selection |
| `apps/api/plane/space/views/issue.py` (grep) | `AllowAny` at L74, conditional AllowAny/IsAuthenticated at L222–224, L595 |
| `apps/api/plane/tests/conftest.py` (L1–50) | session db fixture, `api_client`, `create_user` fixtures |
| `apps/web/core/services/api.service.ts` (all 64 lines) | axios `withCredentials`, 401 interceptor → `window.location.replace` |
| `apps/web/core/services/issue/issue.service.ts` (L1–120) | createIssue POST path; `-detail/` path switch when expand includes issue_relation |
| `apps/web/core/store/issue/helpers/base-issues.store.ts` (L520–609 + grep) | `createIssue`, `issueUpdate` optimistic write + snapshot rollback, `removeIssue`; file is 1965 lines |
| `apps/web/core/store/issue/root.store.ts` (L1–85) | IIssueRootStore composition of ~15 sub-stores incl. plane-web (CE/EE) imports |
| `apps/web/core/store/issue/project/issue.store.ts` (grep) | ProjectIssues extends BaseIssuesStore; override createIssue L194–195 |
| `apps/web/app/routes.ts` (all) | mergeRoutes(coreRoutes, extendedRoutes) + catch-all 404 |
| `apps/live/src/server.ts` (all 128 lines) | Express + express-ws + helmet + compression; CORS from env; controller registration; graceful destroy |
| `apps/live/src/hocuspocus.ts` (all 69 lines) | Singleton manager; `debounce: 10000` |
| `apps/live/src/lib/auth.ts` (all 99 lines) | Token parse → cookie fallback; `currentUser(cookie)` check; user-id mismatch rejection |
| `apps/live/src/extensions/database.ts` (all 143 lines) | fetch: binary→HTML fallback conversion + write-back; store: 3 formats; 413 → force close across servers |
| `apps/live/src/extensions/index.ts` (all) | Extension order: Logger, Database, Redis, TitleSync, ForceCloseHandler (order-sensitive comment) |
| `apps/live/src/lib/stateless.ts` (all) | broadcastStateless echo of collaborative events |
| `setup.sh` (L1–30) | Copies `.env.example` files; no service start |
| Directory listings | `apps/api/plane/bgtasks` (32 task modules + `__init__.py`/`apps.py`; originally logged as 35), `apps/api/plane/app/views` (19 domain packages + 5 top-level modules; originally logged as "24 domains"), `apps/api/plane/db/models` (30 model modules + `__init__.py` + `integration/` package), `apps/web/core/store`, `apps/web/core/services`, `packages/*`, `packages/editor/src/core/extensions`, `apps/api/plane/tests/{contract,unit,smoke}` |

## Uncertainties / not covered

- **Commands not executed**: `pnpm install`, `pnpm dev`, `pytest`, docker compose. All marked __inferred__ where cited.
- `apps/api/plane/app/views/issue/base.py` L616–1356 (partial_update/destroy/paginated/detail endpoints): signatures and permission decorators verified by grep; bodies not read line-by-line.
- Celery broker wiring (`plane/celery.py`), beat schedule contents: file exists, contents not read.
- CI workflows: *read 2026-10-06* — PR checks run ruff (API) and turbo format/build/lint/types (JS); no pytest/vitest job (details in `01-codebase-cartography/04-runtime-and-tooling-map.md`).
- `packages/editor` internals beyond directory listing; `apps/space` and `apps/admin` internals beyond directory listing.
- EE-only code paths (`apps/web/ce` overrides, `packages/editor/src/ee`): presence confirmed, behavior not verified.
- MongoDB usage: confirmed only in `webhook_task.py` + `plane/settings/mongo.py` existence; broader usage not surveyed.
- Anything labeled "investigate" in these docs is a hypothesis, not a confirmed defect. Confirmed oddities are listed in `risk-register.md` with evidence.
