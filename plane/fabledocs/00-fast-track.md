# Fast Track — One Weekend

Goal: by Sunday night you can run Plane locally, trace two end-to-end flows aloud, and have made one safe change with a passing check. Do this before anything else in the curriculum.

## 1. Install and run (Saturday morning)

All commands below are __inferred__ from `package.json`, `turbo.json`, `docker-compose-local.yml`, and `apps/api/pytest.ini` — none were executed while writing this doc (see `09-reference/verification-log.md`). Expect friction; treat any deviation as your first learning exercise.

Prereqs: Node ≥ 22.18.0, pnpm 10.x (`packageManager` pin in `package.json:40`), Docker, Python 3.12+ for the API if you run it outside Docker.

```bash
# 1. Environment files
./setup.sh                     # copies .env.example files into place (setup.sh:47-60)

# 2. Infra (Postgres 15.7, Valkey, RabbitMQ, MinIO) — use the local compose file
docker compose -f docker-compose-local.yml up -d

# 3. JS workspace
pnpm install
pnpm dev                       # turbo run dev --concurrency=18 (package.json:10)
# web on :3000 (apps/web/package.json: "dev": "react-router dev --port 3000")

# 4. API (if running outside Docker)
cd apps/api
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

The full stack in Docker is simpler for a first run: `docker compose up -d` starts web, admin, space, api, worker, beat-worker, migrator, live, db, redis, mq, minio, and the Caddy proxy (service list: `docker-compose.yml`).

## 2. First 10 files to open, in order

1. `package.json` (root) — scripts, workspace shape. Turbo drives everything.
2. `pnpm-workspace.yaml` — what counts as a package.
3. `apps/api/plane/urls.py` — the API's front door: `api/` (app), `api/public/` (space), `api/v1/` (external, API-key), `auth/`.
4. `apps/api/plane/app/views/base.py` — every internal endpoint inherits from these ~230 lines. Read all of it.
5. `apps/api/plane/app/permissions/base.py` — the `allow_permission` decorator; roles ADMIN=20/MEMBER=15/GUEST=5.
6. `apps/api/plane/db/models/issue.py:91-246` — the core entity, its custom manager, and the advisory-lock `save()`.
7. `apps/web/core/services/api.service.ts` — the axios base every frontend service extends; note `withCredentials` and the 401 redirect.
8. `apps/web/core/store/issue/helpers/base-issues.store.ts:526-609` — create/update/delete with optimistic writes and rollback.
9. `apps/web/app/routes.ts` — React Router config: core + extended (CE/EE seam).
10. `apps/live/src/server.ts` — the collaboration server in 128 lines.

## 3. Trace two flows aloud (Saturday afternoon)

Do these as **teach-backs**: explain each step out loud as if an interviewer asked "walk me through what happens when…". Full trace tables are in `01-codebase-cartography/05-key-flows.md`.

**Flow A — creating a work item:** UI form → `ProjectIssues.createIssue` (`apps/web/core/store/issue/project/issue.store.ts:194`) → `BaseIssuesStore.createIssue` (`base-issues.store.ts:526-543`) → `IssueService.createIssue` POST (`apps/web/core/services/issue/issue.service.ts:32-38`) → `IssueViewSet.create` (`apps/api/plane/app/views/issue/base.py:393-479`) → serializer validation → `Issue.save()` advisory-lock sequence assignment (`apps/api/plane/db/models/issue.py:206-236`) → three Celery tasks fired (`issue/base.py:410-477`) → 201 response → store updates.

**Flow B — a page keystroke:** editor Yjs update → WebSocket to live server → `onAuthenticate` cookie check (`apps/live/src/lib/auth.ts:25-75`) → debounced 10s (`apps/live/src/hocuspocus.ts:50`) → `storeDocument` converts binary → HTML/JSON/base64 and PATCHes the Django API (`apps/live/src/extensions/database.ts:74-93`).

Pause-and-predict before reading: *who assigns the issue's sequence number, and what stops two simultaneous creates from getting the same one?* Answer in `db/models/issue.py:206-236`.

## 4. One safe change + one check (Sunday)

- Change: pick any UI string in `apps/web` (e.g. a label under `apps/web/core/components`), or add a docstring in `apps/api`. Don't touch behavior.
- Check: `pnpm check:types` at repo root (turbo fans out; web runs `react-router typegen && tsc --noEmit`). For the API: `cd apps/api && pytest -m unit` (__inferred__ from `pytest.ini` markers; also see `run_tests.sh`).
- Revert if you like. The point is the loop: edit → check → confident.

## 5. Teach-back exercise

Answer these out loud, 90 seconds each, no notes:
1. Why does Plane run *five* services instead of one? (web/admin/space split, API, live — what does each own?)
2. Where does authorization for "can this user edit this issue?" actually run? (Hint: it's a decorator, not middleware.)
3. Why does the page editor save through a separate Node server instead of the Django API directly?

Solid answers name files. Strong answers name tradeoffs (e.g. live server owns Yjs merge state because CRDT merging is stateful and websocket-native, which Django's request/response model handles poorly).

## What the fast path skips

Cycles/modules/intake domain logic, the external v1 API, the editor package internals, EE seams, testing strategy, and all security analysis. That's the other eight modules. If you have an interview soon, jump to `08-interview-prep/07-two-week-cram-plan.md` now.
