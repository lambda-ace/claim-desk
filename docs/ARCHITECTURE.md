# ClaimDesk Architecture

## 1. Purpose

ClaimDesk is a portfolio full-stack application for managing fictional insurance claims. Its intended workflows cover claim registration, review, status tracking, and reimbursement records.

This document describes the current baseline and the intended high-level structure. It must be updated when the implementation changes.

## 2. Current implementation status

The implemented baseline consists of M001 and M002:

- **Backend:** A FastAPI application exposes `GET /health`, which returns `{"status": "ok"}`.
- **Frontend:** A React + TypeScript + Vite application uses a centralized API client to call `/health`, verifies the response, and displays backend connection status.
- **Local frontend integration:** The backend permits CORS requests from `http://localhost:5173` and `http://127.0.0.1:5173`, and the frontend-to-backend health-check communication has been verified.
- **API documentation:** FastAPI generates interactive documentation at `/docs` and the OpenAPI schema at `/openapi.json` while the backend is running.
- **Database:** SQLModel defines four implemented entities: Policyholder, InsurancePolicy, Claim, and ClaimStatusHistory. SQLite is the development database, and FastAPI's lifespan initializes the schema at startup.

The following functionality is planned but not implemented:

- Claims-management API endpoints.
- User-facing claim intake, review, status tracking, and reimbursement functionality.
- Authentication and authorization.

Do not describe planned components as implemented until the code exists and has been verified.

## 3. Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React + TypeScript + Vite | User interface and client-side interaction |
| Backend | Python + FastAPI | HTTP API, request validation, and application logic |
| Data layer | SQLModel | Typed database models and persistence integration |
| Development database | SQLite | Local relational persistence |
| Backend tests | Pytest | Automated verification of backend behaviour |

PostgreSQL, Docker, deployment infrastructure, and external AI services are not part of the current implementation baseline.

## 4. Intended component responsibilities

The following responsibilities describe the target architecture. They are not all implemented in the current baseline.

### Frontend

- Render the ClaimDesk user interface.
- Collect and validate user input where appropriate for usability.
- Call backend endpoints through a small, centralized API client/service layer.
- Display loading, success, empty, and error states.
- Avoid implementing authoritative business rules that belong on the backend.

### Backend

- Expose the application through REST-style HTTP endpoints.
- Validate incoming request data.
- Apply claim-management business rules.
- Coordinate persistence through the data layer.
- Return appropriate HTTP status codes and non-sensitive error messages.
- Keep route handlers focused on HTTP concerns; move business logic into service functions when that improves clarity.

### Database

- Store application records using a relational model.
- Enforce appropriate relationships and constraints.
- Use SQLite for local development initially.
- Keep database-specific code straightforward so a future PostgreSQL migration remains possible if needed.
- Create and reuse one SQLAlchemy/SQLModel engine for the application.
- Use a FastAPI dependency to yield database sessions and close them reliably.
- Enable SQLite foreign-key enforcement on every database connection.
- Initialize tables through SQLModel metadata during FastAPI startup.

The database module owns the engine, database URL, foreign-key connection setup, table creation, and session dependency. Model definitions remain separate in `backend/app/models/`.

The development database is stored at `backend/claim_desk.db`. Tests create isolated temporary SQLite databases rather than modifying that file.

## 5. Intended request flow

The intended flow for a typical frontend operation is:

1. A user performs an action in the React interface.
2. The frontend sends an HTTP request with JSON data to the FastAPI backend.
3. FastAPI validates the request against its input schema.
4. The backend applies the relevant business rules.
5. The data layer reads or writes records in SQLite.
6. FastAPI returns a JSON response and an appropriate HTTP status code.
7. The frontend displays the result.

This describes the target interaction pattern. Only the health-check endpoint and frontend-to-backend health-check communication are currently implemented. Database initialization is implemented separately from HTTP request handling.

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
    │   ├── database.py
    │   └── models/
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
