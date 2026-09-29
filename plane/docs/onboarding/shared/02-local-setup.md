# Local Setup

The repo-supported local path is `setup.sh` plus `docker-compose-local.yml` plus `pnpm dev`. `CONTRIBUTING.md` then points you to `http://localhost:3001/god-mode/` and `http://localhost:3000`.

## Requirements From Repo Files

`CONTRIBUTING.md` lists Docker, Node 20+ LTS, Python 3.8+, PostgreSQL v14, Redis v6.2.7, and 12 GB RAM recommended. Root `package.json` is stricter for the frontend toolchain: Node `>=22.18.0` and PNPM `10.32.1`.

## Bootstrap

```bash
./setup.sh
docker compose -f docker-compose-local.yml up -d
pnpm dev
```

`setup.sh` copies root and app `.env.example` files, appends a generated Django `SECRET_KEY` to `apps/api/.env`, runs `corepack enable pnpm`, runs `pnpm install`, and tells you to start local compose.

## Local Services

| Service | Port/process | Purpose |
| --- | --- | --- |
| `plane-db` | `5432` | PostgreSQL. |
| `plane-redis` | `6379` | Redis cache/support storage. |
| `plane-mq` | AMQP inside Docker network | RabbitMQ Celery broker. |
| `plane-minio` | `9000`, console `9090` | S3-compatible local storage. |
| `api` | `8000` | Django API. |
| `worker` | Celery worker | Async tasks. |
| `beat-worker` | Celery beat | Scheduled tasks. |
| `migrator` | one-shot | Runs migrations. |
| `apps/web` | `3000` | Main web app. |
| `apps/admin` | `3001` | Admin/god-mode. |
| `apps/space` | `3002` | Public Space app. |
| `apps/live` | `.env.example` sets `3100` | Realtime collaboration/document/PDF service. |

## Environment Variables

Root `.env.example`:

| Variable | Meaning |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `PGDATA` | Postgres container credentials/name/data path. |
| `REDIS_HOST`, `REDIS_PORT` | Redis host/port. |
| `RABBITMQ_HOST`, `RABBITMQ_PORT`, `RABBITMQ_USER`, `RABBITMQ_PASSWORD`, `RABBITMQ_VHOST` | RabbitMQ/Celery broker settings. |
| `LISTEN_HTTP_PORT`, `LISTEN_HTTPS_PORT` | Host ports exposed by Caddy in production compose. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_ENDPOINT_URL`, `AWS_S3_BUCKET_NAME` | Object storage; local defaults target MinIO. |
| `FILE_SIZE_LIMIT` | Max upload/request size in bytes; used by Django and Caddy. |
| `OPENAI_API_KEY`, `GPT_ENGINE` | Marked deprecated in `.env.example`. |
| `USE_MINIO` | Enables MinIO-style S3 handling in Django settings. |
| `CERT_EMAIL`, `CERT_ACME_CA`, `CERT_ACME_DNS`, `TRUSTED_PROXIES`, `SITE_ADDRESS` | Caddy/TLS/proxy settings. |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_ENDPOINT_SSL` | MinIO settings. |
| `API_KEY_RATE_LIMIT` | External API key throttle rate. |

`apps/api/.env.example`:

| Variable | Meaning |
| --- | --- |
| `DEBUG` | Django debug flag. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins; empty enables allow-all CORS in `settings/common.py`. |
| `POSTGRES_*`, `DATABASE_URL` | Database connection; `DATABASE_URL` wins. |
| `ENABLE_READ_REPLICA`, `DATABASE_READ_REPLICA_URL`, `POSTGRES_READ_REPLICA_*` | Optional read-replica routing. |
| `REDIS_URL`, `REDIS_HOST`, `REDIS_PORT` | Django cache/Redis connection. |
| `RABBITMQ_*`, `AMQP_URL` | Celery broker connection. |
| `AWS_*`, `USE_MINIO`, `MINIO_ENDPOINT_URL`, `SIGNED_URL_EXPIRATION` | File storage and signed URL behavior. |
| `WEB_URL`, `APP_BASE_URL/PATH`, `ADMIN_BASE_URL/PATH`, `SPACE_BASE_URL/PATH`, `LIVE_BASE_URL/PATH` | Public/base URL settings. |
| `LIVE_SERVER_SECRET_KEY` | Shared live/API secret. `apps/live/src/lib/auth-middleware.ts` says this should move to HMAC. |
| `HARD_DELETE_AFTER_DAYS` | Delay before cleanup tasks hard-delete soft-deleted rows. |
| `SESSION_COOKIE_*`, `COOKIE_DOMAIN`, `ADMIN_SESSION_COOKIE_AGE` | Cookie/session behavior. |
| `ENABLE_DRF_SPECTACULAR` | Enables OpenAPI schema routes. |
| `WEBHOOK_ALLOWED_IPS` | Private IP/CIDR allowlist for webhook targets. |

Frontend env files use `VITE_API_BASE_URL` plus app path/base URLs. `apps/live/.env.example` includes `PORT`, API/web/live base URLs, `LIVE_SERVER_SECRET_KEY`, and Redis settings.

## Major Scripts

Root `package.json` scripts:

- `pnpm dev`: Turbo dev.
- `pnpm build`: Turbo build.
- `pnpm start`: Turbo start.
- `pnpm check`: Turbo check.
- `pnpm fix`: Turbo fix.
- `pnpm lint`, `pnpm lint:fix`: OxLint.
- `pnpm format`, `pnpm format:fix`: Oxfmt.
- `pnpm typecheck`: TypeScript checks.
- `pnpm test`: Turbo test.
- `pnpm clean`: removes node_modules/build/turbo/react-router output.

Backend entrypoints:

- `apps/api/bin/docker-entrypoint-api-local.sh`: waits for DB/migrations, registers/configures instance, creates bucket, clears cache, runs Django on `8000`.
- `apps/api/bin/worker`: Celery worker.
- `apps/api/bin/beat`: Celery beat.
- `apps/api/bin/migrator`: migrations.
- `apps/api/run_tests.py`: pytest wrapper for unit/contract/smoke/old tests.

## Verify Setup

1. `docker compose -f docker-compose-local.yml ps` shows DB, Redis, RabbitMQ, MinIO, API, worker, beat, and migrator healthy/running or completed.
2. `http://localhost:8000/` returns `{"status":"OK"}` from `plane.web.views.health_check`.
3. `http://localhost:3001/god-mode/` loads admin setup.
4. `http://localhost:3000` loads the main app.
5. `http://localhost:3002` loads Space.
6. Live health responds under `/live/health/` when routed through proxy/base path.

## Common Failure Modes

| Symptom | Likely cause | Diagnose |
| --- | --- | --- |
| Frontend redirects to `/` with `?next_path=` | API returned 401 in `APIService` interceptor. | Check API logs and session cookies. |
| CORS errors | Bad `CORS_ALLOWED_ORIGINS` or `VITE_API_BASE_URL`. | Compare app `.env` files and `settings/common.py`. |
| Uploads fail | MinIO/S3 env, invalid MIME type, or `FILE_SIZE_LIMIT`. | Check asset endpoints and MinIO logs. |
| Live editor fails | Wrong live URL/path, Redis down, or cookie mismatch. | Check `apps/live/src/env.ts` and `apps/live/src/lib/auth.ts`. |
| Migrations fail | DB readiness or migration drift. | Check `migrator` logs. |
