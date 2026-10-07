# Tooling and Build System

## Turborepo: the task graph

`turbo.json` defines tasks with dependencies. `build` has `dependsOn: ["^build"]` — the `^` means "build my dependencies first," so packages build before the apps that consume them. `check` aggregates `check:format`, `check:lint`, `check:types`. Turbo caches task outputs (`outputs: ["dist/**", "build/**", ".react-router/**"]`) keyed on inputs, so unchanged packages don't rebuild. `remoteCache` is disabled here.

Why it matters: in a monorepo, running `tsc` on everything every time is slow. Turbo runs only what changed and parallelizes the rest (`dev --concurrency=18`). Interview-relevant: understand content-hash-based caching and the dependency-ordered task graph.

Drill: what does `pnpm build` do if you changed only `packages/utils`? (Rebuilds utils and everything depending on it; cache-hits the rest.)

## pnpm: workspaces + catalogs + overrides

- **Workspaces** (`pnpm-workspace.yaml`): `apps/*` and `packages/*` are linked; `workspace:*` deps resolve to local packages.
- **Catalogs** (`catalog:` in manifests): a single source of truth for shared dependency versions (react, vite, axios, typescript) so all packages agree.
- **Overrides** (`package.json` `pnpm.overrides`): pin transitive deps repo-wide — some for consistency (typescript, vite), many for **security** (path-to-regexp, qs, nanoid, follow-redirects). This is supply-chain hardening: force a safe version even when a dependency requests a vulnerable one.

Interview angle: "How do you manage dependency versions across a monorepo?" → catalogs for direct deps, overrides for transitive/security pins.

## Vite (web/admin/space) and tsdown (live)

- **Vite** builds the SPAs via `react-router build` (React Router 7 wraps Vite). Fast HMR in dev, Rollup-based production bundles, tree-shaking of ESM. Path aliases (`@/*`, `plane-web`) resolve CE/EE code.
- **tsdown** (`apps/live`) bundles the Node server (`tsc --noEmit && tsdown`), emitting `dist/start.mjs`. Dev uses `tsdown --watch` + node with `--env-file`.

## oxlint + oxfmt (not ESLint/Prettier)

Plane uses the Rust-based **oxc** toolchain: `oxlint` for linting, `oxfmt` for formatting (`package.json` devDeps, `docs/linting.md`). They're dramatically faster than ESLint/Prettier, which matters at this repo size. Config: `.oxlintrc.json`, `.oxfmtrc.json` (global turbo deps). Note the per-app lint budgets: `web` allows `--max-warnings=11957`, `live` `--max-warnings=119` — a pragmatic "don't regress, don't block on legacy" approach.

Pre-commit: husky + lint-staged (`package.json:29-36`) run oxfmt on staged text files and oxlint --fix on JS/TS.

## Python tooling

- **pytest** (`apps/api/pytest.ini`): `--reuse-db --nomigrations` for speed; markers segment unit/contract/smoke/slow.
- **pyproject.toml** + `requirements/` for deps.
- Formatting/linting: check `pyproject.toml` for ruff/black config (not verified in detail).

## The typecheck story

`pnpm check:types` fans out. The web app runs `react-router typegen && tsc --noEmit` — typegen generates route types first, then `tsc` validates. This two-step matters: forget typegen and you get spurious route-type errors. The live server and packages run plain `tsc --noEmit`.

## Interview angle

- "How does a monorepo build stay fast?" → Turbo content-hash caching + dependency-ordered graph + parallelism.
- "How do you pin dependencies safely across many packages?" → pnpm catalogs + security overrides.
- "Why might a team replace ESLint/Prettier with oxc?" → speed at scale, single Rust toolchain; tradeoff is a smaller rule/plugin ecosystem.
- "What's the risk of `--max-warnings=11957`?" → it freezes legacy debt without blocking; the risk is normalizing warnings so new ones hide.
