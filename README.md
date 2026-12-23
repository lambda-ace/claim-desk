# ClaimDesk

ClaimDesk is a full-stack insurance claims-management portfolio application built with React, TypeScript, Vite, Python, FastAPI, SQLModel, SQLite, and Alembic. It uses only fictional data.

## Project status

M001-M008 are implemented:

- M001: FastAPI/React foundation and health check.
- M002: SQLModel database and core entities.
- M003: versioned policyholder, policy, and claim APIs.
- M004: responsive claims-management frontend.
- M004.1: frontend architecture, tests, and dashboard totals.
- M005: claim transitions and status history.
- M006: approved amounts, immutable reimbursements, and reconciliation.
- M007: secure server-side sessions, Argon2id passwords, CSRF protection, roles, user administration, protected frontend routes, and forced password change.
- M008: production Docker packaging, Render/Neon configuration, PostgreSQL portability, same-origin static serving, readiness checks, and deployment tooling.

`GET /health` remains public. All business APIs require authentication.

## Technology

| Area | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Frontend tests | Vitest, React Testing Library, jest-dom, jsdom |
| Backend | Python, FastAPI |
| Data layer | SQLModel |
| Database | SQLite locally; PostgreSQL on hosted deployments |
| Schema migrations | Alembic |
| Password hashing | `pwdlib[argon2]` |

## Prerequisites

- Python 3.11 or newer.
- Node.js 20.19 or newer (or 22.12+).
- npm.

## Local setup

### 1. Create the Python environment

Windows PowerShell:

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt
```

macOS/Linux:

```bash
python -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt
```

### 2. Configure local authentication

Copy `frontend/.env.example` to `frontend/.env` and keep:

```text
VITE_API_BASE_URL=http://localhost:8000
```

Set backend environment variables for local development:

```powershell
$env:CLAIM_DESK_ENVIRONMENT = "development"
$env:CLAIM_DESK_TRUSTED_ORIGINS = "http://localhost:5173"
$env:CLAIM_DESK_COOKIE_NAME = "claim_desk_session"
$env:CLAIM_DESK_COOKIE_SECURE = "false"
$env:CLAIM_DESK_SESSION_LIFETIME_SECONDS = "28800"
```

Use `CLAIM_DESK_COOKIE_SECURE=true` for HTTPS production. Production must not set Secure=false.

### 3. Migrate the database

FastAPI startup does not create or upgrade tables.

Fresh database:

```powershell
cd backend
python -m alembic -c alembic.ini -x database_url=sqlite:///C:/absolute/path/to/claim_desk.db upgrade head
```

Existing M006 database:

1. Stop the servers.
2. Back up the database.
3. Run:

```powershell
cd backend
python -m alembic -c alembic.ini -x database_url=sqlite:///C:/absolute/path/to/claim_desk.db upgrade head
```

Do not migrate the actual developer database automatically. Use isolated databases for migration tests.

### 4. Create the initial administrator

From `backend/`, with the database migrated to M007:

```powershell
python scripts/bootstrap_admin.py --database claim_desk.db
```

The command prompts for email, full name, password, and confirmation. It refuses to create another initial administrator if an active administrator already exists. It never prints credentials.

The bootstrap account is forced to change its password on first login.

### 5. Start the servers

Backend:

```powershell
cd backend
python -m uvicorn main:app --reload
```

Frontend:

```powershell
cd frontend
npm ci
npm run dev
```

The local URLs are:

- API: `http://localhost:8000`
- Frontend: `http://localhost:5173`
- Swagger: `http://localhost:8000/docs`

Do not mix `localhost` and `127.0.0.1` for the frontend/API cookie flow.

## Login and user creation

Login at the frontend with the provisioned administrator account. The account must change its temporary password before accessing business features.

Administrators can create users from the User administration page. New accounts receive `must_change_password=true`. Accounts can be activated/deactivated and roles changed with confirmation.

Roles:

- `admin`: all operations and user management.
- `claims_handler`: policyholder/policy/claim management and claim transitions.
- `finance`: reimbursement creation and read access.
- `read_only`: read-only access.

## Security behavior

- Opaque random session tokens are stored in HTTP-only cookies.
- Only SHA-256 token hashes are stored server-side.
- Passwords use Argon2id.
- Sessions expire after eight hours and can be revoked.
- Unsafe requests require session-bound `X-CSRF-Token`.
- Login validates trusted browser origins.
- CORS uses explicit trusted origins and credentials.
- Deactivation revokes all sessions for that user.
- Password change revokes all sessions.
- No credentials or session tokens are stored in browser storage.

The login limiter is process-local. Multi-instance deployments require shared rate-limit storage.

## Checks

Backend:

```powershell
python -m pytest backend/tests
python -m ruff check backend
python -m ruff format --check backend
python -m compileall -q backend/app backend/main.py backend/scripts
```

Frontend:

```powershell
cd frontend
npm run lint
npm run test:run
npx tsc -b
npm run build
```

## API and architecture

- [API documentation](docs/API.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA_MODEL.md)
- [Technical decisions](docs/DECISIONS.md)

## Operational security limitations

M007 is application-level security, not a production-security certification. Production deployments must additionally configure HTTPS, secret management, backups, monitoring, incident response, shared rate-limit storage, and deployment-specific reverse-proxy/security review.

## Hosted deployment

The production architecture uses one Docker image containing the React build and FastAPI. FastAPI serves the frontend and API from the same HTTPS origin. The hosted database is Neon PostgreSQL; local development continues to use SQLite.

- Render Blueprint: [`render.yaml`](render.yaml)
- Docker image: [`Dockerfile`](Dockerfile)
- Detailed guide: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)
- Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)

Live URL placeholder: `<render-service-url>` (not yet provisioned).

The production startup command validates configuration, runs `alembic upgrade head`, and only then starts Uvicorn. Render health checks use `/ready`, which verifies database connectivity and the Alembic head. Do not claim a live deployment until Render and Neon have been created and verified.
