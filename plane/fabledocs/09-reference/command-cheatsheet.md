# Command Cheatsheet

Every command marked __verified__ (run while writing these docs) or __inferred__ (read from manifests/CI, not executed). Per the verification log, **no build/test/dev commands were executed** — so everything here is __inferred__ unless noted. Confirm against `package.json`, `turbo.json`, `apps/api/pytest.ini`, and `apps/api/plane/tests/README.md` (plus `TESTING_GUIDE.md` alongside it).

## Setup

```bash
./setup.sh                                    # copy .env.example files   __inferred__ (setup.sh:47-60)
pnpm install                                  # install JS workspace       __inferred__
```

## Dev / run (JS)

```bash
pnpm dev                                       # all apps via turbo (concurrency 18)  __inferred__ (package.json:10)
pnpm --filter web dev                          # just web on :3000                    __inferred__
pnpm --filter live dev                         # live server (tsdown watch + node)    __inferred__ (apps/live/package.json)
pnpm --filter admin dev                        # admin app                            __inferred__
pnpm --filter space dev                        # public space app                     __inferred__
```

## Build

```bash
pnpm build                                     # turbo run build              __inferred__ (package.json:9)
pnpm --filter web build                        # react-router build           __inferred__
pnpm --filter live build                       # tsc --noEmit && tsdown       __inferred__
```

## Quality gates

```bash
pnpm check                                     # format + lint + types (all)  __inferred__ (package.json:16)
pnpm check:types                               # turbo run check:types        __inferred__
pnpm check:lint                                # oxlint                        __inferred__
pnpm check:format                              # oxfmt --check                 __inferred__
pnpm fix                                        # auto-fix format+lint          __inferred__
pnpm --filter web check:types                  # react-router typegen && tsc   __inferred__ (apps/web/package.json)
```

## Tests (JS)

```bash
pnpm --filter web test                         # vitest run          __inferred__
pnpm --filter live test                        # vitest run          __inferred__
pnpm --filter live test:coverage               # vitest --coverage   __inferred__
```

## Tests (Python API)

```bash
cd apps/api
python -m pytest                               # all tests                    __inferred__ (tests/README.md)
python -m pytest -m unit                       # unit only                    __inferred__ (pytest.ini markers)
python -m pytest -m contract                   # contract only                __inferred__
python -m pytest -m smoke                      # smoke only                   __inferred__
python -m pytest plane/tests/unit/models/      # a directory                  __inferred__
python -m pytest plane/tests/contract/app/test_authentication.py  # one file  __inferred__
python -m pytest -k test_sequence              # by name substring            __inferred__
./run_tests.sh                                  # repo test runner             __inferred__ (apps/api/run_tests.sh)
```
Test settings: `plane.settings.test`, `--reuse-db --nomigrations` are in `pytest.ini` (so migrations are skipped and the DB is reused).

## Django management

```bash
cd apps/api
python manage.py migrate                       # apply migrations             __inferred__
python manage.py makemigrations                # generate migrations          __inferred__
python manage.py runserver                     # dev server                   __inferred__
python manage.py shell                         # ORM shell                    __inferred__
```

## Docker

```bash
docker compose up -d                           # full stack (12 services)     __inferred__ (docker-compose.yml)
docker compose -f docker-compose-local.yml up -d  # local infra              __inferred__ (docker-compose-local.yml)
docker compose logs -f api                     # follow API logs              __inferred__
docker compose logs -f bgworker                # follow Celery worker         __inferred__
```

## OpenAPI / schema (when enabled)

```bash
# ENABLE_DRF_SPECTACULAR must be truthy (urls.py:25)
# then: /api/schema/, /api/schema/swagger-ui/, /api/schema/redoc/   __inferred__
```

## Clean

```bash
pnpm clean                                     # turbo clean + rm node_modules/.turbo/etc  __inferred__ (package.json:12)
```

## Notes on verification

To turn any of these __verified__: run it and record the result in `verification-log.md`. The most useful to verify first, for a learner: `pnpm install`, `pnpm --filter web check:types`, and `cd apps/api && python -m pytest -m unit`. If a command differs from what's here, the manifest is the source of truth — update this file.
