# ClaimDesk Architecture

## 1. Purpose

ClaimDesk is a portfolio full-stack application for managing fictional insurance claims. Its intended workflows cover claim registration, review, status tracking, and reimbursement records.

This document describes the current baseline and the intended high-level structure. It must be updated when the implementation changes.

## 2. Current implementation status

The implemented baseline consists of M001 through M006:

- **Backend:** A FastAPI application exposes `GET /health`, which returns `{"status": "ok"}`.
- **Frontend:** A responsive React + TypeScript + Vite application provides a navigation shell, policyholder and policy management, claims intake and review, filtering, pagination, loading/error states, and backend connection status.
- **Local frontend integration:** The backend permits CORS requests from `http://localhost:5173` and `http://127.0.0.1:5173`, and the frontend-to-backend health-check communication has been verified.
- **API documentation:** FastAPI generates interactive documentation at `/docs` and the OpenAPI schema at `/openapi.json` while the backend is running.
- **Database:** SQLModel defines Policyholder, InsurancePolicy, Claim, ClaimStatusHistory, and Reimbursement. SQLite is the development database. Alembic manages versioned schema changes; FastAPI startup does not create or upgrade tables.
- **M003 API:** Versioned policyholder, insurance policy, and claim routers expose create, retrieve, list, filter, pagination, and permitted claim PATCH operations.
- **M004 frontend:** The browser interface consumes the implemented API only. It creates policyholders and policies, registers claims, filters and paginates records, retrieves claim details, and edits only the incident date and claimed amount allowed by the PATCH endpoint.
- **M004.1 frontend quality:** The browser interface is organized into routing, layout, feature, reusable UI, utility, and service modules. The dashboard uses existing status-filtered API requests for claim totals, frontend tests run without a real backend or internet access, monetary display is centralized in EUR formatting, and the implementation includes the responsive and keyboard behavior described below.
- **M005 claim workflow:** The backend centrally enforces the claim-status transition matrix and records initial/subsequent status history in the same database transaction as the claim/status change. Claim responses expose backend-derived permitted next statuses, history is paginated and chronologically ordered, and the frontend displays a timeline and transition controls without duplicating transition rules.
- **M006 reimbursement workflow:** Approved claims have a separate approved amount. Reimbursement service functions calculate totals from the ledger, enforce eligibility and payment limits, use a conditional SQLite update plus `BEGIN IMMEDIATE` to prevent concurrent overpayments, and atomically insert the ledger entry. Claim closure requires full reimbursement for approved claims.

Authentication and authorization are not implemented.

Do not describe planned components as implemented until the code exists and has been verified.

## 3. Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React + TypeScript + Vite | User interface and client-side interaction |
| Backend | Python + FastAPI | HTTP API, request validation, and application logic |
| Data layer | SQLModel | Typed database models and persistence integration |
| Development database | SQLite | Local relational persistence |
| Backend tests | Pytest | Automated verification of backend behaviour |
| Frontend tests | Vitest + React Testing Library + jest-dom + jsdom | Deterministic browser-component and API-client verification |

PostgreSQL, Docker, deployment infrastructure, and external AI services are not part of the current implementation baseline.

## 4. Intended component responsibilities

The following responsibilities describe the target architecture. They are not all implemented in the current baseline.

### Frontend

- Render the ClaimDesk user interface.
- Collect and validate user input where appropriate for usability.
- Call backend endpoints through a small, centralized API client/service layer.
- Display loading, success, empty, and error states.
- Avoid implementing authoritative business rules that belong on the backend.

The implemented frontend structure is:

- `frontend/src/App.tsx`: application view routing and backend connection state.
- `frontend/src/layouts/`: navigation shell, responsive sidebar, header, and connection status.
- `frontend/src/features/`: dashboard, policyholder, policy, claim, and reimbursement pages/forms.
- `frontend/src/components/ui/`: reusable icon, feedback, pagination, status badge, and detail primitives.
- `frontend/src/services/api.ts`: centralized HTTP client, API types, and all-page fetch helpers.
- `frontend/src/utils/`: shared formatting and claim-status/page constants.
- `frontend/src/test/`: shared jsdom test setup.

Feature pages own their loading and mutation state, but reusable presentation and API communication remain separate. No new backend endpoint is needed for dashboard status totals; the dashboard requests one record per status and reads the paginated `total` metadata.

Frontend tests use Vitest, React Testing Library, jest-dom, and jsdom. The test environment mocks fetch/API modules and does not require the real backend or internet access.

Demo monetary values are displayed in EUR with two decimal places through a shared `Intl.NumberFormat` utility. Backend database values and calculations are unchanged.

Responsive conventions:

- Desktop uses the fixed navigation sidebar; tablet/mobile uses a keyboard-operable overlay sidebar.
- Data tables become labeled record cards at narrow widths.
- Form grids collapse to one column on mobile and actions become full-width.
- Dialogs remain scrollable within the viewport and close with Escape.
- Inputs have visible labels and focus indicators; status text accompanies status colour.

### Backend

- Expose the application through REST-style HTTP endpoints.
- Validate incoming request data.
- Apply claim-management business rules.
- Coordinate persistence through the data layer.
- Return appropriate HTTP status codes and non-sensitive error messages.
- Keep route handlers focused on HTTP concerns; move business logic into service functions when that improves clarity.

The M003 backend uses these module boundaries:

- `backend/app/api/v1/`: FastAPI routers for policyholders, policies, claims, and reimbursements.
- `backend/app/schemas/`: Pydantic request, response, and pagination models.
- `backend/app/services/`: database operations and business rules.
- `backend/app/models/`: SQLModel table models and relationships.
- `backend/app/database.py`: engine creation, foreign-key setup, and session injection.
- `backend/alembic/`: baseline and M006 migrations plus the Alembic environment.

M005 keeps transition rules and transactional status/history operations in the claim service. The claim router remains responsible for HTTP request/response concerns, and the frontend obtains permitted next statuses from claim responses.

M006 keeps reimbursement eligibility, Decimal calculations, the conditional overpayment update, and aggregate summaries in `backend/app/services/reimbursements.py`. Route handlers only validate and serialize HTTP input/output. Reimbursement records are immutable in this milestone.

### Database

- Store application records using a relational model.
- Enforce appropriate relationships and constraints.
- Use SQLite for local development initially.
- Keep database-specific code straightforward so a future PostgreSQL migration remains possible if needed.
- Create and reuse one SQLAlchemy/SQLModel engine for the application.
- Use a FastAPI dependency to yield database sessions and close them reliably.
- Enable SQLite foreign-key enforcement on every database connection.
- Manage schema changes through Alembic revisions. FastAPI startup does not silently create or upgrade tables.

The database module owns the engine, database URL, foreign-key connection setup, and session dependency. Model definitions remain separate in `backend/app/models/`. Alembic owns schema migration.

The development database is stored at `backend/claim_desk.db`. Tests create isolated temporary SQLite databases rather than modifying that file.

## 5. Implemented request flow

The intended flow for a typical frontend operation is:

1. A user performs an action in the React interface.
2. The frontend sends an HTTP request with JSON data to the FastAPI backend.
3. FastAPI validates the request against a Pydantic input schema.
4. A thin route handler delegates to a service function.
5. The service applies business rules and reads or writes records through the injected SQLModel session.
6. FastAPI serializes a separate response schema and returns the appropriate HTTP status code.
7. The frontend displays the result.

Database sessions are yielded by `get_session()` and closed after each request. List services use database-level filtering, count queries, deterministic ID ordering, and SQL offset/limit pagination.

For reimbursement creation, the service starts an immediate SQLite write transaction, conditionally updates the claim only when status is approved, approved amount exists, and the requested amount fits the correlated outstanding balance, and inserts the ledger entry in the same transaction. A failed insert rolls back the claim update. Claim closure uses a similar conditional update that compares approved amount with the database SUM of reimbursement amounts.

The API returns `404` for missing resources or referenced parents, `409` for duplicate identifiers, and `422` for invalid request data. Integrity errors are rolled back before a non-sensitive conflict response is returned.

## 6. Repository layout

The intended top-level layout is:

```text
ClaimDesk/
├── AGENTS.md
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATA_MODEL.md
│   ├── API.md
│   └── DECISIONS.md
├── frontend/
└── backend/
    ├── app/
    │   ├── api/
    │   │   └── v1/
    │   ├── database.py
    │   ├── models/
    │   ├── schemas/
    │   └── services/
    ├── main.py
    ├── requirements.txt
    └── tests/
```

The exact internal layout may evolve as features are implemented. Keep frontend code, backend code, tests, and documentation in their respective areas.

## 7. Security and data handling

- Use fictional sample people, policies, claims, and financial values only.
- Never use real customer, policyholder, claimant, insurance, or financial records in the repository or screenshots.
- Do not copy SAA branding, ORASS software, proprietary screens, or proprietary workflows.
- Do not commit credentials, API keys, tokens, or local `.env` files.
- Validate all data received by the backend. Treat frontend validation as a usability aid, not a security boundary.

## 8. Current exclusions

Unless explicitly added to the project scope, do not introduce:

- Authentication or role-based access control.
- Payment processing or real financial transactions.
- External insurance-company integrations.
- Real personal or claims data.
- AI features or external LLM services in ClaimDesk.
- Docker, cloud deployment, or PostgreSQL infrastructure.

These may be considered later, but they are not prerequisites for the initial application.

## 9. Keeping this document accurate

Update this document when the architecture, technology stack, component boundaries, data flow, or security assumptions change. Clearly distinguish implemented functionality from planned functionality.
