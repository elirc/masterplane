# Runtime and Tooling Map

## Package manager and workspace

- **pnpm 10.32.1** (pinned in `package.json:60` via `packageManager`). Workspaces defined in `pnpm-workspace.yaml`. Catalog dependencies (`catalog:` in manifests) centralize versions.
- **Turborepo 2.9.4** orchestrates tasks (`turbo.json`). `pnpm dev` = `turbo run dev --concurrency=18`; `pnpm build` = `turbo run build`; `pnpm check` fans out to `check:format`, `check:lint`, `check:types`.
- **Node ≥ 22.18.0** (`package.json:57` engines).
- Dependency pinning: an extensive `pnpm.overrides` block (`package.json`) pins transitive deps (express, axios, typescript, vite via catalog, plus security-sensitive ones like `path-to-regexp`, `qs`, `nanoid`). This is a supply-chain hygiene decision worth noting in an interview.

## Build / dev / check per app

| App | Dev | Build | Test | Types |
| --- | --- | --- | --- | --- |
| web | `react-router dev --port 3000` | `react-router build` | `vitest run` | `react-router typegen && tsc --noEmit` |
| admin/space | Vite (react-router) | react-router build | — | tsc |
| live | `tsdown --watch` + node | `tsc --noEmit && tsdown` | `vitest run` | `tsc --noEmit` |
| api | `python manage.py runserver` | Docker image | `pytest` (`run_tests.sh`) | — (Python) |

Linting/formatting is **oxlint + oxfmt** (Rust-based, fast) repo-wide — not ESLint/Prettier. See `docs/linting.md`. Pre-commit hooks via husky + lint-staged run oxfmt/oxlint on staged files (`package.json:42-49`).

## Runtime boundaries

| Runtime | Where | Constraints |
| --- | --- | --- |
| Browser (SPA) | web/admin/space client bundles | client-only — **no SSR data loading**; everything fetched via axios services after mount |
| Node (React Router server) | web/admin/space serve build | serves static client build; minimal server (`serve -s build/client`) |
| Node (live) | `apps/live` | long-lived, stateful (Yjs docs in memory), WebSocket |
| Python (Django/DRF) | `apps/api` gunicorn/uvicorn | request/response; sync + async views |
| Python (Celery workers) | `apps/api` worker + beat | background tasks; no request context |

## Infrastructure services (docker-compose.yml)

| Service | Image | Role |
| --- | --- | --- |
| plane-db | postgres:15.7-alpine | primary datastore |
| plane-redis | valkey/valkey:7.2.11-alpine | cache, pubsub, live-server coordination |
| plane-mq | rabbitmq:3.13.6-management | Celery broker |
| plane-minio | minio/minio | S3-compatible object storage (uploads) |
| proxy | Caddy (`apps/proxy`) | path-based routing to web/admin/space/api/live |
| (optional) Mongo | — | webhook logs (`plane/settings/mongo.py`), with PG fallback |

## Environment variables (high level — no secrets here)

- Frontend build-time vars are `VITE_*` (enumerated in `turbo.json:6-33`): API/live/space/admin base URLs and paths, Sentry config, session recorder.
- Backend vars: DB URL, Redis URL, RabbitMQ (AMQP) URL, S3/MinIO creds, `CORS_ALLOWED_ORIGINS`, `SESSION_COOKIE_*`, `COOKIE_DOMAIN`, `WEBHOOK_ALLOWED_IPS`, `SECRET_KEY`, email config.
- Live server vars (`apps/live/src/env.ts`): `PORT`, `LIVE_BASE_PATH`, `CORS_ALLOWED_ORIGINS`, `COMPRESSION_LEVEL/THRESHOLD`, `HOSTNAME`, Redis config.
- `./setup.sh` copies `.env.example` templates into each app; you fill in values.

## Test tooling

- **API**: pytest + pytest-django (`apps/api/pytest.ini`), settings `plane.settings.test`, `--reuse-db --nomigrations` for speed, markers `unit`/`contract`/`smoke`/`slow`. Factories in `tests/factories.py`, fixtures in `conftest.py`. Runners: `run_tests.sh`, `run_tests.py`.
- **JS**: vitest for `web` and `live` (`vitest.config.ts` in each).
- **CI**: check the repo's CI workflow (GitHub Actions) for what actually runs — not read during verification; confirm before claiming.

## Commands you'll actually type

All __inferred__ (see `09-reference/command-cheatsheet.md` for the full list with verified/inferred marks):
```bash
pnpm install
pnpm dev                 # everything via turbo
pnpm --filter web dev    # just the web app
pnpm check:types         # typecheck all
cd apps/api && pytest -m unit
docker compose -f docker-compose-local.yml up -d   # infra only
```
