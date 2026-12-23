# ClaimDesk Architecture

## Purpose and status

ClaimDesk is a portfolio full-stack claims-management application using fictional data only. M001-M010 are implemented.

- Frontend: React, TypeScript, Vite, Vitest.
- Backend: Python, FastAPI, SQLModel, Pydantic.
- Database: SQLite locally; PostgreSQL on hosted deployments; Alembic migrations.
- Authentication: opaque server-side sessions and HTTP-only cookies.
- Authorization: centralized role dependencies.

## Architecture diagram

```mermaid
flowchart LR
    Browser["Browser<br/>React + TypeScript"]
    FastAPI["FastAPI backend"]
    SQLModel["SQLModel"]
    DB[("PostgreSQL in production<br/>SQLite locally and in tests")]
    Alembic["Alembic migrations"]
    Auth["Opaque sessions<br/>HTTP-only cookies"]
    CSRF["Session-bound CSRF"]
    RBAC["Role-based authorization"]
    GitHub["GitHub repository"]
    Actions["GitHub Actions CI"]
    Render["Render Web Service"]
    Neon["Neon PostgreSQL"]

    Browser -->|"HTTPS, same-origin /api/v1/*"| FastAPI
    Browser -->|"Static React build"| FastAPI
    FastAPI --> SQLModel
    SQLModel --> DB
    Alembic --> DB
    FastAPI --> Auth
    FastAPI --> CSRF
    FastAPI --> RBAC
    GitHub --> Actions
    Actions -->|"CI-gated deploy"| Render
    GitHub -->|"main branch"| Render
    Render -->|"Docker image with React + FastAPI"| FastAPI
    Render -->|"Runtime database URL"| Neon
```

The browser uses relative API paths in production. The Docker image contains the
compiled React build and FastAPI, so the browser reaches both through the same HTTPS
origin.

## Component boundaries

### Frontend

- `frontend/src/App.tsx`: app routing and protected application flow.
- `frontend/src/auth/`: authentication context and hook.
- `frontend/src/features/auth/`: login and mandatory password change.
- `frontend/src/features/users/`: administrator user management.
- `frontend/src/layouts/`: navigation shell and current-user display.
- `frontend/src/features/`: dashboard and business feature pages.
- `frontend/src/services/api.ts`: credentialed HTTP client, CSRF header attachment, and API types.
- `frontend/src/i18n.ts` and `frontend/src/locales/`: English, Arabic, and Croatian resources with English fallback.
- `frontend/src/theme/`: persisted light/dark/system theme context and system-preference listener.
- `frontend/src/components/ui/PreferenceSelectors.tsx`: shared theme/language controls.

The frontend does not store credentials or session tokens in browser storage. It restores the current user through `/auth/me`, obtains the session CSRF token, and clears auth state on 401 responses.

Theme preference is persisted in `localStorage` under `claim-desk-theme`. The
early HTML boot script applies the resolved theme before React renders, avoiding
an initial light/dark flash. Language preference is persisted under
`claim-desk-language`; changing it updates the document `lang` and `dir`
attributes immediately. Arabic uses RTL layout and Croatian/English remain LTR.
Business values stay unchanged; locale-aware formatting is presentation-only.

The login page checks `/auth/demo-status`. When enabled, **Explore Demo** creates
a guest session through `/auth/demo`, then the normal authentication context
retrieves `/auth/me` and `/auth/csrf`. The guest banner identifies demonstration
mode and read-only access.

### Backend

- `backend/main.py`: FastAPI app, explicit CORS, routers.
- `backend/app/api/v1/`: HTTP routes.
- `backend/app/api/dependencies.py`: current session/user, CSRF, role, and password-change dependencies.
- `backend/app/schemas/`: Pydantic input/output schemas.
- `backend/app/services/`: authentication, user, claims, policy, and reimbursement business logic.
- `backend/app/security.py`: Argon2id hashing, token generation/hash, constant-time CSRF comparison, process-local login limiting.
- `backend/app/config.py`: environment configuration.
- `backend/app/models/`: SQLModel tables.
- `backend/app/database.py`: engine and session injection.
- `backend/alembic/`: versioned schema migrations.

Route handlers remain thin. Business rules and database operations stay in services.

## Authentication flow

1. The browser posts email/password to `/api/v1/auth/login`.
2. The backend validates the `Origin` header against trusted origins.
3. The login limiter records attempts by normalized email and client IP.
4. The backend verifies the Argon2id hash and active account status.
5. A cryptographically random session token and CSRF token are generated.
6. Only SHA-256(session token) is stored. The raw session token is returned only through an HTTP-only cookie.
7. The CSRF token is stored server-side and returned by `/api/v1/auth/csrf`.
8. Unsafe requests send `X-CSRF-Token`; the backend compares it in constant time with the active session.

The session is valid for eight hours. Revoked sessions and inactive users are rejected. Password changes revoke all sessions. User deactivation revokes that user's sessions.

SameSite=Lax cookies reduce cross-site request behavior but do not replace CSRF validation. The backend therefore validates both session-bound CSRF tokens and login origins.

### Public demo flow

1. The frontend reads `GET /api/v1/auth/demo-status`.
2. When enabled, `POST /api/v1/auth/demo` validates the trusted origin and a
   separate process-local rate limiter.
3. The backend verifies the dedicated `demo-visitor@claimdesk.invalid` account,
   including active status, `read_only` role, and `must_change_password=false`.
4. The existing session infrastructure creates an opaque token, stores only its
   SHA-256 hash, and creates a session-bound CSRF token.
5. The demo session expires after 30 minutes. Regular login sessions remain
   eight-hour sessions.

The normal login endpoint rejects the dedicated demo email. Only the demo endpoint
may create sessions for that account.

## Authorization flow

Every business router depends on `require_business_user`. Role-specific dependencies apply the permission matrix:

- `admin`: all operations.
- `claims_handler`: policyholder/policy/claim create and claim edit/transitions.
- `finance`: reimbursement creation.
- `read_only`: read-only access.

The frontend hides unavailable controls, but the backend independently enforces every restriction. When `must_change_password=true`, business dependencies return `403 PASSWORD_CHANGE_REQUIRED`; only auth `me`, `csrf`, `change-password`, and `logout` remain available.

## Database and migrations

SQLite foreign keys are enabled per connection. Alembic owns schema changes. FastAPI startup does not create or upgrade tables.

The M007 migration creates `user` and `user_session` from the M006 head. Migration tests use isolated databases. The actual `backend/claim_desk.db` is not migrated automatically.

## Operational security limitations

M007 is a first-party application security milestone, not a claim of production readiness. Remaining operational work includes:

- Use HTTPS and a production secret/configuration manager.
- Use shared rate-limit storage for multiple application instances.
- Add centralized audit/security logging and monitoring.
- Configure backups, restore testing, and incident response.
- Review reverse-proxy headers and deployment-specific cookie behavior.
- Add stronger account lockout/recovery workflows only when required.

## M008 production architecture

The Docker build has two stages:

1. Node.js 22 builds the Vite frontend.
2. Python 3.11 installs backend requirements, copies the backend, and copies the compiled frontend to `backend/static`.

The runtime container is non-root. It runs `backend/scripts/start_production.py`, which validates production configuration, executes `alembic upgrade head`, and then starts Uvicorn on `0.0.0.0:$PORT`.

FastAPI serves static frontend files and `index.html` from the same origin as `/api/v1/*`. API routes take precedence, and missing API paths are not redirected to the React application. The frontend uses relative API paths in production and the local Vite API URL only in development.

Hosted PostgreSQL uses Psycopg 3. `DATABASE_URL` accepts the Neon pooled `postgresql://` or `postgres://` URL for runtime traffic and normalizes the SQLAlchemy driver while preserving query parameters. `MIGRATION_DATABASE_URL` accepts the direct, non-pooled Neon URL and takes precedence for Alembic. SQLite remains the local default. Production fails if either PostgreSQL variable is missing or invalid.

`GET /health` remains a basic liveness check. `GET /ready` queries the database and compares `alembic_version` with the application head. It returns 503 without exposing credentials or exception details.

Production uses exact trusted hostnames derived from trusted origins, secure `__Host-` cookies, trusted-origin validation, CSRF protection, and security headers. Render's proxy headers are accepted by the production startup command; trusted hosts prevent an unapproved Host header.

## Public demonstration data

The public database is a single-tenant read-only guest dataset. It contains
fictional policyholders, policies, claims, status histories, and reimbursements
only. The remote seeder rejects unrelated business records and conflicting demo
records before committing. It preserves existing administrator and user accounts.
All guest visitors share the same synthetic records and cannot modify them.
