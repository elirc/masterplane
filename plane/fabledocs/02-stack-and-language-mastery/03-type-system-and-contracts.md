# Type System and Contracts

## Inference, and where to help it

TypeScript infers most types; you annotate at *boundaries* where inference is wrong or unclear. Plane's service methods declare return types explicitly (`Promise<TIssue>` in `apps/web/core/services/issue/issue.service.ts:32`) because the axios `.then` chain would otherwise infer `any` from the untyped response. The lesson: annotate function boundaries (params + returns) and let bodies infer.

## `unknown` vs `any` at the network edge

`any` disables type checking and propagates silently; `unknown` forces you to narrow before use. Data from the network is *untyped at runtime* no matter what the compiler thinks. Plane's `Partial<TIssue>` on `createIssue` (`issue.service.ts:32`) is a compile-time *intent*, not a runtime guarantee — the server re-validates (`apps/api/plane/app/serializers/issue.py:123-141`). The rethrown error (`error.response.data`, `issue.service.ts:36`) is effectively `any`; a stronger design types it as `unknown` and narrows (see Ticket 1).

Rule: treat inbound data as `unknown`, validate/parse it (the repo has `valibot` in overrides for exactly this), then flow the parsed type inward. Never cast network JSON straight to a trusted domain type.

## Generics and constraints

Generics parameterize over types while preserving relationships. The service layer uses them lightly; the richer generics live in `packages/types` and `packages/services`. Interview-relevant patterns to recognize:
- `Partial<T>` (all fields optional) — used for update payloads.
- `Record<K, V>` — the normalized maps in stores (`stateMap: Record<string, IState>`, `issue/root.store.ts:64`).
- `Pick`/`Omit` — narrowing DTOs from full models.
- Union literal types constraining a parameter (`TIssueServiceType`, a union; vs `EIssueServiceType`, a runtime enum — see `08-interview-prep/01` Q5).

## Narrowing

TypeScript narrows unions via `typeof`, `in`, discriminant properties, and truthiness. The store code narrows optionals constantly (`if (!groupedIssueIds) return undefined`, `base-issues.store.ts:312`). Interview signal: knowing that `if (x)` narrows out `null | undefined | 0 | ""` and when that over-narrows (a valid `0` or `""`).

## `satisfies`

`const config = {...} satisfies T` validates against `T` while keeping the narrow inferred type — better than `: T` for config/lookup tables where you want both checking and literal precision. Applies to arrays like the extension list (`apps/live/src/extensions/index.ts:13-19`) and route configs. (`08-interview-prep/01` Q11.)

## Cross-language contracts (the real risk)

The frontend's `@plane/types` and the backend's DRF serializers describe the *same JSON* but have **no compile-time link**. A serializer field rename ships without a TS error; only a runtime failure or a contract test catches it. Options the repo has partially in place:
- **OpenAPI**: drf-spectacular is wired behind a flag (`apps/api/plane/urls.py:25-38`) — a schema source of truth you could generate TS from.
- **Contract tests**: `apps/api/plane/tests/contract/` assert JSON shapes at the API boundary.

This is the highest-value contract lesson in the repo: types within one language are enforced; the cross-language contract is convention + tests. (`08-interview-prep/01` Q15.)

## Pitfall checklist

- Casting network JSON to a domain type (`as TIssue`) — a lie the compiler believes.
- `any`-typed catch values used as if structured.
- Enums where an `as const` union would avoid runtime bloat.
- Assuming `@plane/types` guarantees the API shape — it doesn't.
- Over-narrowing with truthiness on legitimately-falsy values.

## Interview angle

- "`any` vs `unknown` — when and why?" → network boundary example. (`08-interview-prep/01` Q10)
- "How do you keep frontend and backend types in sync?" → OpenAPI codegen vs contract tests; the repo's gap. (Q15)
- "`satisfies` vs annotation?" → config precision. (Q11)
- "Enum vs union type?" → runtime value vs compile-time constraint. (Q5)
