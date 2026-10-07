# System Design From This Repo

Reverse-engineer Plane into a whiteboard exercise. The prompt: **"Design a project-management tool like Jira/Linear from scratch."** At each step you'll see what Plane actually chose (with anchors) and what a stronger or simpler alternative looks like. Practice narrating this in 30-40 minutes.

Use this file two ways: (1) as a mock system-design round you rehearse aloud, (2) as the concrete backing for the pattern/architecture cards. It doubles as the material behind `03-architecture-and-patterns/06-architecture-critique.md`.

---

## Step 0: Clarify requirements (always do this first)

Junior mistake: start drawing boxes. Do this instead — state assumptions out loud:

- **Users/scale**: teams of 5-500; workspaces (tenants) with projects; thousands of work items per project. Reads dominate writes ~10:1.
- **Core entities**: Workspace → Project → Issue (work item), plus Cycle (sprint), Module (epic-ish), Page (docs), Label, State, Member.
- **Must-haves**: multi-tenant isolation, real-time collaborative docs, role-based access, activity history, webhooks/integrations, public sharing.
- **Non-goals for v1**: mobile native, offline-first, analytics warehouse.

Interviewer signal: naming multi-tenancy and the read/write ratio early tells them you think about isolation and caching before syntax.

---

## Step 1: API surface

What Plane chose: a Django REST Framework monolith exposing four mounts (`apps/api/plane/urls.py:17-22`):
- `api/` — the app API (session-cookie auth, used by the SPA)
- `api/public/` — the space API (`AllowAny`, published boards)
- `api/v1/` — the external API (API-key auth, rate-limited: `apps/api/plane/api/views/base.py:62-75`)
- `auth/` — authentication flows

URLs are workspace/project scoped: `/api/workspaces/{slug}/projects/{projectId}/issues/` (`apps/web/core/services/issue/issue.service.ts:33`). The tenant is in the path, and every query filters on it.

Sketch you'd draw:
```
Client SPA ──cookie──> /api/.../issues/         (private, role-gated)
Public site ─────────> /api/public/.../         (AllowAny, board-gated)
Integrations ─api-key─> /api/v1/.../             (rate-limited)
```

Stronger alternative: split the external API onto its own service/versioning strategy earlier; consider GraphQL for the client to cut over-fetching (Plane instead uses `?fields=`/`?expand=` query params — `apps/api/plane/app/views/base.py:138-146` — a lightweight sparse-fieldset scheme).

Simpler alternative: one auth scheme everywhere. Plane's three (session/public/api-key) add surface area; justify each.

Junior answer: "REST endpoints for issues." Mid: "workspace-scoped REST, separate public and API-key surfaces." Senior: "tenant-in-path with per-request membership authz; sparse fieldsets to control payload; separate rate-limited external API because integration traffic has a different abuse profile."

---

## Step 2: Data model

What Plane chose (`apps/api/plane/db/models/`): `Issue` (`issue.py:105-248`) is a `ProjectBaseModel`, giving it `workspace`, `project`, audit fields, and soft-delete for free. Key decisions:
- **Per-project sequence_id** assigned under a Postgres advisory lock (`issue.py:206-236`) — the human-facing PROJ-123 number.
- **Float `sort_order`** with 10000 gaps (`issue.py:157, 228-232`) for drag-reorder without renumbering.
- **Soft delete** everywhere via `AuditModel` (`mixins.py:61-89`), with cascading async cleanup.
- Rich text stored **three ways** (`issue.py:136-139`): `description_json`, `description_html`, `description_binary`.

Sketch:
```
Workspace 1─* Project 1─* Issue *─* Label
                              │└─* IssueAssignee (M2M through)
                              ├─* IssueActivity (history)
                              ├─1 State  ├─1 Cycle (via CycleIssue)
                              └─* IssueRelation (blocks/duplicates/…)
```

Scaling concerns to raise: the advisory lock serializes creates *per project* — fine for human-paced work, a bottleneck for bulk import (Plane has a separate `dummy_data_task`/import path). Soft delete means tables grow; you need partial indexes (`deleted_at IS NULL`) and eventual hard-delete/archival.

Variation prompt — "10x the issues per project": partition or archive old cycles; move activity history to a cheaper store; the sequence lock becomes contention — consider a per-project sequence table with `SELECT ... FOR UPDATE` or hi-lo allocation.

Junior: "an issues table with a project FK." Mid: adds the sequence number and soft delete. Senior: names the advisory-lock contention tradeoff, the float-rank scheme's eventual precision exhaustion, and the three-format storage sync risk.

---

## Step 3: Authentication and authorization

What Plane chose: session cookies (`SESSION_COOKIE_HTTPONLY=True`, `apps/api/plane/settings/common.py:332`), **CSRF intentionally disabled for the REST API** (`apps/api/plane/authentication/session.py:8-11`), relying on `SameSite` + a credentialed-CORS allowlist (`common.py:136-148, 344-348`). Authorization is a **per-method decorator** (`apps/api/plane/app/permissions/base.py:19-88`) running a `WorkspaceMember`/`ProjectMember` role query on every request. Roles: ADMIN=20, MEMBER=15, GUEST=5.

Whiteboard talking points:
- **Isolation**: every query filters `workspace__slug` + `project_id`; the tenant boundary is enforced in the queryset, not just the URL.
- **The subtle part**: guests get a *row-level* restriction inside the list query (`apps/api/plane/app/views/issue/base.py:299-310`), not just a coarse role gate — a second authz layer.

Stronger alternative: cache membership/role in the session or a short-TTL Redis key to avoid a per-request membership query (a real **latency** cost at scale). Or move to signed tokens carrying role claims (tradeoff: revocation becomes harder).

Variation prompt — "add multi-tenancy properly / add SSO": Plane already has OAuth providers (`apps/api/plane/authentication/provider/oauth/`); discuss SCIM provisioning and per-workspace SSO enforcement.

Junior: "check the user's role." Mid: "session cookie + role check per project, CSRF off because SameSite." Senior: critiques the per-request membership query cost, notes the workspace-admin fallback (`permissions/base.py:64-78`) as a privilege path, and defends CSRF-off only under a locked CORS allowlist.

---

## Step 4: Real-time collaboration

What Plane chose: a **separate Node service** (`apps/live/`) running Hocuspocus over Yjs (CRDT). The main API stays request/response; the live server owns stateful merge. Auth re-checks against the Django API at the WS handshake (`apps/live/src/lib/auth.ts:77-99`). Writes are **debounced 10s** (`apps/live/src/hocuspocus.ts:50`) then PATCHed to Postgres (`apps/live/src/extensions/database.ts:74-93`). Redis coordinates multiple live instances (`apps/live/src/extensions/redis.ts`, force-close broadcast).

Sketch:
```
Editors ──WS──> Live (Yjs merge, in-mem) ──debounce 10s──> Django API ──> Postgres
                     │
                   Redis (multi-instance sync, force-close)
```

Why not do this in the main API? Request/response and stateful CRDT merging don't mix; websockets + in-memory doc state want a long-lived process. This is the single strongest "why a separate service" story in the repo.

Scaling/failure talking points: the 10s debounce is a **durability window** — a crash loses up to 10s of edits. Shrink it and you hammer Postgres; the fix is usually append-only update logs (Yjs updates) with periodic snapshotting rather than smaller debounce.

Variation prompt — "make it survive a live-server crash with zero loss": persist Yjs *updates* (not just snapshots) to Redis/Postgres synchronously; reconstruct on reconnect.

Junior: "websockets." Mid: "separate CRDT server, debounced persistence." Senior: quantifies the data-loss window, proposes update-log persistence, and explains multi-instance coordination via Redis.

---

## Step 5: Async work and integrations

What Plane chose: Celery + RabbitMQ. Writes fan out to background tasks (`apps/api/plane/app/views/issue/base.py:410-477`): activity tracking, description versioning, notifications, webhooks. Webhooks retry with backoff + jitter and self-disable after 5 failures (`apps/api/plane/bgtasks/webhook_task.py:255-372`), sign payloads with HMAC (`314-322`), and re-validate URLs at send time against SSRF (`329-330`).

Talking points: separate the **fast path** (return 201) from the **slow path** (notifications, webhooks). Discuss idempotency (retried tasks), observability (the activity task swallows errors — a gap), and dead-lettering.

Variation prompt — "guarantee webhook delivery": add an outbox table written in the same transaction as the issue, a relay that reads the outbox, and idempotency keys on the receiver side.

Junior: "send it in the background." Mid: "queue + retries + signing." Senior: outbox pattern for exactly-once-ish delivery, backoff+jitter to avoid herds, circuit-break on chronic failures, and observability on the fan-out.

---

## Step 6: Caching, performance, delivery

What Plane chose: Redis/Valkey for cache + pubsub; read-replica control mixin on views (`ReadReplicaControlMixin`, `apps/api/plane/app/views/base.py:48`); gzip on large list responses (`gzip_page`, `issue/base.py:253`); correlated-subquery annotations to avoid N+1 (`issue/base.py:215-251`); cursor/grouped pagination (`GroupedOffsetPaginator`).

Frontend: client-only SPA for `web`/`admin` (no SSR; only the public `space` app server-renders), MobX stores with optimistic updates, and an abstract `IndexedDBService` base for local caching (`packages/services/src/indexedDB.service.ts`; no subclass found in `apps/web/core`). *Status 2026-10-06: `comlink` is declared in `apps/web/package.json` but no import of it was found under `apps/web/{core,ce,app}` — don't cite a web-worker offload as current behavior.*

Variation prompt — "10x read traffic": lean harder on read replicas (the mixin exists); cache computed group counts; consider a materialized view for board layouts.

---

## Step 7: Deployment topology

What Plane chose (`docker-compose.yml`): web, admin, space, api, worker, beat-worker (Celery scheduler), migrator (one-shot), live, postgres, valkey, rabbitmq, minio, and a Caddy proxy that routes paths to services. Three SPAs are separate deployables sharing packages.

Talking point: why three frontends? Different trust boundaries — `admin` (instance operators), `web` (authenticated users), `space` (anonymous public). Splitting them keeps the public bundle from shipping admin code and lets them scale independently.

---

## Full-loop rehearsal checklist

Narrate all seven steps in under 40 minutes. You're strong if you:
- [ ] Clarified scale + read/write ratio before drawing.
- [ ] Justified the tenant-in-path + per-request authz choice *and* its cost.
- [ ] Explained why real-time editing is a separate service.
- [ ] Named at least three failure modes with mitigations (sequence contention, webhook delivery, live-server crash window).
- [ ] Offered a simpler alternative and a stronger alternative at two steps.

Variation prompts to practice cold: add multi-region; add offline-first mobile; add an analytics warehouse; make issue search full-text; support 100k issues in one project.

Cross-links: entities → `03-architecture-and-patterns/02-data-model-and-persistence.md`; authz → `05-quality-engineering/05-security-checklist.md`; async → `03-architecture-and-patterns/04-side-effects-async-and-reliability.md`.
