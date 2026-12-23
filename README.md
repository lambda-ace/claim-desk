# ClaimDesk

[![CI](https://github.com/lambda-ace/claim-desk/actions/workflows/ci.yml/badge.svg)](https://github.com/lambda-ace/claim-desk/actions/workflows/ci.yml)

ClaimDesk is a full-stack insurance claims-management portfolio application built to demonstrate a typed React frontend, a Python/FastAPI backend, database migrations, server-side authentication, role-based authorization, localization, theme preferences, and a CI-gated Docker deployment.

The application uses fictional data only. It is a portfolio demonstration, not a production insurance or financial system.

## AI-assisted development

ClaimDesk was developed through a human-directed, AI-assisted development workflow. I used GitHub Copilot, Claude, Gemini and ChatGPT to support technical research, requirements analysis and planning, architecture discussions, prompt engineering, code generation and refinement, debugging, test development, documentation, and code review and quality checks. I guided the requirements and technical direction, made product and architecture decisions, directed implementation, and evaluated the resulting work through inspection and testing. ClaimDesk itself is not an AI-powered application.

## Live demo

[Open ClaimDesk](https://claimdesk-rq49.onrender.com/)

The live service is hosted on Render with a Neon PostgreSQL database. Use
**Explore Demo** for credential-free read-only access.

The free-tier service may suspend or restart, and the database may be unavailable while the hosting provider is starting or scaling its resources.

### Explore Demo

Select **Explore Demo** on the login screen to enter a temporary read-only guest
session. Guest access uses the normal server-side authentication and authorization
implementation; it does not bypass backend permissions. The dedicated demo account
has the `read_only` role and its session expires after 30 minutes.

The public database contains fictional demonstration records only. Guest access is
disabled by default and is enabled only after the hosted data and schema have been
verified. The public demonstration database is a single-tenant portfolio dataset:
all authenticated guest visitors share the same read-only records.

## Screenshots

The gallery below contains current captures from the public **Explore Demo**
workflow. The screenshots use fictional demonstration records and a consistent
1440 × 1000 desktop viewport.

| Login / dashboard | Claims / details | Reimbursements / dark |
|---|---|---|
| [![ClaimDesk login](screenshots/login.png)](screenshots/login.png) | [![ClaimDesk English light dashboard](screenshots/dashboard.png)](screenshots/dashboard.png) | [![ClaimDesk English claims list](screenshots/claims-list.png)](screenshots/claims-list.png) |
| [![ClaimDesk claim details and status history](screenshots/claim-detail.png)](screenshots/claim-detail.png) | [![ClaimDesk reimbursements](screenshots/reimbursements.png)](screenshots/reimbursements.png) | [![ClaimDesk English dark dashboard](screenshots/dashboard-dark.png)](screenshots/dashboard-dark.png) |

| Localized views |
|---|
| [![ClaimDesk Arabic dashboard with RTL layout](screenshots/dashboard-arabic.png)](screenshots/dashboard-arabic.png) |
| [![ClaimDesk Croatian claims list with LTR layout](screenshots/claims-croatian.png)](screenshots/claims-croatian.png) |

The capture automation uses only the public demo session and does not seed,
migrate, or modify production records. See [screenshots/README.md](screenshots/README.md)
for capture commands and verification details.

## Main functionality

- Maintain policyholders, insurance policies, and claims.
- Create claims against existing policies.
- Filter and paginate claims by policy and status.
- Move claims through permitted status transitions.
- Record approved amounts and immutable application-level reimbursement entries.
- View claim status history and reimbursement history.
- Display dashboard totals for claims, policies, policyholders, and reimbursements.
- Create, activate/deactivate, and assign roles to user accounts.
- Enforce role permissions in both the frontend and backend.

## Architecture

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

The production container includes the compiled React application and FastAPI. FastAPI serves both from the same HTTPS origin. Render deploys from `main` only after GitHub Actions checks pass, and the startup script runs Alembic before Uvicorn.

See [Architecture](docs/ARCHITECTURE.md) for component boundaries and request flows.

## Technology stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, i18next/react-i18next |
| Frontend testing | Vitest, React Testing Library, jest-dom, jsdom |
| Backend | Python 3.11, FastAPI, Uvicorn |
| Data layer | SQLModel, SQLAlchemy |
| Validation | Pydantic |
| Database | SQLite locally; PostgreSQL in hosted deployment |
| Migrations | Alembic |
| Authentication | `pwdlib[argon2]`, opaque server-side sessions |
| Containerization | Docker, multi-stage Node/Python image |
| CI | GitHub Actions |
| Hosting | Render Web Service, Neon PostgreSQL |

## Backend features

- Versioned `/api/v1` routes for policyholders, policies, claims, reimbursements, authentication, and users.
- Thin HTTP route handlers with database operations and business rules in service modules.
- Pydantic request validation and typed response models.
- Pagination and filtering for claim and reimbursement lists.
- Restrictive foreign keys and database constraints.
- A public liveness endpoint (`/health`) and database/schema readiness endpoint (`/ready`).
- Same-origin static frontend serving in the production container.
- Trusted-host, CORS, and security-header middleware.

## Frontend features

- Protected application flow with session restoration.
- Login and mandatory password-change screens.
- Responsive app shell and role-aware navigation.
- Dashboard metrics, status totals, and recent claims.
- Policyholder, policy, claim, reimbursement, and user-management views.
- Claim detail modal with permitted transitions, status timeline, and reimbursement history.
- Centralized credentialed API client with CSRF-header attachment.
- Loading, error, empty, pagination, and confirmation states.
- Persistent light, dark, and system theme modes.
- English, Arabic, and Croatian localization with Arabic RTL layout.
- Locale-aware dates, numbers, and EUR currency formatting.

## Authentication and authorization

- Opaque random session tokens are delivered through HTTP-only cookies.
- Only SHA-256 hashes of raw session tokens are stored in the database.
- Passwords are hashed with Argon2id-compatible `pwdlib`.
- Sessions expire after eight hours and are revocable.
- Public demo sessions expire after 30 minutes and use the dedicated
  `demo-visitor@claimdesk.invalid` account with the `read_only` role.
- Password changes and account deactivation revoke relevant sessions.
- Unsafe authenticated requests require a session-bound `X-CSRF-Token`.
- Login validates trusted browser origins.
- The frontend has no credential or session-token storage.

Roles are enforced by backend dependencies:

| Role | Permissions |
|---|---|
| `admin` | All business operations and user administration |
| `claims_handler` | Policyholder, policy, claim, and claim-transition operations |
| `finance` | Reimbursement creation and read access |
| `read_only` | Read-only access |

An account with `must_change_password=true` may use only authentication endpoints for session restoration, CSRF retrieval, password change, and logout.

The login limiter is process-local. A multi-instance deployment would require shared rate-limit storage.

Demo-session creation has a separate process-local limiter. `CLAIM_DESK_DEMO_ACCESS_ENABLED`
defaults to `false`; the public button is hidden while demo access is disabled.

## Database migrations

Alembic owns schema changes. FastAPI startup does not create or upgrade tables.

The migration chain is:

1. `m005_baseline` — policyholders, policies, claims, and status history.
2. `m006_reimbursement` — approved amounts and reimbursement ledger.
3. `m007_auth` — users and server-side sessions.
4. `m008_claim_status_enum` — PostgreSQL ClaimStatus enum alignment.

The application uses SQLite for local development and tests, and PostgreSQL for the hosted deployment. Migration tests use isolated temporary databases. The repository's actual developer database is not migrated automatically.

## Hosted demo seeding

The existing idempotent seeder supports a hidden-input remote mode:

```powershell
cd backend
python scripts/seed_demo_data.py --remote --confirm
```

The command prompts for the Neon pooled `DATABASE_URL`, verifies PostgreSQL
connectivity and the `m008_claim_status_enum` Alembic head, checks for unrelated business data,
and writes synthetic records in one transaction. It never accepts the connection
string as a command-line argument or resolves the remote mode to local SQLite.

## Financial transaction handling

- Money uses `Decimal` values and `Numeric(12, 2)` columns.
- Approval requires an amount greater than zero and no greater than the claimed amount.
- Reimbursement creation is allowed only for approved claims.
- A database update guard prevents a payment from exceeding the remaining approved amount.
- Reimbursement records have no application update or delete endpoints.
- Closing an approved claim requires the approved amount to be fully reimbursed.
- Aggregate financial summaries are calculated by the backend.

## Automated testing

The repository has backend and frontend test suites:

- Backend: Pytest, API/auth/authorization tests, reimbursement tests, database tests, and isolated SQLite migration tests.
- PostgreSQL: CI starts PostgreSQL 16 and runs migration integration tests.
- Frontend: Vitest with React Testing Library and jsdom.
- Docker: CI verifies that the frontend build and production startup script are present and that the developer SQLite database is excluded.

The GitHub Actions workflow runs backend linting, formatting checks, compilation, tests, frontend linting, tests, TypeScript checks, build, PostgreSQL migration tests, and Docker smoke checks.

## CI/CD pipeline

The [CI workflow](.github/workflows/ci.yml) runs for pull requests and pushes to `main`.

The Render Blueprint:

- Uses the root `Dockerfile`.
- Deploys from `main` with `autoDeployTrigger: checksPass`.
- Runs `/ready` as the health check.
- Uses `CLAIM_DESK_ENVIRONMENT=production`.
- Uses a pooled Neon URL for runtime traffic and a direct Neon URL for migrations.

The production startup script validates configuration, runs `alembic upgrade head`, and only then starts Uvicorn. Deployment details are documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Local installation

### Prerequisites

- Python 3.11 or newer.
- Node.js 20.19 or newer (or 22.12+).
- npm.

### 1. Create and activate a Python environment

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

### 2. Configure an isolated local database

Use a database path other than `backend/claim_desk.db`. In PowerShell:

```powershell
$env:DATABASE_URL = "sqlite:///C:/absolute/path/to/claim_desk.db"
$env:CLAIM_DESK_ENVIRONMENT = "development"
$env:CLAIM_DESK_TRUSTED_ORIGINS = "http://localhost:5173"
$env:CLAIM_DESK_COOKIE_NAME = "claim_desk_session"
$env:CLAIM_DESK_COOKIE_SECURE = "false"
$env:CLAIM_DESK_SESSION_LIFETIME_SECONDS = "28800"
```

Keep `localhost` consistent for the frontend and API cookie flow.

### 3. Apply migrations

```powershell
cd backend
python -m alembic -c alembic.ini upgrade head
```

### 4. Create the initial administrator

```powershell
python scripts/bootstrap_admin.py --database C:/absolute/path/to/claim_desk.db
```

The command prompts for the administrator details and hidden password. The account is forced to change its password on first login.

### 5. Start the backend

```powershell
python -m uvicorn main:app --reload
```

The API and Swagger UI are available at:

- `http://localhost:8000`
- `http://localhost:8000/docs`

### 6. Configure and start the frontend

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

The frontend is available at `http://localhost:5173`.

## Deployment architecture

The production image has two build stages:

1. Node.js 22 builds the Vite frontend.
2. Python 3.11 installs backend dependencies and copies the frontend build into `backend/static`.

The runtime container:

- Runs as a non-root user.
- Validates production configuration.
- Runs Alembic against the direct Neon migration URL.
- Starts Uvicorn on `0.0.0.0:$PORT`.
- Serves the React application and API from the same HTTPS origin.

The hosted database is Neon PostgreSQL. SQLite remains the local/test database.

## Known limitations

- This is a portfolio application using fictional data only.
- The live free-tier service may suspend, restart, or become unavailable.
- The login rate limiter is process-local.
- There is no shared audit/security log, monitoring, backup/restore automation, or incident-response workflow in the repository.
- The application does not claim production certification or enterprise-grade security.
- Reimbursement entries are application-immutable; direct database changes remain possible outside the application.
- User recovery and stronger account lockout workflows are not implemented.

## Implemented milestones

The source and commit history show the following milestones:

| Milestone | Implemented scope |
|---|---|
| M001 | FastAPI/React foundation and health endpoint |
| M002 | SQLModel database and core entities |
| M003 | Versioned policyholder, policy, and claim APIs |
| M004 | Responsive claims-management frontend |
| M004.1 | Frontend architecture, tests, and dashboard totals |
| M005 | Claim transitions and status history |
| M006 | Approved amounts, reimbursement ledger, and reconciliation |
| M007 | Server-side sessions, Argon2id passwords, CSRF protection, roles, user administration, protected frontend routes, and forced password change |
| M008 | Docker packaging, Render/Neon deployment configuration, PostgreSQL portability, same-origin static serving, readiness checks, and deployment tooling |
| M009.2 | Public read-only guest access, dedicated demo account, synthetic demo seeding, and screenshot automation |
| M010 | Persistent light/dark/system themes, English/Arabic/Croatian localization, Arabic RTL support, and portfolio documentation polish |

## Documentation

- [API](docs/API.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA_MODEL.md)
- [Technical decisions](docs/DECISIONS.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Demo script](docs/DEMO_SCRIPT.md)
