# How To Make A Change

Example: add a read-only `is_completed` field to issue API responses.

## Step 1: Find The Data

Start at `apps/api/plane/db/models/issue.py`.

The data already exists:

- `Issue.state` points to `State`.
- `State.group` can be `completed`.
- `Issue.completed_at` is set in `Issue.save()` when the state group is completed.

No model migration is needed for this example.

## Step 2: Find The Serializer

Issue API shape is in `apps/api/plane/app/serializers/issue.py`.

- `IssueCreateSerializer`: create/update.
- `IssueSerializer`: read responses.

For a read-only response field, change `IssueSerializer`.

## Step 3: Add The Backend Field

Pattern:

```python
is_completed = serializers.SerializerMethodField()

def get_is_completed(self, obj):
    return obj.state.group == "completed" if obj.state else False
```

Then add `"is_completed"` to the `fields` list in `IssueSerializer`.

Check whether the endpoint already selects state. If not, this can add extra queries.

## Step 4: Update Types

Shared issue types live in `packages/types/src/issues/issue.ts`.

If every returned issue has it, add to `TBaseIssue`:

```ts
is_completed: boolean;
```

If only detail responses have it, add to `TIssue` as optional:

```ts
is_completed?: boolean;
```

## Step 5: Use It

Issue property UI lives under:

`apps/web/core/components/issues/issue-layouts/properties`

If a component already receives `issue: TIssue`, read `issue.is_completed`; do not add a new API call.

## Step 6: Test It

Backend:

```bash
cd apps/api
python run_tests.py -u
```

Frontend:

```bash
pnpm typecheck
pnpm lint
```

Manual check:

1. Create an issue.
2. Move it to a completed state.
3. Confirm the response has `is_completed: true`.
4. Move it back.
5. Confirm `is_completed: false`.

## What Not To Touch

- Do not edit migrations unless model fields change.
- Do not bypass `IssueCreateSerializer`.
- Do not change `Issue.save()` unless lifecycle behavior is the goal.
- Do not edit `Issue.issue_objects` without checking archived/draft/triage behavior.
- Do not update `packages/types` with fields the API does not return.
