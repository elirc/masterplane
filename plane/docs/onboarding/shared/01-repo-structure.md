# Repo Structure

This is a PNPM/Turbo monorepo with a Django API app, three React Router web apps, one Node realtime service, Caddy proxy files, shared packages, and deployment assets. I walked the tree with `rg --files`; this checkout contains 4,867 file paths.

```text
.
|-- apps/
|   |-- admin/        React Router admin UI, local port 3001
|   |-- api/          Django/DRF backend, Celery workers, models, tests
|   |-- live/         Node/Express/Hocuspocus realtime service
|   |-- proxy/        Caddy reverse proxy config
|   |-- space/        Public Spaces app, React Router SSR, local port 3002
|   `-- web/          Main Plane web app, React Router SPA, local port 3000
|-- deployments/      aio, cli, kubernetes, swarm deployment assets
|-- docs/             linting docs and this onboarding suite
|-- packages/         shared TypeScript packages
|-- .github/          GitHub automation/templates
|-- .husky/           Git hooks
|-- docker-compose.yml
|-- docker-compose-local.yml
|-- package.json
|-- pnpm-workspace.yaml
|-- setup.sh
`-- turbo.json
```

## Top-Level Ownership

| Path | Owns | Does not own | Change it when |
| --- | --- | --- | --- |
| `apps/` | Deployable runtime services. | Shared libraries. | Changing API, web, admin, space, live, or proxy behavior. |
| `packages/` | Reusable TypeScript code. | Django behavior. | Updating shared types, constants, UI, editor, utils, logger, hooks. |
| `deployments/` | Self-host packaging/installers. | Local app code. | Updating Docker Compose installer, all-in-one, Kubernetes, Swarm. |
| `docs/` | Documentation. | Runtime behavior. | Writing developer/product/deployment docs. |
| Root config | Tooling and orchestration. | Feature implementation details. | Updating PNPM, Turbo, Docker Compose, lint/format, setup. |

## Deployable Apps

| App | Entry points | Local process |
| --- | --- | --- |
| `apps/web` | `app/root.tsx`, `app/routes.ts`, `app/routes/core.ts`, `vite.config.ts` | `react-router dev --port 3000`; SSR disabled. |
| `apps/admin` | `app/root.tsx`, `app/routes.ts`, `vite.config.ts` | `react-router dev --port 3001`; basename from `VITE_ADMIN_BASE_PATH`. |
| `apps/space` | `app/root.tsx`, `app/routes.ts`, `vite.config.ts` | `react-router dev --port 3002`; SSR enabled. |
| `apps/api` | `plane/urls.py`, `plane/settings/common.py`, `plane/celery.py`, `bin/*` | Django on `8000`, Celery worker/beat/migrator. |
| `apps/live` | `src/start.ts`, `src/server.ts`, `src/hocuspocus.ts`, `src/env.ts` | Node service; `.env.example` sets `PORT=3100`. |
| `apps/proxy` | `Caddyfile.ce`, `Caddyfile.aio.ce`, `Dockerfile.ce` | Caddy routing to web/admin/space/live/API/static/MinIO. |

## Shared Packages

| Package | Purpose |
| --- | --- |
| `@plane/constants` | Shared enums, constants, fetch keys, auth constants, SWR config. |
| `@plane/types` | Domain TypeScript types such as `TIssue`, `TBaseIssue`, `EIssuesStoreType`. |
| `@plane/ui`, `@plane/propel` | Shared UI and design system pieces. |
| `@plane/editor` | Rich text editor behavior. |
| `@plane/utils` | String, auth, validation, URL, rich-filter utilities. |
| `@plane/decorators` | Express decorators used by live controllers. |
| `@plane/logger` | Shared logger. |
| `@plane/i18n` | Translation provider and locales. |
| `@plane/hooks`, `@plane/shared-state`, `@plane/services` | Shared frontend support code. |
| `@plane/tailwind-config`, `@plane/typescript-config` | Tooling presets. |
| `@plane/codemods` | Codemod utilities and tests. |

## Where To Change Things

- Backend data/API shape: `apps/api/plane/db/models`, `apps/api/plane/app/serializers`, `apps/api/plane/app/views`, `apps/api/plane/app/urls`.
- Main app screens: `apps/web/app/routes/core.ts`, matching files under `apps/web/app/(all)`, and shared UI under `apps/web/core/components`.
- Issue list behavior: `apps/web/core/store/issue`, `apps/web/core/hooks/use-issues-actions.tsx`, `apps/web/core/services/issue/issue.service.ts`.
- Public surfaces: `apps/space` and public API code under `apps/api/plane/space`.
- Realtime editor: `apps/live/src/hocuspocus.ts`, `apps/live/src/extensions`, `packages/editor`.
- Admin/god-mode: `apps/admin` and `apps/api/plane/license`.
- Deployment routing: `apps/proxy/Caddyfile.ce`, `docker-compose.yml`, `deployments/*`.
