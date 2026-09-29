# Frontend Explained

Plane has three React frontends:

- `apps/web`: main authenticated app.
- `apps/admin`: instance/god-mode admin app.
- `apps/space`: public Spaces app.

They use React Router. `apps/web/react-router.config.ts` sets `ssr: false`; `apps/space/react-router.config.ts` sets `ssr: true`.

## How Pages Are Organized

For the main app:

- Root shell: `apps/web/app/root.tsx`
- Providers: `apps/web/app/provider.tsx`
- Route config: `apps/web/app/routes.ts` and `apps/web/app/routes/core.ts`
- Page files: `apps/web/app/(all)/...`
- Shared components: `apps/web/core/components`
- Hooks: `apps/web/core/hooks`
- Stores: `apps/web/core/store`
- API clients: `apps/web/core/services`

Example route target from `routes/core.ts`:

`apps/web/app/(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/issues/(list)/page.tsx`

## How Data Fetching Works

Plane uses two patterns:

1. SWR for reference/preload data.
2. MobX stores plus service classes for issue-heavy interactive screens.

SWR means "stale while revalidate." The web app installs defaults from `packages/constants/src/swr.ts` in `apps/web/app/provider.tsx`.

Real example from `apps/web/core/layouts/auth-layout/project-wrapper.tsx`:

```tsx
useSWR(PROJECT_STATES(projectId, currentProjectRole), () => fetchProjectStates(workspaceSlug, projectId), {
  revalidateIfStale: false,
  revalidateOnFocus: false,
});
```

The key is `PROJECT_STATES(...)`. The fetcher is `fetchProjectStates(...)`. The options avoid refetching just because the browser window gets focus.

## How API Calls Work

Most web API clients extend `APIService` in `apps/web/core/services/api.service.ts`. It creates an Axios client with `withCredentials: true`, so browser cookies are included. Its response interceptor redirects to `/` with `?next_path=` on `401`.

Issue calls live in `apps/web/core/services/issue/issue.service.ts`:

```text
IssueService.createIssue()
  -> POST /api/workspaces/:workspaceSlug/projects/:projectId/:serviceType/
  -> apps/api/plane/app/urls/issue.py
  -> IssueViewSet.create()
```

## How State Is Managed

If you only know React `useState`, think of MobX as a shared notebook. Components wrapped with `observer()` reread the notebook when a store changes it.

`CoreRootStore` in `apps/web/core/store/root.store.ts` creates stores for workspace, project, member, cycle, module, issue, state, label, pages, notifications, favorites, and more.

`IssueRootStore` in `apps/web/core/store/issue/root.store.ts` creates context-specific issue stores such as `PROJECT`, `CYCLE`, `MODULE`, `PROJECT_VIEW`, `ARCHIVED`, and `WORKSPACE_DRAFT`.

## One Component From Props To Screen

Use `IssueProperties` in `apps/web/core/components/issues/issue-layouts/properties/all-properties.tsx`.

It receives an `issue` object shaped like `TIssue` from `packages/types/src/issues/issue.ts`, renders controls for state/priority/labels/assignees/dates/estimate/cycle/module, and calls `updateIssue` when the user changes a field.

State change flow:

1. User picks a new state.
2. `IssueProperties` calls `updateIssue({ state_id: newStateId })`.
3. `useIssuesActions()` chooses the right issue store for the screen.
4. `BaseIssuesStore.issueUpdate()` updates MobX optimistically.
5. `IssueService.patchIssue()` sends PATCH.
6. Success keeps the UI state; failure reverts or refetches.
