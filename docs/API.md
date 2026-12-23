# ClaimDesk API

## Base URLs

- Local API: `http://localhost:8000`
- Swagger UI: `http://localhost:8000/docs`
- OpenAPI schema: `http://localhost:8000/openapi.json`

The API uses JSON. The local frontend is `http://localhost:5173`.

## Authentication and security

`GET /health` is public. Every other endpoint requires an active server-side session cookie. The cookie is HTTP-only, SameSite=Lax, path `/`, and has an eight-hour absolute lifetime. Production requires Secure cookies; local HTTP development explicitly sets `CLAIM_DESK_COOKIE_SECURE=false`.

Login validates the browser `Origin` header against `CLAIM_DESK_TRUSTED_ORIGINS`. CORS uses explicit origins, credentials, restricted methods, and restricted headers.

Authenticated state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`) require `X-CSRF-Token`. Obtain the token with `GET /api/v1/auth/csrf`. SameSite cookies are useful but do not replace session-bound CSRF validation.

Authentication errors:

- `401` with `UNAUTHENTICATED` or `INVALID_CREDENTIALS`.
- `403` with `PASSWORD_CHANGE_REQUIRED` when a mandatory password change is pending.
- `403` with `FORBIDDEN` for a role that lacks permission.
- `403` with `CSRF_INVALID` for missing or invalid CSRF tokens.
- `403` with `ORIGIN_NOT_ALLOWED` for an untrusted login origin.
- `429` with `LOGIN_RATE_LIMITED`.

The login rate limiter is process-local. Multi-instance deployments require shared rate-limit storage.

Demo-session creation uses a separate process-local limiter. It validates the
trusted `Origin` header and uses the normal HTTP-only session cookie.

## Authentication endpoints

### `POST /api/v1/auth/login`

Request:

```json
{"email":"admin@example.test","password":"a-long-fictional-password"}
```

Returns safe user information and sets the HTTP-only session cookie. Tokens are never included in JSON.

### `GET /api/v1/auth/demo-status`

Public response:

```json
{"enabled":true}
```

The value reflects `CLAIM_DESK_DEMO_ACCESS_ENABLED`. The frontend hides
**Explore Demo** while the value is `false`.

### `POST /api/v1/auth/demo`

Creates a server-side session for the dedicated
`demo-visitor@claimdesk.invalid` account. The account is always assigned the
`read_only` role and the session expires after 30 minutes. The endpoint does not
accept credentials.

When demo access is disabled or the dedicated account is unavailable, it returns
the generic `503 DEMO_UNAVAILABLE` response. Excess demo-session attempts return
`429 DEMO_RATE_LIMITED`. The endpoint validates trusted origins before creating a
session.

### `POST /api/v1/auth/logout`

Requires CSRF. Revokes the current session and clears the cookie.

### `GET /api/v1/auth/me`

Returns the current safe user record, including `must_change_password`.

### `GET /api/v1/auth/csrf`

Returns `{ "csrf_token": "..." }` for the current session.

### `POST /api/v1/auth/change-password`

Requires CSRF. Request:

```json
{
  "current_password": "existing-long-password",
  "new_password": "new-long-passphrase",
  "confirm_password": "new-long-passphrase"
}
```

`current_password` is optional only when `must_change_password=true`. The new password is 15-128 characters. On success, every session for the user is revoked and the cookie is cleared.

## User management

All user-management endpoints require the `admin` role.

### `POST /api/v1/users`

Requires CSRF. Creates a user with `must_change_password=true`.

```json
{
  "email":"handler@example.test",
  "full_name":"Example Handler",
  "temporary_password":"a-long-temporary-passphrase",
  "role":"claims_handler"
}
```

Roles: `admin`, `claims_handler`, `finance`, `read_only`.

### `GET /api/v1/users`

Paginated safe account records.

### `GET /api/v1/users/{user_id}`

Returns one safe account record.

### `PATCH /api/v1/users/{user_id}`

Requires CSRF. Supports `full_name`, `role`, and `is_active`. Email cannot be changed.

The API prevents self-deactivation, self-demotion, and changing the last active administrator.

## Permission matrix

| Operation | admin | claims_handler | finance | read_only |
|---|---:|---:|---:|---:|
| Read policyholders/policies/claims/reimbursements | Yes | Yes | Yes | Yes |
| Create policyholders/policies/claims | Yes | Yes | No | No |
| Edit claim fields and transitions | Yes | Yes | No | No |
| Record reimbursements | Yes | No | Yes | No |
| Manage users | Yes | No | No | No |

When `must_change_password=true`, only auth `me`, `csrf`, `change-password`, and `logout` are allowed.

## Business endpoints

All business endpoints require authentication. Unsafe operations require CSRF.

### Policyholders

- `POST /api/v1/policyholders` — create; admin or claims_handler.
- `GET /api/v1/policyholders` — list with `offset` and `limit`.
- `GET /api/v1/policyholders/{policyholder_id}` — retrieve.

Create request:

```json
{"full_name":"Taylor Example","email":"taylor@example.test","phone":"555-0100"}
```

### Policies

- `POST /api/v1/policies` — create; admin or claims_handler.
- `GET /api/v1/policies` — list with pagination and optional `policyholder_id`.
- `GET /api/v1/policies/{policy_id}` — retrieve.

Create request:

```json
{
  "policyholder_id":1,
  "policy_number":"POL-100",
  "policy_type":"home",
  "coverage_limit":"250000.00"
}
```

### Claims

- `POST /api/v1/claims` — create; admin or claims_handler.
- `GET /api/v1/claims` — list; optional `policy_id` and `status`.
- `GET /api/v1/claims/{claim_id}` — retrieve.
- `PATCH /api/v1/claims/{claim_id}` — edit incident date/claimed amount; admin or claims_handler.
- `POST /api/v1/claims/{claim_id}/transitions` — status transition; admin or claims_handler.
- `GET /api/v1/claims/{claim_id}/history` — paginated status history.

Create request:

```json
{
  "policy_id":1,
  "claim_number":"CLM-100",
  "incident_date":"2025-06-15",
  "claimed_amount":"1250.00"
}
```

Status transitions are centrally enforced. Approval requires `approved_amount`. An approved claim can close only after full reimbursement.

### Reimbursements

- `POST /api/v1/claims/{claim_id}/reimbursements` — record payment; admin or finance.
- `GET /api/v1/claims/{claim_id}/reimbursements` — list claim payments.
- `GET /api/v1/claims/{claim_id}/reimbursement-summary` — claim financial summary.
- `GET /api/v1/reimbursements` — list all payments.
- `GET /api/v1/reimbursements/summary` — aggregate totals.

Create request:

```json
{
  "amount":"500.00",
  "payment_date":"2026-12-22",
  "payment_reference":"PAY-2026-001"
}
```

Reimbursement records are immutable. The backend prevents overpayments and serializes SQLite writes.

## Pagination and errors

List endpoints accept `offset` (default 0) and `limit` (default 20, maximum 100). Responses contain `items`, `total`, `offset`, and `limit`.

Standard errors:

- `404` for missing records.
- `409` for unique conflicts or forbidden business transitions.
- `422` for malformed/invalid request data.
- `401`/`403` for authentication and authorization.

## System

### `GET /health`

Public response:

```json
{"status":"ok"}
```
