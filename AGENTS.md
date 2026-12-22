AGENTS.md — ClaimDesk
Project
ClaimDesk is a portfolio full-stack insurance claims management application. It models a fictional claims workflow, including claim intake, review, status tracking, and reimbursement records. Use fictional data only. Do not copy SAA's ORASS software, branding, proprietary workflows, or real customer information.
Technology
- Frontend: React, TypeScript, and Vite.
- Backend: Python and FastAPI.
- Data layer: SQLModel.
- Development database: SQLite. Keep database-specific code straightforward so PostgreSQL can be introduced later if required.
- Tests: Pytest for the backend; Vitest with React Testing Library, jest-dom, and jsdom for the frontend.
Working Rules
1. Inspect the existing repository and its instructions before making changes. Preserve working code and established conventions.
2. Implement only the requested feature. Do not add speculative features, dependencies, abstractions, or architecture.
3. For non-trivial work, first provide a short plan naming the files expected to change and the checks to run.
4. Make small, focused changes. Keep frontend presentation, API communication, validation, and backend business logic in appropriate separate modules.
5. Use Python type hints and TypeScript types. Avoid Any and untyped values unless there is a specific reason; explain exceptions.
6. Validate all incoming API data. Return appropriate HTTP status codes and useful, non-sensitive error messages.
7. Keep database access out of route handlers where practical; put business rules in service functions when that improves clarity.
8. Never put API keys, passwords, tokens, private URLs, or other secrets in source control. Read configuration from environment variables and keep local .env files out of Git.
9. Do not use real personal, financial, insurance, or claims data. Use clearly fictional sample data.
10. Do not claim that code, tests, or commands were run unless you actually ran them. Report failures and unverified items honestly.
11. Add or update tests for changed behaviour. Do not weaken or delete tests merely to make a change pass.
12. Update the README or relevant documentation when setup steps, configuration, API behaviour, or user-facing functionality changes.
13. Keep the application runnable using the documented local development commands. Avoid introducing Docker, PostgreSQL, authentication, deployment infrastructure, or external AI services unless explicitly requested.
14. Do not commit changes or push to a remote repository unless the user explicitly asks.
Current Starting Point
- M001 is complete: the FastAPI application has a working GET /health endpoint returning {"status": "ok"}, and the React + TypeScript + Vite frontend communicates with it through a centralized API client and displays the connection status.
- FastAPI's interactive API documentation is available at /docs while the backend is running.
- M002 is complete: the SQLModel database layer initializes SQLite automatically at FastAPI startup and implements four entities: Policyholder, InsurancePolicy, Claim, and ClaimStatusHistory.
- M003 is complete: versioned policyholder, insurance-policy, and claim REST routes use Pydantic schemas and service functions.
- M004 is complete: the responsive React frontend supports policyholders, policies, claims, filtering, pagination, and permitted claim edits.
- M004.1 is complete: frontend routing, layout, features, reusable UI, utilities, and API services are separated; frontend tests and dashboard status totals are implemented.

API conventions:
- Keep versioned routes under `backend/app/api/v1/`.
- Keep request and response Pydantic schemas in `backend/app/schemas/`.
- Keep database operations and business rules in `backend/app/services/`.
- Inject SQLModel sessions through `app.database.get_session`.
- Preserve FastAPI's standard validation behavior and return non-sensitive HTTP errors.
- Manage database schema changes with Alembic. Never rely on runtime `create_all()` for application schema upgrades.
- Use Decimal and fixed-precision database columns for money; never use floating-point arithmetic for financial calculations.
- Keep reimbursement records immutable. Do not add update/delete endpoints or corrections without a separate adjustment workflow.
- Use database transactions for financial writes. Reimbursement creation must serialize SQLite writes and conditionally verify the outstanding balance before insert.
- Reconciliation of legacy approved claims must be explicit, dry-run by default, backed up, and transactionally applied.

Frontend conventions:
- Keep routing and app-level state in `frontend/src/App.tsx`.
- Keep navigation and page shell presentation in `frontend/src/layouts/`.
- Keep feature pages and forms in `frontend/src/features/`.
- Keep reusable UI in `frontend/src/components/ui/`.
- Keep API communication and fetch helpers in `frontend/src/services/`.
- Keep shared formatting and constants in `frontend/src/utils/`.
- Display demo monetary values in EUR with two decimal places via `Intl.NumberFormat`.
- Run `npm run lint`, `npm run test:run`, `npx tsc -b`, and `npm run build` from `frontend/` before completion.
Completion Report
When finishing a task, state:
- What changed.
- Which tests or checks were actually run and their results.
- Any manual verification the user still needs to perform.
- Any known limitations or follow-up work.