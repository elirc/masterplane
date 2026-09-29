# File Reading Order

Thirty files in dependency order — infrastructure first, then a full vertical slice, then the specialized runtimes. Per file: why it matters, what to look for, what to ignore. Three paths at the end.

## Tier 1: Orientation (files 1-6)

1. `package.json` (root) — **why**: scripts + workspace + tooling. **Look for**: turbo tasks, node/pnpm pins, pnpm overrides (dependency pinning strategy). **Ignore**: the long overrides list's specifics.
2. `pnpm-workspace.yaml` + `turbo.json` — **why**: what's a package, how tasks fan out. **Look for**: `dependsOn: ["^build"]`, `globalEnv`. **Ignore**: cache config.
3. `docker-compose.yml` — **why**: the full service topology. **Look for**: the 12 services and their images. **Ignore**: exact env values.
4. `apps/api/plane/urls.py` — **why**: the API's front door. **Look for**: the four mounts and their meaning. **Ignore**: the debug-toolbar block.
5. `apps/api/plane/settings/common.py` (skim CORS/SESSION/CSRF, L136-348) — **why**: the security posture. **Look for**: credentialed CORS, cookie flags, CSRF trusted origins. **Ignore**: storage/email config for now.
6. `apps/api/plane/app/views/base.py` — **why**: every internal endpoint's parent. **Look for**: default auth/permission classes, `handle_exception` mapping, `fields`/`expand`. **Ignore**: nothing — read it all, it's short.

## Tier 2: A full vertical slice — the Issue (files 7-16)

7. `apps/api/plane/db/mixins.py` — **why**: audit + soft-delete + change-tracking base for all models. **Look for**: `SoftDeletionManager`, `AuditModel`, `ChangeTrackerMixin`.
8. `apps/api/plane/db/models/issue.py:93-248` — **why**: the core entity + its invariant. **Look for**: the custom manager, the advisory-lock `save()`. **Ignore**: the many related models below L250 on first pass.
9. `apps/api/plane/app/permissions/base.py` — **why**: how authz decisions are made. **Look for**: `allow_permission`, ROLE values, creator override.
10. `apps/api/plane/app/serializers/issue.py:82-142` — **why**: validation + representation. **Look for**: `validate()` date + HTML sanitize, read-only fields.
11. `apps/api/plane/app/views/issue/base.py:253-479` — **why**: the read + write handlers. **Look for**: annotations, guest row-filter, the async fan-out on create.
12. `apps/api/plane/bgtasks/issue_activities_task.py:1509-1614` — **why**: the async side. **Look for**: the mapper dispatch, bulk_create, the chained notification.
13. `apps/api/plane/bgtasks/webhook_task.py:255-374` — **why**: reliable external delivery. **Look for**: retry config, HMAC, SSRF re-validation.
14. `apps/web/core/services/api.service.ts` — **why**: the client HTTP base. **Look for**: `withCredentials`, 401 interceptor.
15. `apps/web/core/services/issue/issue.service.ts:1-120` — **why**: the typed client. **Look for**: URL construction, the `-detail/` path switch.
16. `apps/web/core/store/issue/helpers/base-issues.store.ts:526-609` — **why**: optimistic writes. **Look for**: snapshot + rollback in `issueUpdate`.

## Tier 3: The frontend shell (files 17-22)

17. `apps/web/app/routes.ts` + `apps/web/app/routes/core.ts` — **why**: routing + CE/EE merge. **Look for**: `mergeRoutes`, catch-all 404.
18. `apps/web/app/root.tsx` + `apps/web/app/provider.tsx` — **why**: app bootstrap, providers. **Look for**: store + theme + i18n providers.
19. `apps/web/core/store/root.store.ts` — **why**: the store graph root. **Look for**: sub-store composition.
20. `apps/web/core/store/issue/root.store.ts:1-85` — **why**: issue store composition + EE seam. **Look for**: the ~15 sub-stores.
21. `apps/web/vite.config.ts` — **why**: build config, aliases (the plane-web alias lives here or in tsconfig). **Look for**: path aliases resolving CE/EE.
22. `apps/web/tsconfig.json` — **why**: path mapping + strictness. **Look for**: `@/*` and `plane-web` aliases.

## Tier 4: The specialized runtimes (files 23-30)

23. `apps/live/src/start.ts` + `apps/live/src/server.ts` — **why**: the live server entry + Express setup. **Look for**: middleware, controller registration, graceful shutdown.
24. `apps/live/src/hocuspocus.ts` — **why**: the CRDT server singleton. **Look for**: `debounce: 10000`.
25. `apps/live/src/lib/auth.ts` — **why**: WS auth delegation. **Look for**: token→cookie fallback, id-mismatch check.
26. `apps/live/src/extensions/database.ts` — **why**: multi-format persistence. **Look for**: fetch fallback conversion, 413 force-close.
27. `apps/live/src/extensions/index.ts` — **why**: extension order matters. **Look for**: the order comment (ForceCloseHandler after Redis).
28. `packages/decorators/src/rest.ts` — **why**: metadata routing. **Look for**: `Reflect.defineMetadata`.
29. `apps/api/plane/tests/conftest.py` + `tests/README.md` — **why**: how tests are set up. **Look for**: fixtures, factories.
30. `apps/api/plane/celery.py` — **why**: worker/broker wiring. **Look for**: task autodiscovery, beat schedule (not read in detail during verification — read it yourself).

## Paths by level

- **Junior**: Tier 1 (all) → Tier 2 files 8, 11, 14, 16 → stop. Get the create flow end to end before breadth.
- **Mid**: Tiers 1-2 (all) → Tier 3 files 17, 20 → Tier 4 files 23-26. You want the whole issue slice plus the live server's shape.
- **Senior**: Tiers 1-4, but read *critically* — for each, ask "what does this commit us to?" Prioritize base.py (6), mixins (7), issue.save (8), permissions (9), webhook_task (13), database.ts (26). These are the load-bearing design decisions.

What to ignore repo-wide on a first pass: `apps/admin` and `apps/space` internals (same patterns as web), `packages/editor` extension internals (deep TipTap), migrations, and generated typegen output (`.react-router/`).
