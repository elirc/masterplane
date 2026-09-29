# Security Surface

## Authentication

Primary app auth is Django session-based:

- Login calls `user_login()` in `apps/api/plane/authentication/utils/login.py`.
- Session middleware is `apps/api/plane/authentication/middleware/session.py`.
- Cookies: `session-id` and `admin-session-id`.
- Base app APIs use `BaseSessionAuthentication`.

Important detail: `BaseSessionAuthentication.enforce_csrf()` returns without enforcing CSRF for REST APIs. Django CSRF middleware exists, and form-style auth views pass CSRF tokens, but DRF app APIs intentionally bypass CSRF checks.

External API auth:

- `APIKeyAuthentication` in `apps/api/plane/api/middleware/api_authentication.py`.
- Header: `X-Api-Key`.
- Checks active token and expiry on `APIToken`.
- Updates `last_used`.

JWT usage found here is invite-token signing, not app access-token auth:

- Workspace invites: `apps/api/plane/app/views/workspace/invite.py`.
- Project invites: `apps/api/plane/app/views/project/invite.py`.
- Signed with `settings.SECRET_KEY` and `HS256`.

OAuth access/refresh tokens are stored on `Account` in `apps/api/plane/db/models/user.py`.

## Authorization

Authorization is mostly view-layer:

- Decorator: `allow_permission()` in `apps/api/plane/app/permissions/base.py`.
- Class permission: `ProjectEntityPermission` on `IssueRelationViewSet`.
- Role values: Admin `20`, Member `15`, Guest `5`.

Examples:

- `IssueViewSet.create()`: Admin/Member.
- `IssueViewSet.partial_update()`: Admin/Member with creator bypass.
- `StateViewSet.destroy()`: Admin.
- Asset endpoints vary between workspace and project-level checks.

ORM-level authorization is not the primary boundary.

## Sanitization

HTML:

- `validate_html_content()` in `apps/api/plane/utils/content_validator.py` uses `nh3.clean`.
- Allows editor-specific tags/attributes and logs stripped removals.
- Used in issue, project, workspace, page, draft, sticky, and Space serializers.

Files/CSV/URLs:

- `sanitize_filename()` for asset names.
- `sanitize_csv_row()` for exporter/analytics CSV output.
- `Webhook.url` validators allow HTTP/HTTPS and reject literal `localhost` and `127.0.0.1`.

Treat webhook SSRF as a deeper review area: literal hostname checks are not complete private-network protection.

## File Uploads

Patterns:

- Legacy direct multipart: `IssueAttachmentEndpoint`.
- Presigned flow: `IssueAttachmentV2Endpoint`, `UserAssetsV2Endpoint`, `WorkspaceFileAssetEndpoint`, `ProjectAssetEndpoint`.

Boundaries:

- `FILE_SIZE_LIMIT` feeds Django and Caddy.
- `RequestBodySizeLimitMiddleware` returns `413`.
- `ATTACHMENT_MIME_TYPES` is broad.
- Avatar/cover endpoints restrict to image types.
- Asset rows are created before upload and patched to `is_uploaded=True`.
- Download endpoints generate presigned redirects.

## Config Smells

Factual findings:

- `ALLOWED_HOSTS` defaults to `"*"`.
- Empty `CORS_ALLOWED_ORIGINS` enables `CORS_ALLOW_ALL_ORIGINS`.
- Default S3 credentials in settings are `"access-key"` and `"secret-key"` if env vars are absent.
- `.env.example` includes local defaults such as `POSTGRES_PASSWORD="plane"`.
- Live shared-secret middleware has `// TODO - Move to hmac`.
- `SESSION_COOKIE_HTTPONLY` and `CSRF_COOKIE_HTTPONLY` are true.
- Cookie `Secure` flags depend on configured origins.

No hardcoded production secret was identified in this pass, but permissive self-host/local defaults are present.

## Review First

- DRF CSRF bypass with session cookies and CORS.
- Live shared secret; move to HMAC/signed service auth.
- API token storage; consider hashing if plaintext.
- Webhook SSRF protection.
- OAuth token storage/encryption expectations.
