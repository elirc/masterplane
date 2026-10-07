# Security Checklist

Each risk mapped to real Plane code, then a pre-merge checklist. Confirmed behaviors are cited; suspicions are labeled **investigate**.

## Authorization & IDOR

- **Tenant-scoped lookups**: object queries filter workspace+project from the URL (`apps/api/plane/app/views/issue/base.py:485-490`). This is the primary IDOR defense — an id alone can't cross tenants.
- **Role gating**: `@allow_permission` decorator (`permissions/base.py:19-88`). Note the **workspace-admin fallback** (`base.py:64-78`) and **creator override** (`base.py:24-38`) as privilege paths — audit them when adding sensitive actions.
- **Row-level authz in queries**: guests see only their own issues (`base.py:299-310`) — must be applied to *every* derived queryset, including totals.
- Check: does every new endpoint scope by tenant? Is the second (query) authz layer present where guests are allowed?

## Input validation & XSS

- **HTML sanitization at the serializer**: `validate_html_content` on `description_html` (`serializers/issue.py:134-141`). This is the XSS boundary — rich text is sanitized server-side before storage. The client may render it (`dangerouslySetInnerHTML`) *because* the server sanitized.
- **Filename sanitization**: `sanitize_filename` / `path_validator` on uploads (`db/models/issue.py:20`).
- Check: is user-supplied HTML sanitized server-side? Never trust the client's typed payload.

## SSRF (webhooks, uploads, any user URL)

- **Send-time URL validation**: `validate_url(webhook.url, allowed_ips=settings.WEBHOOK_ALLOWED_IPS)` immediately before POST (`webhook_task.py:329-330`) — defeats DNS rebinding by re-checking at send.
- **investigate**: `requests.post` (`webhook_task.py:333`) doesn't set `allow_redirects=False`; a 302 to an internal host could bypass the check. (Ticket 4.)
- Check: are user-supplied URLs validated at *use* time? Are redirects controlled?

## CSRF

- **CSRF is intentionally disabled for the REST API** (`authentication/session.py:8-11`). This is safe *only* because: `SESSION_COOKIE_HTTPONLY=True` (`common.py:332`), credentialed CORS with an explicit allowlist (`common.py:136-148`), and `CSRF_TRUSTED_ORIGINS` set (`common.py:346`). Nobody has to set `CORS_ALLOW_ALL_ORIGINS=True` by hand. It is the automatic fallback whenever the `CORS_ALLOWED_ORIGINS` env var is empty (`common.py:138-145`), and `CORS_ALLOW_CREDENTIALS=True` is unconditional (`:137`). In that case the allowlist argument above no longer holds. `CSRF_TRUSTED_ORIGINS` is then also empty (`:346`), and `SESSION_COOKIE_SAMESITE` is never set, so the cookie falls back to Django's default (`Lax`). Lax is the only CSRF protection left. Note too that `CsrfViewMiddleware` *is* installed (`common.py:86`). CSRF is switched off only for DRF requests authenticated through `BaseSessionAuthentication.enforce_csrf`.
- Check: is the CORS allowlist explicit in production? Never `ALLOW_ALL_ORIGINS` + credentials.

## Injection

- The ORM parameterizes queries — no string-built SQL in the paths reviewed. Outside migrations and tests, `cursor.execute` appears in exactly three places, all parameterized: the advisory lock (`db/models/issue.py:215`, `[lock_key]`), the same lock in the `fix_duplicate_sequences` management command (L66), and a recursive-CTE page archive/unarchive (`app/views/page/base.py:59-72`, `[page_id, archived_at]`). No `.raw()`/`.extra()`/`RawSQL` was found (grep, 2026-10-06).
- Check: any `.raw()` / `.extra()` / f-string SQL? None found in reviewed code; audit new ones.

## Secrets & config

- Cookie flags: `SESSION_COOKIE_SECURE`/`CSRF_COOKIE_SECURE` gated on `secure_origins` (`common.py:331, 344`), `HTTPONLY=True`. Session age configurable.
- Secrets via env (`SECRET_KEY`, DB/Redis/S3 creds); `.env` templates from `setup.sh`.
- Check: no secrets committed; secure cookie flags on in production (HTTPS).

## Rate limiting

- Auth throttles: 30/min (`rate_limit.py:16-18`), email verification 3/hour. External API: `ApiKeyRateThrottle`/`ServiceTokenRateThrottle` (`api/views/base.py:62-75`).
- Check: are new sensitive endpoints (auth, invites, exports) throttled?

## Uploads

- Two-phase presigned direct-to-storage (`views/asset/`); size/type must be enforced in the **presigned policy**, not a view, because bytes never hit Django. Orphan cleanup via `file_asset_task.py`.
- Check: is upload size/type enforced at the storage policy? Is the confirm step authorized to the same user?

## Webhooks (as a receiver-trust surface)

- HMAC-SHA256 signing (`webhook_task.py:314-322`) lets receivers verify authenticity. **investigate**: no timestamp in the signed body → no replay protection.
- Check: signed payloads; consider replay windows.

## Cookies & sessions

- HTTPOnly (no JS access), SameSite (via Django defaults + config), Secure in production. Admin uses a separate cookie (`ADMIN_SESSION_COOKIE_NAME`, `common.py:340`).

## Dependency risk

- pnpm `overrides` pin security-sensitive transitive deps (path-to-regexp, qs, nanoid, follow-redirects, etc.) repo-wide — supply-chain hardening.
- Check: are new deps necessary, pinned, and free of known CVEs?

---

## Pre-merge security checklist

Before approving a PR that touches an endpoint or a data path:

- [ ] Object lookups are scoped to the authorized workspace/project (no bare `pk` lookups).
- [ ] If guests are allowed, the row-level filter is applied to the list **and** its counts.
- [ ] The workspace-admin fallback / creator override don't grant more than intended here.
- [ ] User-supplied HTML is sanitized server-side; rendering trusts only sanitized content.
- [ ] User-supplied URLs are validated at send/use time; redirects controlled.
- [ ] No `ALLOW_ALL_ORIGINS` + credentials; CORS allowlist explicit.
- [ ] No string-built SQL; ORM or parameterized only.
- [ ] Sensitive endpoints are rate-limited.
- [ ] Upload size/type enforced at the storage policy; confirm step authorized.
- [ ] Public (space) endpoints use a minimal serializer and are gated on a published board.
- [ ] New dependencies are pinned and CVE-checked.

## Interview angle

- "Session-cookie REST API with CSRF off — is that safe?" → yes under SameSite + credentialed-CORS allowlist; dangerous with `ALLOW_ALL_ORIGINS`.
- "How do you prevent SSRF on user webhooks?" → allowlist validation at send time (rebinding defense) + redirect control.
- "What's your IDOR defense?" → tenant-scoped lookups, not just role checks.
