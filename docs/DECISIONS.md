# ClaimDesk Technical Decisions

This document records the current project decisions and important deferred choices. It is intentionally concise. Add a dated entry when a meaningful technical decision is made or an existing decision changes.

## Decision status key

- **Accepted:** A current project decision.
- **Deferred:** Intentionally not decided or not included in the current scope.
- **Proposed:** A direction to evaluate; not authorization to implement.

---

## D001 — Use React, TypeScript, and Vite for the frontend

**Status:** Accepted

**Decision:** Build the frontend with React, TypeScript, and Vite.

**Rationale:** This uses the project's existing TypeScript knowledge and provides a common, lightweight setup for a browser-based application.

## D002 — Use Python and FastAPI for the backend

**Status:** Accepted

**Decision:** Build the backend API with Python and FastAPI.

**Rationale:** Python is already familiar to the developer, and FastAPI provides request validation and generated OpenAPI documentation.

## D003 — Use SQLModel for the data layer

**Status:** Accepted

**Decision:** Use SQLModel for typed database models and persistence integration.

**Rationale:** SQLModel provides Python type hints, Pydantic validation, SQLAlchemy persistence, relationships, and FastAPI-compatible session patterns in one library. It keeps the initial data layer concise without introducing a separate ORM abstraction.

## D004 — Start with SQLite for local development

**Status:** Accepted

**Decision:** Use SQLite as the initial development database.

**Rationale:** It is straightforward to run locally and avoids requiring a separate database server during the first implementation stage. Keep database-specific code simple so PostgreSQL can be considered later if the project needs it.

## D005 — Use synthetic insurance data only

**Status:** Accepted

**Decision:** All sample records, screenshots, and demonstrations must use fictional data. Do not copy real customer or claims information, SAA branding, ORASS screens, or proprietary workflows.

**Rationale:** The project is a public portfolio application and must not expose confidential or personal information from previous employment.

## D006 — Keep frontend and backend separate

**Status:** Accepted

**Decision:** Maintain separate `frontend/` and `backend/` application areas and connect them through HTTP APIs.

**Rationale:** This demonstrates a conventional full-stack architecture and keeps UI concerns separate from backend business logic.

## D007 — Keep the initial scope focused

**Status:** Accepted

**Decision:** Implement the core claims-management workflow incrementally. Do not introduce authentication, external insurance integrations, payment processing, AI features, Docker, cloud deployment, or PostgreSQL infrastructure unless a specific requirement justifies and approves them.

**Rationale:** The initial objective is a small, complete, testable portfolio application rather than an overbuilt system.

## D008 — Test backend behaviour with Pytest

**Status:** Accepted

**Decision:** Use Pytest for backend automated tests. Use the frontend test tooling already present in the repository; do not add another test framework without a clear need.

**Rationale:** Tests provide evidence that application behaviour works and help prevent regressions as features are added.

## D009 — External AI services are not part of ClaimDesk's initial scope

**Status:** Accepted

**Decision:** ClaimDesk is a conventional business application and does not require an LLM integration. AI-focused capabilities will be demonstrated in separate portfolio projects, such as DocuMind and TaskPilot.

**Rationale:** Separating the projects makes ClaimDesk a clearer demonstration of full-stack software engineering and avoids adding an unnecessary external dependency or API cost.

## D010 — Authentication and authorization

**Status:** Deferred

**Decision:** No authentication or role-based access control is included in the current baseline. Revisit this when a concrete application requirement is defined, especially before any public deployment involving user accounts or sensitive data.

**Rationale:** Authentication adds security and implementation complexity and is not required for the initial local prototype.

## D011 — Use Decimal for monetary values

**Status:** Accepted

**Decision:** Store coverage limits and claimed amounts with SQLModel `Decimal` fields backed by fixed-precision numeric database columns.

**Rationale:** Binary floating-point values can introduce rounding errors. Decimal values and a two-decimal scale provide predictable financial calculations and storage for the initial schema.

## D012 — Enforce referential integrity

**Status:** Accepted

**Decision:** Define foreign keys for every relationship and enable SQLite `PRAGMA foreign_keys=ON` on each database connection.

**Rationale:** Database-enforced relationships prevent orphaned policies, claims, and status-history records. Foreign keys use restrictive deletion behavior so related records are not silently destroyed.

## D013 — Create the initial schema from SQLModel metadata

**Status:** Accepted

**Decision:** Import all table models and call SQLModel metadata creation during FastAPI lifespan startup.

**Rationale:** This is a small, deterministic way to create the initial local schema without introducing a migration framework. The database module remains separate from model definitions, and tests can supply an isolated engine.

## D014 — Defer schema migrations

**Status:** Deferred

**Decision:** Do not introduce a migration framework in Milestone 002.

**Rationale:** The initial schema is created from SQLModel metadata for local development. A migration tool will be required before production schema changes or when existing databases need versioned upgrades.

## D015 — Use versioned routers, schemas, and services

**Status:** Accepted

**Decision:** Organize M003 business endpoints into `/api/v1` FastAPI routers, keep Pydantic request and response schemas separate from SQLModel tables, and place database operations and business rules in service functions.

**Rationale:** This keeps HTTP concerns thin, makes request validation explicit, and separates persistence/business logic from route definitions without introducing unnecessary framework abstractions.

## D016 — Test frontend behaviour with Vitest and React Testing Library

**Status:** Accepted

**Decision:** Use Vitest, React Testing Library, jest-dom, and jsdom for frontend automated tests.

**Rationale:** These tools run in the existing Vite/React stack, support deterministic component and API-client tests, and do not require the real backend or internet access.

## D017 — Display demo monetary values in EUR

**Status:** Accepted

**Decision:** Format demo monetary values in EUR with two decimal places using a shared `Intl.NumberFormat` utility.

**Rationale:** EUR is a clear demo convention and `Intl.NumberFormat` handles currency symbols, separators, zero, negative values, and decimal precision consistently. Backend storage and calculations remain unchanged.

## D018 — Separate frontend routing, layout, features, UI, utilities, and services

**Status:** Accepted

**Decision:** Keep application routing in `App.tsx`, navigation shell in `layouts/`, feature pages/forms in `features/`, reusable UI in `components/ui/`, API communication in `services/`, and shared formatting/constants in `utils/`.

**Rationale:** This keeps components focused and maintainable without introducing unnecessary abstractions. Responsive behavior uses a fixed desktop sidebar, overlay navigation below tablet width, labeled mobile table records, one-column mobile forms, and visible keyboard focus.

## D019 — Enforce claim transitions centrally and record history atomically

**Status:** Accepted

**Decision:** Keep the claim transition matrix and transition validation in the backend claim service. Use the same database transaction for a claim status update and its history insertion, and expose backend-derived permitted next statuses in claim responses.

**Rationale:** The backend remains the authority for workflow rules. A conditional status update prevents stale requests from creating inconsistent history, while atomic persistence ensures the claim status and its history event cannot be partially committed. The frontend consumes permitted statuses and displays history without maintaining an independent copy of the workflow matrix.

---

## Updating this log

- Add a new decision rather than silently rewriting history when the rationale or direction materially changes.
- Give each entry the next available `D` number.
- Record the decision, its status, and a concise rationale.
- Remove or revise a decision only when it is demonstrably obsolete, and explain the change.
