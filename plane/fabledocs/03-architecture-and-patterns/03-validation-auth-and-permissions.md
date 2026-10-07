# Validation, Auth, and Permissions

Three distinct concerns, often conflated by juniors: **validation** (is the input well-formed?), **authentication** (who are you?), **authorization** (are you allowed?). Plane handles each at a different layer.

## Validation layers

1. **Serializer field validation** — `IssueCreateSerializer` (`apps/api/plane/app/serializers/issue.py:82-142`): type coercion via `PrimaryKeyRelatedField`, `validate()` enforcing start ≤ target date and HTML sanitization (`validate_html_content`, L134-141). This is the primary gate.
2. **Model-level constraints** — `MinValueValidator/MaxValueValidator` on `point` (`issue.py:127`), unique constraints (`IssueRelation`, `issue.py:298-306`), DB `CHECK`/`NOT NULL`.
3. **Query-param validation** — ad hoc in views (e.g. `group_by == sub_group_by` rejected at `views/issue/base.py:314-320`; required `issues` param at `IssueListEndpoint`, L88-89).

**Senior noticing**: validation is layered defense — the serializer catches most, the DB is the last line. HTML sanitization at the serializer (not the client) is the XSS boundary; the client `Partial<TIssue>` type guarantees nothing at runtime.

## Authentication

- **App API**: session cookie (`BaseSessionAuthentication`, `apps/api/plane/authentication/session.py`), with `SESSION_COOKIE_HTTPONLY=True` (`settings/common.py:332`) and CSRF **intentionally disabled** for REST (`session.py:10-11`). Safe only under `SameSite` cookies + a credentialed-CORS allowlist (`common.py:136-148, 344-348`).
- **External API** (`api/v1/`): API-key based, with per-key rate throttles (`apps/api/plane/api/views/base.py:62-75`).
- **Public API** (`api/public/`): `AllowAny` — authorization keyed on published boards, not users.
- **Live server**: delegates to the API via cookie (`apps/live/src/lib/auth.ts`).
- **Auth flows**: `auth/` mount, with OAuth + credentials providers (`apps/api/plane/authentication/provider/`), rate-limited (`rate_limit.py`: 30/min auth, 3/hour email verification).

## Authorization

The core mechanism is the **`allow_permission` decorator** (`apps/api/plane/app/permissions/base.py:19-88`):

```python
@allow_permission([ROLE.ADMIN, ROLE.MEMBER])       # create: not guests
@allow_permission([ROLE.ADMIN, ROLE.MEMBER, ROLE.GUEST], creator=True, model=Issue)  # retrieve
@allow_permission([ROLE.ADMIN], creator=True, model=Issue)                          # destroy: admins, or the issue's creator
```

(Real decorators at `views/issue/base.py:393`, `481`, `705`. Note that `destroy` is *not* admin-only: `creator=True` lets the creator delete their own issue at any role.)

It runs a `ProjectMember`/`WorkspaceMember` `.exists()` query with the allowed roles. Three subtleties:
1. **Creator override** (`base.py:24-38`): a resource's creator proceeds regardless of role. Read it closely: it requires active *workspace* membership (L26-34) but not *project* membership, and its lookup is `model.objects.filter(id=kwargs["pk"], created_by=request.user)` (L36) — not scoped by project. The handler's own tenant-scoped query is what keeps this safe.
2. **Workspace-admin fallback** (`base.py:64-78`): a workspace admin who is a project member proceeds even without the project role — a privilege escalation path to keep in mind.
3. **Row-level authz in the query** (`views/issue/base.py:299-310`): guests without `guest_view_all_features` see only issues they created — enforced in the queryset, not the decorator.

The split goes further than decorator-vs-queryset. The decorator is not the only gate in the codebase: 29 files under `app/views/` still declare DRF `permission_classes` built from 12 `BasePermission` classes in `app/permissions/project.py`, `workspace.py`, and `page.py` (e.g. `ProjectBasePermission` on `views/issue/label.py:26`). The decorator itself appears 197 times across 38 view files (counts as of 2026-10-06). So when you review an endpoint, first find out which of the two mechanisms it uses, then look for the queryset layer.

## Tenant / resource isolation (IDOR defense)

Every query filters `workspace__slug` and `project_id` from the URL kwargs, so a user can't read another tenant's data by guessing an id — the tenant is part of the lookup, not just the auth check. Example: `retrieve` filters `project_id` + `workspace__slug` + `pk` together (`views/issue/base.py:485-490`). **This is the IDOR defense**: object lookups are always scoped to the authorized tenant.

Where a junior misses it: fetching by `pk` alone. If any endpoint did `Issue.objects.get(pk=pk)` without the workspace/project filter, a member of workspace A could read workspace B's issue. Audit new endpoints for this.

## What a junior misses vs what a senior checks

| Junior | Senior |
| --- | --- |
| "It checks the role." | "Where's the *second* authz layer? Is it applied to every derived queryset?" |
| Trusts the client's typed payload. | Confirms server-side validation/sanitization exists. |
| Fetches by id. | Confirms the lookup is tenant-scoped (IDOR). |
| Assumes CSRF is on. | Confirms SameSite + CORS allowlist justify CSRF being off. |
| One role check per endpoint. | Notices the workspace-admin fallback and creator override as privilege paths. |

## Drill

Audit three issue endpoints (`list`, `retrieve`, `destroy` in `views/issue/base.py`) for: (a) is the object lookup tenant-scoped? (b) is there a row-level authz layer beyond the decorator? (c) could the workspace-admin fallback grant more than intended? Write findings as a mini security review.

Self-grade: Basic — finds the decorator. Solid — explains tenant-scoping as IDOR defense. Strong — identifies the split authz layers and the privilege-path fallbacks, and proposes consolidating them.
