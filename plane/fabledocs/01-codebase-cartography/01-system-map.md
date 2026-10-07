# System Map

## Shape: a pnpm + Turborepo monorepo

Two languages, six apps, fifteen packages. Turbo (`turbo.json`) orchestrates build/dev/check across the JS workspace; the Python API is a sibling app with its own tooling.

```
plane/
├── apps/
│   ├── web/     React Router 7 SPA — the main authenticated app (MobX + Vite)
│   ├── admin/   React Router 7 SPA — instance administration
│   ├── space/   React Router 7 (ssr: true) — anonymous/public published boards
│   ├── api/     Django + DRF + Celery — the backend + background workers
│   ├── live/    Node + Hocuspocus/Yjs — real-time collaborative editing
│   └── proxy/   Caddy — routes paths to the right service
└── packages/
    ├── editor/        TipTap-based rich text editor (shared by web/space/live)
    ├── types/         shared TS types (the client-side contract)
    ├── services/      shared typed API clients
    ├── ui/, propel/   UI component kits
    ├── constants/, utils/, hooks/, i18n/  shared libs
    ├── decorators/    metadata-routing decorators for the live server
    ├── logger/, shared-state/, tailwind-config/, typescript-config/
    └── codemods/      migration codemods
```

## Ownership map

| Layer | Owns | Location | Must not own |
| --- | --- | --- | --- |
| UI (web/admin/space) | rendering, local state, optimistic UX | `apps/web`, `apps/admin`, `apps/space` | business rules, authz truth |
| Client stores | MobX state, optimistic writes, derived views | `apps/web/core/store` | HTTP details (delegate to services) |
| Client services | HTTP calls, URL construction, error unwrap | `apps/web/core/services`, `packages/services` | UI concerns, state |
| API views | request handling, permission gating, response shaping | `apps/api/plane/app/views` | heavy business logic (thin views) |
| Serializers | validation, sanitization, representation | `apps/api/plane/app/serializers` | authorization |
| Permissions | authz decisions | `apps/api/plane/app/permissions` | data mutation |
| Models | persistence, invariants, soft-delete | `apps/api/plane/db/models` | HTTP/request awareness |
| Background tasks | async side effects (activity, webhooks, email, versions) | `apps/api/plane/bgtasks` | synchronous request work |
| Live server | CRDT merge, doc persistence, WS auth | `apps/live/src` | its own auth store (delegates to API) |

The boundaries mostly hold. Notable leaks worth studying: authorization sometimes lives *in the queryset* (`apps/api/plane/app/views/issue/base.py:299-310`) not just the permission layer; the `Issue.save()` method carries business logic (sequence assignment) that some would place in a service. Both are covered in `03-architecture-and-patterns/01-boundaries-and-layers.md`.

## Public interfaces vs private internals

Public (stable-ish contracts):
- The four API mounts: `api/`, `api/public/`, `api/v1/`, `auth/` (`apps/api/plane/urls.py:17-22`).
- The external `api/v1/` surface is the *documented* public API (API-key auth, rate-limited, drf-spectacular schema at `urls.py:25-38`).
- `@plane/types`, `@plane/services`, `@plane/ui` exports — internal package contracts consumed across apps.

Private internals:
- `apps/api/plane/app/` (the SPA-facing API) — versioned by convention, not a public contract.
- MobX store internals, editor extension wiring, the live server's protocol.

## Where business logic lives

Scattered by design across three tiers: model `save()` methods (invariants like sequence assignment), background tasks (activity/notification/webhook rules), and serializers (validation). Views are relatively thin — they orchestrate permission → serialize → query → enqueue. This is the Django convention ("fat models, thin views") partially followed; some views (the issue list) carry substantial query-building logic.

## The CE/EE seam

Community vs Enterprise editions are split by *module aliasing*, not branches. `apps/web/core` is CE; `apps/web/ce` and `@/plane-web/*` imports (`apps/web/core/store/issue/root.store.ts:12-26`) resolve to CE or EE implementations via path aliases. Routes merge core + extended (`apps/web/app/routes.ts`, `apps/web/app/routes/{core,extended}.ts`). When reading, assume `plane-web` = the edition-specific override point.

## Diagram: request lifecycle (authenticated issue create)

```
Browser
  │ (cookie)
Caddy proxy ──> apps/web (SPA serves UI)
  │
  │ POST /api/workspaces/{slug}/projects/{id}/issues/
  ▼
Caddy ──> apps/api (Django)
  │  BaseSessionAuthentication ─> IsAuthenticated ─> @allow_permission
  │  IssueCreateSerializer.validate ─> Issue.save() [advisory lock]
  │  enqueue: issue_activity, model_activity, description_version  ──> RabbitMQ ──> Celery workers
  ▼                                                                      │
Postgres <────────────────────────────────────────────────────────────┘ (writes activity, fires webhooks)
```

The live/collaboration path is separate: Browser ⇄ (WebSocket) ⇄ `apps/live` ⇄ Redis (multi-instance) and ⇄ `apps/api` (auth + debounced persistence).

Next: `02-file-reading-order.md`.
