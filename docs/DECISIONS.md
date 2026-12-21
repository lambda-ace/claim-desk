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

**Rationale:** It provides a Python-oriented way to define models that work with SQL databases and fits the selected FastAPI backend.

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

---

## Updating this log

- Add a new decision rather than silently rewriting history when the rationale or direction materially changes.
- Give each entry the next available `D` number.
- Record the decision, its status, and a concise rationale.
- Remove or revise a decision only when it is demonstrably obsolete, and explain the change.
