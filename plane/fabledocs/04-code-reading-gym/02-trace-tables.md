# Trace Tables

Six data traces. Fill the "value shape" and "risk" columns yourself first, then check. Columns: step, file/line, value shape, owner, transformation, risk.

---

## Trace 1: UI → API (create issue)

| Step | File/line | Value shape | Owner | Transformation | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | component form | form fields | UI | collect | none |
| 2 | `store/issue/project/issue.store.ts:194` | `Partial<TIssue>` | store | pass through, mark projectId active | — |
| 3 | `helpers/base-issues.store.ts:534` | `Partial<TIssue>` | store | await service | no try/catch |
| 4 | `services/issue/issue.service.ts:32-38` | JSON body | service | POST, unwrap `.data` | error → `any` |
| 5 | `views/issue/base.py:397-406` | request.data | view | serializer validate | — |
| 6 | `serializers/issue.py:123-141` | validated attrs | serializer | date check, HTML sanitize | XSS boundary |
| 7 | `db/models/issue.py:206-236` | Issue row | model | sequence + sort under lock | concurrency invariant |
| 8 | `views/issue/base.py:410-477` | task args | view | 3× `.delay()` | broker-down loses effects |
| 9 | `views/issue/base.py:421-460` | serialized issue (values dict) | view | re-query + annotate + tz-convert | 2nd query; field drift vs write |

Question: at which step does the value stop being "what the client sent" and become "what the DB holds"? (Step 7 — and the response at step 9 reflects the DB, not the request.)

---

## Trace 2: Persistence (sequence assignment)

| Step | File/line | Value shape | Owner | Transformation | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | `issue.py:206` | new Issue (`_state.adding`) | model | enter atomic | — |
| 2 | `issue.py:211-215` | lock_key (int) | model | advisory lock on project | serializes per project |
| 3 | `issue.py:218-221` | last_sequence (int/None) | model | `Max(sequence)+1` | wrong without lock |
| 4 | `issue.py:228-232` | sort_order (float) | model | `Max(sort_order)+10000` | float precision over time |
| 5 | `issue.py:234` | saved row | model | `super().save()` | — |
| 6 | `issue.py:236` | IssueSequence row | model | mirror sequence | crash window covered by atomic |

Question: what's the value of `sequence_id` for the very first issue in a project? (1 — `last_sequence` is None, `... if last_sequence else 1`.)

---

## Trace 3: Authorization (retrieve with creator override)

| Step | File/line | Value shape | Owner | Transformation | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | `views/issue/base.py:481` | decorator args | permission | `creator=True, model=Issue` | — |
| 2 | `permissions/base.py:24-34` | WorkspaceMember exists? | permission | membership check | — |
| 3 | `permissions/base.py:36-38` | Issue where pk + created_by=user | permission | creator short-circuit | proceeds if owner |
| 4 | `permissions/base.py:53-63` | ProjectMember role exists? | permission | role check | — |
| 5 | `permissions/base.py:64-78` | workspace-admin fallback | permission | admin-on-project bypass | privilege path |
| 6 | `views/issue/base.py:485-490` | Issue where project+slug+pk | view | tenant-scoped lookup | IDOR defense |

Question: a workspace ADMIN who is a GUEST on the project — can they retrieve? (Yes, via the fallback at step 5, if they're a project member.)

---

## Trace 4: Error path (a DB IntegrityError on write)

| Step | File/line | Value shape | Owner | Transformation | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | model save | raises IntegrityError | model | — | — |
| 2 | `views/base.py:206-218` | exc | view dispatch | try super().dispatch | — |
| 3 | `views/base.py:167-204` | exc → Response | handle_exception | maps IntegrityError → 400 | — |
| 4 | `views/base.py:216-218` | `return exc` | dispatch | returns exc (not response) | **investigate** |
| 5 | `services/api.service.ts:28-34` | error.response | client | 401→redirect; else reject | error is `any` |
| 6 | store `catch` | thrown value | store | rollback (if update) | overlapping-update drift |

Question: trace 3 says handle_exception builds a 400 Response, but step 4 returns `exc`. Which does the client receive? (This is the investigate item — write a test to find out. See `08-interview-prep/01` Q13.)

---

## Trace 5: Async (activity → notification)

| Step | File/line | Value shape | Owner | Transformation | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | `views/issue/base.py:410` | task args (JSON) | view | `issue_activity.delay` | enqueue |
| 2 | `issue_activities_task.py:1533-1536` | origin | task | Redis SET, TTL 600s | ephemeral coupling |
| 3 | `issue_activities_task.py:1545-1586` | activity list | task | mapper dispatch per field | unknown type → no-op |
| 4 | `issue_activities_task.py:1589-1594` | IssueActivity rows | task | bulk_create | retry may dup |
| 5 | `issue_activities_task.py:1596-1609` | notification args | task | `notifications.delay` | 2nd hop |
| 6 | `issue_activities_task.py:1612-1614` | exception | task | log + return | silent drop |

Question: if `type="issue.activity.frobnicated"` (not in the mapper), what happens? (Step 3 finds no func, appends nothing, bulk_create of empty list, no notification — silent no-op.)

---

## Trace 6: Real-time (page keystroke to persistence)

| Step | File/line | Value shape | Owner | Transformation | Risk |
| --- | --- | --- | --- | --- | --- |
| 1 | editor | Yjs update | client | WS send | — |
| 2 | `live/src/lib/auth.ts:25-75` | token/cookie | live | parse, fallback, set context | API-availability coupling |
| 3 | `live/src/lib/auth.ts:81-84` | user | live | `currentUser(cookie)`, id match | mismatch → reject |
| 4 | Hocuspocus/Yjs | merged doc | live | CRDT merge in memory | stateful |
| 5 | `live/src/hocuspocus.ts:50` | debounce timer | live | wait 10s quiet | crash → up to 10s loss |
| 6 | `live/src/extensions/database.ts:83-93` | {binary, html, json} | live | convert + PATCH API | 413 → force-close |

Question: which representation is the source of truth during an active session? (The in-memory Yjs binary; Postgres lags by up to the debounce.)

---

## How to grade

For each trace, you're Solid if you correctly predicted the "value shape" at every step, and Strong if your "risk" column matched or improved on the notes. The traces that most reward re-doing until automatic: Trace 1 (the canonical write), Trace 3 (authz), Trace 4 (the error investigate item).
