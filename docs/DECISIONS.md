# ClaimDesk Technical Decisions

## D001-D027

Earlier decisions remain accepted, including React/TypeScript/Vite, Python/FastAPI, SQLModel, SQLite, synthetic data, Decimal money, Alembic migrations, central claim transitions, immutable reimbursements, and explicit legacy reconciliation.

## D028 — Use server-side sessions

**Status:** Accepted

Use opaque cryptographically random session tokens in HTTP-only cookies with server-side `UserSession` records. Store only SHA-256 token hashes.

This avoids browser-stored JWT credentials and makes immediate revocation possible. It also keeps session state on the server and supports inactivity/deactivation checks.

## D029 — Use Argon2id password hashing

**Status:** Accepted

Use `pwdlib[argon2]` recommended Argon2id-compatible hashing. Password hashes are never returned or logged.

## D030 — Disable public registration

**Status:** Accepted

The initial administrator is provisioned by a command-line script. Other accounts are created by authenticated administrators.

Public registration would increase account-enumeration, abuse, and initial-trust risks without a defined invitation or verification workflow.

## D031 — Require session-bound CSRF protection

**Status:** Accepted

Unsafe authenticated requests require `X-CSRF-Token`, compared in constant time with the active session token. Login validates trusted browser origins.

SameSite=Lax is retained as defense-in-depth, but it is not sufficient by itself for all CSRF scenarios.

## D032 — Centralize roles and permission dependencies

**Status:** Accepted

The backend defines roles once and applies reusable dependencies. Frontend visibility is not an authorization boundary.

## D033 — Never store plaintext passwords or raw session tokens

**Status:** Accepted

Passwords are Argon2id hashes. Session tokens are opaque random values represented in the database only by SHA-256 hashes. CSRF tokens are server-side session data.

## D034 — Use an eight-hour absolute session lifetime

**Status:** Accepted

Sessions expire eight hours after creation. M007 does not refresh sessions. Password changes and account deactivation revoke sessions.

## D035 — Keep login rate limiting process-local for M007

**Status:** Accepted

The initial limiter is process-local and documented as unsuitable for multi-instance deployments. Shared rate-limit storage is an operational follow-up.

## D036 — Do not claim production security from M007

**Status:** Accepted

M007 implements application-level authentication and authorization. HTTPS, production secrets, monitoring, backups, shared rate limiting, and deployment review remain operational requirements.
