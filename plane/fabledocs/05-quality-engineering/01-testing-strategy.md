# Testing Strategy

## The repo's test layers

Plane's Python tests are organized by *intent*, not just by directory (`apps/api/plane/tests/README.md`, `pytest.ini` markers):

| Layer | Marker | Directory | Tests what |
| --- | --- | --- | --- |
| Unit | `unit` | `tests/unit/{models,serializers,middleware,utils,settings,bg_tasks}` | one function/class in isolation |
| Contract (App) | `contract` | `tests/contract/app/` | `/api/` endpoints via session auth (`session_client`) |
| Contract (API) | `contract` | `tests/contract/api/` | `/api/v1/` endpoints via API key (`api_key_client`) |
| Smoke | `smoke` | `tests/smoke/` | app boots / critical paths |

JS tests use **vitest** in `apps/web` and `apps/live` (`vitest.config.ts` in each). The web app has a `tests/` dir; the live server has `apps/live/tests/`.

## What belongs at each layer

- **Unit**: pure logic and invariants — the `ChangeTrackerMixin` (`db/mixins.py:92-221`), serializer `validate()` rules, utility functions (uuid conversion, filters, html stripping). Fast, no HTTP, minimal DB.
- **Contract**: the *contract* a client depends on — status codes, response shape, permission behavior. This is where you assert "a guest gets 403 on create" or "the create response has `sequence_id`". Uses real auth fixtures.
- **Smoke**: "does it start, do the URL roots resolve." Cheap guards against catastrophic breakage.

The distinction that trips juniors: a **contract test** asserts the *observable behavior* a consumer relies on (the JSON shape, the 403), not the internal implementation. Renaming a private method shouldn't break it; renaming a serialized field should.

## What NOT to test

- Framework behavior (Django's ORM, DRF's routing) — trust the framework.
- Implementation details that aren't part of any contract (a private helper's internal steps).
- Generated code (typegen output, migrations' auto-generated SQL).
- The exact wording of log messages (brittle).

## Fixtures, factories, isolation

- **Factories** (`tests/factories.py`) use `factory_boy`: `UserFactory`, `WorkspaceFactory`, `WorkspaceMemberFactory`, `ProjectFactory`, `ProjectMemberFactory`, with `SubFactory` wiring (a ProjectFactory pulls a WorkspaceFactory). Build a full tenant graph in a line.
- **Fixtures** (`conftest.py`): `api_client` (unauthenticated), `create_user`, `api_token`, plus `session_client`/`api_key_client` for the two auth modes.
- **DB isolation**: `--reuse-db --nomigrations` (`pytest.ini`) — the schema is created once from models (not migrations) and reused across runs for speed. Each test runs in a transaction rolled back at the end (pytest-django default).
- **Time/randomness**: freeze time with `freezegun`/`mock` where behavior depends on `timezone.now()` (e.g. `completed_at`, sequence epochs). Don't assert on real wall-clock.

## Flake prevention

- Don't depend on test ordering — factories create fresh data per test.
- Mock external calls (`requests.post` for webhooks, Redis, Mongo) — the auth contract test mocks with `unittest.mock.patch`.
- Beware `--nomigrations`: it tests the *model* schema, not the migration path. Migration-specific behavior needs a test that runs migrations.
- Async tasks: test the task function directly (call it, don't rely on a running worker); Celery in tests typically runs eager or is mocked.

## The coverage gaps (from the verification log)

Confirmed test files exist for auth, api tokens, projects, workspaces, cycles, labels. **Not confirmed**: direct contract coverage of the issue create/list endpoints, the advisory-lock concurrency behavior, and the live server's persistence path. These gaps are the good-first-ticket opportunities (Tickets 3, 6, 10, 14, 17).

*Status 2026-10-06 (static file listing of `apps/api/plane/tests/`):* 39 `.py` files (incl. `__init__`/conftest/factories) — contract (`api/test_cycles.py`, `api/test_labels.py`, `app/test_api_token.py`, `app/test_authentication.py`, `app/test_project_app.py`, `app/test_workspace_app.py`), one smoke file (`smoke/test_auth_smoke.py`), and unit tests under `bg_tasks/`, `middleware/`, `models/`, `serializers/`, `settings/`, `utils/` (incl. `utils/test_uuid.py`, which covers the helper that builds the advisory-lock key). No test file mentions `sequence` or `advisory`, so the sequence-invariant gap is now **confirmed**, not just unconfirmed. `apps/live/tests/` has 4 vitest files (auth middleware, PDF rendering/export, telemetry) — none for `extensions/database.ts`. Recall that no PR workflow runs either suite (see `01-codebase-cartography/04-runtime-and-tooling-map.md`).

## Interview angle

- "What's the difference between a unit and an integration/contract test?" → isolation vs observable behavior; cite the two `contract/` suites.
- "How do you keep tests fast in a big app?" → `--reuse-db --nomigrations`, factories, mocking externals.
- "What shouldn't you test?" → framework internals, implementation details, generated code.
