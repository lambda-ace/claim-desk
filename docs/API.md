# ClaimDesk API

## 1. Purpose and status

This document describes the HTTP API exposed by the ClaimDesk FastAPI backend.

**Current status:** only the health-check endpoint below is confirmed as implemented. Claims, policies, policyholders, status-history, and reimbursement endpoints are not yet documented as available because they have not been implemented or verified.

FastAPI generates interactive API documentation at `/docs` and an OpenAPI schema at `/openapi.json` while the backend is running.

The API is configured with:

- Title: `ClaimDesk API`
- Description: `Insurance Claims Management System`
- Version: `0.1.0`

## 2. Local development base URL

```text
http://127.0.0.1:8000
```

The local base URL may differ if the development server is configured to use another host or port.

## 3. Implemented endpoints

### Health check

`GET /health`

Checks whether the backend process is responding.

**Parameters:** none.

**Successful response:** `200 OK`

```json
{
  "status": "ok"
}
```

This endpoint does not verify database connectivity or the availability of any external service. It only confirms that the health-check route is responding.

The endpoint belongs to the `System` tag in the generated API documentation.

## 4. Interactive documentation

With the backend running, open:

- Swagger UI: `http://127.0.0.1:8000/docs`
- OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

Use Swagger UI's **Try it out** and **Execute** controls to send requests to the local API.

## 5. Local frontend access

The backend allows browser requests from these local React development origins:

- `http://localhost:5173`
- `http://127.0.0.1:5173`

The CORS configuration allows credentials and all HTTP methods and headers for these origins. Other origins are not allowed by the current configuration.

## 6. API conventions for future endpoints

Apply these conventions when adding endpoints:

- Use resource-oriented paths and appropriate HTTP methods.
- Use JSON request and response bodies where appropriate.
- Validate request bodies with explicit Pydantic/FastAPI schemas.
- Return appropriate HTTP status codes.
- Use consistent error response shapes and avoid exposing internal exceptions.
- Keep route handlers focused on HTTP handling and delegate business rules to service functions where practical.
- Document query parameters, path parameters, request schemas, response schemas, and expected errors.
- Add automated tests for successful and invalid requests.

## 7. Planned API areas — not implemented

The following are likely API areas for future ClaimDesk functionality. They are planning notes only, not available endpoints:

| Resource area | Possible operations | Status |
|---|---|---|
| Claims | Create, list, retrieve, update | Planned |
| Policyholders | Create, list, retrieve, update | Planned |
| Policies | Create, list, retrieve | Planned |
| Claim status history | Retrieve history; record a valid status change | Planned |
| Reimbursements | Record and retrieve reimbursement records | Planned |

Do not write example endpoint paths or claim these operations are available until they have been implemented and verified. Update this document alongside each API change.
