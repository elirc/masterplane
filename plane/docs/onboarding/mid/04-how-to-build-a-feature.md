# How To Build A Feature

Example: add a due date reminder notification for issues.

## Plan Before Code

Decide:

- Who gets reminded: assignees, subscribers, creator, or project members?
- When: same day, one day before, overdue, configurable?
- Channel: app notification, email, or both?
- Idempotency: how to avoid duplicate reminders?
- Scope: exclude archived, draft, triage, and completed issues?

Source files to inspect:

- Issues: `apps/api/plane/db/models/issue.py`
- Notifications: `apps/api/plane/db/models/notification.py`
- Scheduled jobs: `apps/api/plane/celery.py`
- Existing notification tasks: `apps/api/plane/bgtasks/notification_task.py`
- Frontend notification store: `apps/web/core/store/notifications`

## Build Order

1. Backend query: start with `Issue.issue_objects`, filter `target_date`, `completed_at__isnull=True`, and active project/workspace scope.
2. Idempotency marker: use durable DB state or existing notification rows; do not rely on process memory.
3. Celery task: add under `apps/api/plane/bgtasks`; register import/schedule as needed.
4. Notification creation: reuse `Notification`, preferences, and `EmailNotificationLog` if email is in scope.
5. API surface: only add settings endpoints if users configure reminders.
6. Frontend: use existing notification rendering/settings paths.
7. Tests: unit task/query tests and contract tests for any new API.

## Done Criteria

- Excludes completed/archived/draft/triage issues unless intentionally included.
- Idempotent across worker retries/crashes.
- Respects notification preferences.
- Query is bounded and uses existing indexes/filters.
- Tests cover due today, overdue, no target date, completed issue, archived issue, duplicate send prevention.

## Review Checklist

- Does it use `Issue.issue_objects` intentionally?
- Are new endpoints permissioned?
- Are dates interpreted with project/user timezone expectations?
- Are Celery imports/schedules registered consistently?
- Did we avoid a new frontend state system?
- Are `packages/types` changes limited to fields the API returns?
