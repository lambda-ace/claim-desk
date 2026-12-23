# ClaimDesk deployment guide

This guide prepares a public portfolio deployment on Render and Neon. It does not create provider accounts or deploy a service without owner authorization.

## Architecture

- Render Web Service, Docker runtime, Free plan.
- One container containing the React build and FastAPI.
- FastAPI serves the frontend and API from the same HTTPS origin.
- Neon PostgreSQL Free database, accessed through Psycopg 3.
- Alembic runs before Uvicorn.
- No Render PostgreSQL database is provisioned.

The verified public URL is https://claimdesk-rq49.onrender.com/.

## 1. Prepare GitHub

1. Confirm `main` contains the intended reviewed commit and is clean.
2. Push the reviewed commit to `origin/main`.
3. Confirm GitHub Actions CI passes.
4. Render's Blueprint should deploy from `main`.
5. Render waits for the repository's CI checks to pass before deploying.

Do not force-push, rebase, reset, or overwrite existing work.

## 2. Create a Neon project

1. Sign in to Neon.
2. Create a project for ClaimDesk.
3. Create a separate database for this portfolio deployment.
4. Copy the pooled PostgreSQL connection string for runtime traffic.
5. Copy the direct, non-pooled PostgreSQL connection string for migrations.
6. Confirm both use encrypted TLS (`sslmode=require` or Neon's provided TLS settings).
7. Keep both connection strings out of Git and frontend files.

Neon Free is a portfolio/demo datastore, not a production financial datastore. It has storage, compute, and availability limits. The database may suspend or scale to zero according to the current Neon plan.

## 3. Configure Render

1. In Render, create a Blueprint from the repository and select `render.yaml`.
2. Use the root `Dockerfile`.
3. Keep the Web Service plan as Free and region Frankfurt where available.
4. In the Render dashboard, set `DATABASE_URL` to the Neon pooled connection string.
5. Set `MIGRATION_DATABASE_URL` to the Neon direct, non-pooled connection string.
6. Set `CLAIM_DESK_TRUSTED_ORIGINS` to the exact deployed HTTPS origin, for example `https://claimdesk-rq49.onrender.com`.
7. Keep `CLAIM_DESK_ENVIRONMENT=production`.
8. Keep `CLAIM_DESK_COOKIE_NAME=__Host-claim_desk_session`.
9. Keep `CLAIM_DESK_COOKIE_SECURE=true`.
10. Do not set a `PORT` value in Render; Render injects it.

The Blueprint does not contain credentials. `sync:false` values must be entered in the dashboard.

## 4. Deploy and verify

Render builds the frontend and backend in the Docker image. Startup:

1. Validates production configuration.
2. Executes `alembic upgrade head` using `MIGRATION_DATABASE_URL`.
3. Stops if migration fails.
4. Starts Uvicorn on `0.0.0.0:$PORT`.

The container invokes the startup script as `python -m scripts.start_production`
from `/app/backend`, so the script can import the `app` package from the same
working directory.

After deployment, verify:

- `GET /health` returns 200.
- `GET /ready` returns 200 and confirms the database revision.
- `/docs` and `/openapi.json` remain available.
- Frontend refreshes work on React routes.
- Missing `/api/v1/*` paths return 404 instead of the React app.
- Login sets a Secure, HttpOnly, SameSite=Lax `__Host-claim_desk_session` cookie.
- Unsafe requests require `X-CSRF-Token`.

Do not claim a live deployment until these checks have been performed.

## 5. Provision the initial administrator

Run from `backend/` on a trusted local machine:

```powershell
python scripts/bootstrap_admin.py --remote
```

The command prompts for the Neon connection string with hidden input. It does not accept the connection string as a command-line argument, print it, log it, or save it. It verifies that the schema is at `m008_claim_status_enum`, prompts for administrator details and a hidden password, confirms the password, and refuses to create an account when an active administrator exists.

The account is forced to change its password on first login.

## 6. Create the dedicated demo account

The public demo flow uses the dedicated `demo-visitor@claimdesk.invalid`
account. It has the existing `read_only` role, no published password, and
`must_change_password=false`. Never use this account through the normal login
endpoint.

Create it through the approved user-management process, then verify that the
account is active and that `CLAIM_DESK_DEMO_ACCESS_ENABLED=true` is set only
after the hosted schema and synthetic records have been verified.

## 7. Seed demo data

Demo seeding is explicitly opt-in and does not run on application startup.

From `backend/`, use the hidden-input remote mode:

```powershell
python scripts/seed_demo_data.py --remote --confirm
```

The script prompts for the Neon database URL with hidden input, verifies the
PostgreSQL schema head, rejects unrelated or conflicting records, and writes
synthetic records in one transaction. Running it again does not duplicate records.

Do not seed from the developer's local SQLite database. Do not use real personal information.

## 8. Environment variables

| Variable | Development default | Production requirement |
|---|---|---|
| `DATABASE_URL` | Local SQLite path | Neon pooled PostgreSQL URL |
| `MIGRATION_DATABASE_URL` | Not required | Neon direct, non-pooled PostgreSQL URL |
| `CLAIM_DESK_ENVIRONMENT` | `development` | `production` |
| `CLAIM_DESK_TRUSTED_ORIGINS` | `http://localhost:5173` | Exact deployed HTTPS origin |
| `CLAIM_DESK_COOKIE_NAME` | `claim_desk_session` | `__Host-claim_desk_session` |
| `CLAIM_DESK_COOKIE_SECURE` | `false` | `true` |
| `CLAIM_DESK_SESSION_LIFETIME_SECONDS` | `28800` | 28800 or approved override |
| `CLAIM_DESK_DEMO_ACCESS_ENABLED` | `false` | `true` only after demo verification |
| `CLAIM_DESK_LOGIN_RATE_LIMIT_MAX` | `5` | 5 or approved override |
| `CLAIM_DESK_LOGIN_RATE_LIMIT_WINDOW_SECONDS` | `900` | 900 or approved override |

Production requires both database variables and must not silently fall back to SQLite. `DATABASE_URL` remains the application's runtime connection; `MIGRATION_DATABASE_URL` is used only by Alembic.

## 9. Multi-instance and free-tier limitations

The initial free deployment uses one Web Service instance. One instance avoids concurrent migration execution.

For a later paid multi-instance deployment:

- Use a dedicated migration/release step.
- Run migrations once before starting new application instances.
- Use shared rate-limit storage.
- Add database backup/restore testing and monitoring.

The free tier can suspend or restart the service and may have database compute/storage limits. The application is a portfolio demonstration, not a production insurance or financial service.
