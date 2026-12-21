# ClaimDesk

ClaimDesk is a full-stack insurance claims management portfolio application built with Python, FastAPI, React, and TypeScript. It models a fictional claims workflow, including claim registration, review, status tracking, and reimbursement records.

The project emphasizes clean architecture, reliable data management, and practical business workflows. It uses only synthetic data and does not reproduce any proprietary insurance software, branding, or workflows.

## Project status

M001, M002, M003, M004, M004.1, and M005 are complete:

- M001 established the FastAPI backend and React frontend, including a working `GET /health` request from the frontend and a displayed backend connection status.
- M002 added the SQLModel database layer, automatic SQLite initialization at FastAPI startup, and four implemented entities: policyholder, insurance policy, claim, and claim-status history.
- M003 added versioned REST endpoints for policyholders, insurance policies, and claims, including pagination, filtering, validation, and claim PATCH updates.
- M004 added a responsive React frontend for viewing and creating policyholders, policies, and claims, filtering records, paginating lists, and editing permitted claim fields.
- M004.1 separated the frontend into routing, layout, feature, reusable UI, utility, and service modules; added a claims-by-status dashboard overview; introduced deterministic Vitest/React Testing Library coverage; centralized EUR display formatting; and improved responsive and keyboard behavior.
- M005 added backend-enforced claim-status transitions, atomic initial and subsequent status-history recording, paginated history retrieval, backend-derived permitted next statuses, and a frontend claim activity timeline with status controls.
- The FastAPI backend exposes `GET /health` and returns `{"status": "ok"}`.
- FastAPI provides interactive API documentation at `/docs`.
- The backend permits local frontend requests from `http://localhost:5173` and `http://127.0.0.1:5173`.

The following functionality is not yet implemented:

- Reimbursement functionality.
- Authentication and authorization.

The repository documentation clearly separates implemented functionality from planned work.

## Technology

| Area | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Frontend tests | Vitest, React Testing Library, jest-dom, jsdom |
| Backend | Python, FastAPI |
| Data layer | SQLModel |
| Development database | SQLite |
| Backend tests | Pytest |

## Repository layout

```text
ClaimDesk/
├── backend/
│   ├── app/
│   │   ├── api/v1/
│   │   ├── database.py
│   │   ├── models/
│   │   ├── schemas/
│   │   └── services/
│   ├── main.py
│   ├── requirements.txt
│   └── tests/
├── frontend/
│   ├── src/
│   ├── package.json
│   └── vite.config.ts
├── docs/
│   ├── API.md
│   ├── ARCHITECTURE.md
│   ├── DATA_MODEL.md
│   └── DECISIONS.md
├── AGENTS.md
└── README.md
```

## Prerequisites

- Python 3.11 or newer
- Node.js 20.19 or newer (or Node.js 22.12 or newer)
- npm

## Local setup

Run the backend and frontend in separate terminals from the repository root.

### 1. Create a Python virtual environment

Windows PowerShell:

```powershell
python -m venv backend/.venv
backend/.venv/Scripts/Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt
```

macOS or Linux:

```bash
python -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt
```

### 2. Start the backend

With the virtual environment active:

```bash
python -m uvicorn main:app --reload --app-dir backend
```

The backend is available at:

- API: `http://127.0.0.1:8000`
- Health check: `http://127.0.0.1:8000/health`
- Swagger UI: `http://127.0.0.1:8000/docs`
- OpenAPI schema: `http://127.0.0.1:8000/openapi.json`

### 3. Start the frontend

In another terminal:

```bash
cd frontend
npm ci
npm run dev
```

Vite prints the local frontend URL, normally `http://localhost:5173`.

## Development checks

Frontend build and lint:

```bash
cd frontend
npm run build
npm run lint
```

Frontend tests:

```bash
cd frontend
npm run test:run
```

Use `npm run test` for Vitest watch mode during development.

Backend tests:

```bash
python -m pytest backend/tests
```

Backend lint and formatting checks:

```bash
backend/.venv/Scripts/python.exe -m ruff check backend
backend/.venv/Scripts/python.exe -m ruff format --check backend
```

The backend creates `backend/claim_desk.db` automatically on startup. Generated SQLite database files are excluded by `.gitignore`.

## Currency display

ClaimDesk is a demo application. Monetary values are displayed in EUR with two decimal places using `Intl.NumberFormat`; backend values and calculations remain unchanged. This convention applies to dashboard, table, form-prefix, and detail displays.

## API

Implemented API areas:

| Area | Paths |
| --- | --- |
| System | `GET /health` |
| Policyholders | `POST /api/v1/policyholders`, `GET /api/v1/policyholders`, `GET /api/v1/policyholders/{policyholder_id}` |
| Policies | `POST /api/v1/policies`, `GET /api/v1/policies`, `GET /api/v1/policies/{policy_id}` |
| Claims | `POST /api/v1/claims`, `GET /api/v1/claims`, `GET /api/v1/claims/{claim_id}`, `PATCH /api/v1/claims/{claim_id}`, `POST /api/v1/claims/{claim_id}/transitions`, `GET /api/v1/claims/{claim_id}/history` |

See [docs/API.md](docs/API.md) for API conventions and the current implementation status.

## Documentation

- [Architecture](docs/ARCHITECTURE.md): current structure and intended component responsibilities.
- [API](docs/API.md): implemented endpoints and future API conventions.
- [Data model](docs/DATA_MODEL.md): implemented initial entities and relationships.
- [Technical decisions](docs/DECISIONS.md): accepted and deferred project decisions.

## Data and privacy

ClaimDesk is a fictional portfolio application. Use synthetic people, policies, claims, and financial values only. Do not add real customer information, credentials, private URLs, proprietary insurance workflows, or confidential screenshots.

## Contributing

Keep changes small and focused:

1. Preserve the separation between frontend presentation, API communication, validation, and backend business logic.
2. Validate incoming API data and return appropriate HTTP status codes.
3. Add or update tests for changed behavior.
4. Update the relevant documentation when setup, architecture, API behavior, or user-facing functionality changes.
