# ClaimDesk — Repository Instructions

## Project

ClaimDesk is a portfolio full-stack insurance claims-management application using fictional data only. Do not copy proprietary software, branding, workflows, or real customer data.

Technology:

- Frontend: React, TypeScript, Vite, Vitest.
- Backend: Python, FastAPI, SQLModel, Pydantic.
- Database: SQLite with Alembic.
- Tests: Pytest and Vitest/React Testing Library.

## Current status

M001-M008 are complete:

- M001-M004.1: foundation, database, REST APIs, frontend, and frontend quality.
- M005: claim transitions and history.
- M006: approved amounts and immutable reimbursements.
- M007: authentication, server-side sessions, CSRF, roles, user management, forced password change, and protected frontend routes.
- M008: Docker, Render/Neon deployment configuration, PostgreSQL portability, same-origin frontend serving, readiness, and deployment tooling.
- M009.2: public read-only guest access, dedicated demo account, synthetic demo seeding, and screenshot automation.

## Working rules

1. Inspect existing source, migrations, and documentation before changing code.
2. Preserve established architecture and make focused changes.
3. Keep HTTP concerns thin; put database operations and business rules in services.
4. Use Python type hints and TypeScript types; avoid `Any`.
5. Validate all incoming API data and return non-sensitive HTTP errors.
6. Add or update tests for changed behavior.
7. Update documentation for setup, API, security, or user-facing changes.
8. Never commit secrets, `.env` files, database files, virtual environments, or credentials.
9. Do not migrate the actual developer database automatically.
10. Do not claim tests passed unless they were actually run.

## Authentication conventions

- Use opaque random session tokens delivered through HTTP-only cookies.
- Store only SHA-256 hashes of session tokens.
- Use `pwdlib[argon2]` Argon2id-compatible password hashing.
- Never store or log plaintext passwords, raw session tokens, or CSRF tokens.
- Sessions expire after eight hours and are revocable.
- Public demo sessions expire after 30 minutes.
- Password changes and account deactivation revoke relevant sessions.
- Login validates trusted origins.
- Unsafe authenticated requests require `X-CSRF-Token`.
- Use constant-time CSRF comparison.
- Cookies are HTTP-only, SameSite=Lax, path `/`, and Secure in production.
- Do not use browser storage for credentials.

## Authorization conventions

- Centralize role definitions and permission dependencies.
- Apply authentication to every business endpoint.
- Keep `GET /health` public.
- Use `require_business_user`, role dependencies, and CSRF dependencies consistently.
- Return 401 for missing/invalid auth, 403 for permission/password-change failures.
- Frontend visibility is never an authorization boundary.
- Mandatory password change permits only auth `me`, `csrf`, `change-password`, and `logout`.

Roles:

- `admin`: all operations and user management.
- `claims_handler`: policyholder/policy/claim management.
- `finance`: reimbursement creation.
- `read_only`: read-only access.

## Guest access conventions

- `CLAIM_DESK_DEMO_ACCESS_ENABLED` defaults to `false`.
- Guest access uses the dedicated `demo-visitor@claimdesk.invalid` account and
  the existing `read_only` role.
- The demo account has no known or published password and must never be used by
  the normal login endpoint.
- Demo-session creation validates trusted origins and uses a separate rate limiter.
- Only fictional business records may exist in the public demonstration database.
- Remote seeding uses hidden input, verifies the PostgreSQL schema head, rejects
  unrelated/conflicting records, and writes in one transaction.

## Database and migration conventions

- Use Alembic for schema changes.
- Never rely on runtime `create_all()` for application upgrades.
- Preserve existing records and revision history.
- Use isolated temporary databases for migration tests.
- Use Decimal and fixed-precision columns for money.
- Keep reimbursement records immutable.
- PostgreSQL is the hosted database; SQLite remains the local/test database.
- Alembic migrations must work from the M005 baseline through current head on both SQLite and PostgreSQL.
- Historical revision IDs must not be rewritten.
- Use Psycopg 3 and preserve Neon connection-string parameters.
- Never log database URLs or credentials.

## Deployment conventions

- Build React and FastAPI into one Docker image.
- Serve the React build through FastAPI from the same origin.
- Run migrations before Uvicorn in the production startup command.
- Never run migrations from FastAPI lifespan.
- Production requires `DATABASE_URL` and must not silently fall back to SQLite.
- Production requires HTTPS trusted origins and Secure cookies.
- Use `__Host-claim_desk_session` as the production cookie name.
- Bind Uvicorn to `0.0.0.0:$PORT`; do not hardcode a production port.
- Keep frontend assets in the image and exclude SQLite files, `.env` files, virtual environments, and `node_modules`.
- Use dashboard-managed secrets for Neon and production origin values.
- Do not deploy an actual database or create a live service without owner authorization.

## Frontend conventions

- Keep app routing/state in `frontend/src/App.tsx`.
- Keep auth context in `frontend/src/auth/`.
- Keep login/password-change pages in `frontend/src/features/auth/`.
- Keep API communication in `frontend/src/services/api.ts`.
- Use `credentials: "include"` and attach CSRF headers centrally.
- Keep role-aware navigation/actions in the app shell and feature components.

## Required checks

Backend:

- `python -m pytest backend/tests`
- `python -m ruff check backend`
- `python -m ruff format --check backend`
- `python -m compileall -q backend/app backend/main.py backend/scripts`

Frontend:

- `npm run lint`
- `npm run test:run`
- `npx tsc -b`
- `npm run build`

Also run `git diff --check` and review staged files/secrets before commit.
