# Fake-Code Contrasts

Ten bad-vs-better pairs. Every snippet is **illustrative fake code, not from this repo** — but each is tied to a real Plane pattern you should compare against. The point is to recognize the novice instinct and the better shape.

---

## 1: Coupling UI shape to DB shape

```ts
// Illustrative fake code: not from this repo
function IssueCard({ issue }) {
  return <div>{issue.description_html}</div>; // renders raw DB HTML
}
```
Better:
```ts
// Illustrative fake code: not from this repo
function IssueCard({ issue }) {
  return <div dangerouslySetInnerHTML={{ __html: issue.description_html }} />;
  // only safe because the server sanitized it — see serializers/issue.py:134-141
}
```
Real anchor: the server sanitizes HTML at write time (`apps/api/plane/app/serializers/issue.py:134-141`), so the client can trust `description_html`. Lesson: know *where* the trust boundary is. Don't sanitize on the client and skip the server; do the opposite.

---

## 2: Missing permission filter (IDOR)

```python
# Illustrative fake code: not from this repo
def retrieve(self, request, pk):
    issue = Issue.objects.get(pk=pk)   # any id from any tenant
    return Response(IssueSerializer(issue).data)
```
Better:
```python
# Illustrative fake code: not from this repo
def retrieve(self, request, slug, project_id, pk):
    issue = Issue.objects.filter(workspace__slug=slug, project_id=project_id, pk=pk).first()
```
Real anchor: `apps/api/plane/app/views/issue/base.py:485-490` scopes by workspace+project+pk. Lesson: lookups must be tenant-scoped, or you have an IDOR.

---

## 3: N+1 query

```python
# Illustrative fake code: not from this repo
for issue in Issue.objects.all():
    issue.link_count = IssueLink.objects.filter(issue=issue).count()  # 1 query per issue
```
Better:
```python
# Illustrative fake code: not from this repo
issues = Issue.objects.annotate(link_count=Subquery(...))  # one query
```
Real anchor: `apps/api/plane/app/views/issue/base.py:215-251` uses correlated-subquery annotations. Lesson: aggregate in the DB, not in a Python loop.

---

## 4: Stale state / wrong cache key

```ts
// Illustrative fake code: not from this repo
const issues = useMemo(() => fetchIssues(projectId), []); // never refetches on projectId change
```
Better:
```ts
// Illustrative fake code: not from this repo
useEffect(() => { fetchIssues(projectId); }, [projectId]);
```
Real anchor: the MobX stores key issue maps by project/cycle/module id (`store/issue/root.store.ts`). Lesson: derived data must depend on its inputs; missing deps = stale closures.

---

## 5: Side effect in an unreliable place

```python
# Illustrative fake code: not from this repo
def create(self, request, ...):
    issue = serializer.save()
    requests.post(webhook_url, json=data, timeout=30)  # blocks the request; fails the create if the webhook is down
    return Response(...)
```
Better:
```python
# Illustrative fake code: not from this repo
def create(self, request, ...):
    issue = serializer.save()
    webhook_send_task.delay(...)   # async, retried
    return Response(...)
```
Real anchor: Plane enqueues webhooks/activity async (`views/issue/base.py:410-477`) with retries in `bgtasks/webhook_task.py`. Lesson: don't couple the request's success to a flaky external call.

---

## 6: Swallowed error with no context

```python
# Illustrative fake code: not from this repo
try:
    do_work()
except Exception:
    pass   # gone forever
```
Better:
```python
# Illustrative fake code: not from this repo
except Exception as e:
    log_exception(e, context={"issue_id": issue_id, "type": type})
    metrics.increment("activity.dropped")
```
Real anchor: `bgtasks/issue_activities_task.py:1612-1614` swallows with only a log — the *better* here is Ticket 9's improvement. Lesson: catching is fine; catching *silently* hides chronic failures.

---

## 7: `any` at the boundary

```ts
// Illustrative fake code: not from this repo
.catch((error: any) => { throw error.response.data; }); // callers get `any`
```
Better:
```ts
// Illustrative fake code: not from this repo
.catch((error) => { throw normalizeApiError(error); }); // returns typed TApiError
```
Real anchor: `apps/web/core/services/issue/issue.service.ts:36` rethrows untyped — Ticket 1 fixes it. Lesson: parse/normalize inbound data into a known type; don't propagate `any`.

---

## 8: Casual public-contract change

```python
# Illustrative fake code: not from this repo
class IssueSerializer:
    class Meta:
        fields = ["id", "title"]   # renamed "name" -> "title"; frontend TIssue.name now undefined
```
Better: add `title` as an alias, deprecate `name` over a release, update `@plane/types` and a contract test in lockstep.
Real anchor: the TS `@plane/types` ↔ DRF serializer contract has no compile link (`02-stack-and-language-mastery/03`). Lesson: renaming a serialized field is a breaking API change even inside a monorepo.

---

## 9: Optimistic update without rollback

```ts
// Illustrative fake code: not from this repo
updateIssue(id, data) {
  this.issues.set(id, { ...this.issues.get(id), ...data });
  this.service.patch(id, data); // fire-and-forget; on failure UI lies
}
```
Better:
```ts
// Illustrative fake code: not from this repo
const before = clone(this.issues.get(id));
try { this.issues.set(id, {...before, ...data}); await this.service.patch(id, data); }
catch (e) { this.issues.set(id, before); throw e; }
```
Real anchor: `apps/web/core/store/issue/helpers/base-issues.store.ts:554-588`. Lesson: optimistic UI needs a snapshot + rollback, or failures leave the UI wrong.

---

## 10: Magic numbers instead of a named contract

```python
# Illustrative fake code: not from this repo
if member.role == 5:   # what is 5?
    ...
```
Better:
```python
# Illustrative fake code: not from this repo
if member.role == ROLE.GUEST.value:
    ...
```
Real anchor: `ROLE` enum at `apps/api/plane/app/permissions/base.py:13-17`; a literal `5` appears at `views/issue/base.py:304` — Ticket 7 fixes it. Lesson: encode the contract in a name so readers (and greps) can follow it.

---

## Drill

For three of these, find the *real* Plane code the "better" version resembles, open it, and confirm the pattern is actually used as claimed. Then find one place in the repo where the *bad* instinct almost happens (e.g. an untyped catch) and note whether it's a real risk or mitigated elsewhere.
