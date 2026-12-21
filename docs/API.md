# ClaimDesk API

## 1. Purpose and status

This document describes the HTTP API exposed by the ClaimDesk FastAPI backend.

The implemented API includes:

- System health checking.
- Versioned policyholder, insurance policy, and claim endpoints.
- Pagination and database-level filtering.
- Request validation and consistent HTTP errors.

FastAPI generates interactive API documentation at `/docs` and an OpenAPI schema at `/openapi.json`.

The API is configured with:

- Title: `ClaimDesk API`
- Description: `Insurance Claims Management System`
- Version: `0.1.0`

## 2. Local development base URL

```text
http://127.0.0.1:8000
```

The local base URL may differ if the development server uses another host or port.

## 3. Common conventions

- Business endpoints are versioned under `/api/v1`.
- Request and response bodies use JSON.
- List endpoints use `offset` and `limit` query parameters.
- Successful creation returns `201 Created`.
- Successful retrieval and update returns `200 OK`.
- Invalid request data returns FastAPI's standard `422 Unprocessable Entity` response.
- Missing resources return `404 Not Found`.
- Duplicate unique identifiers return `409 Conflict`.
- Error responses contain a non-sensitive `detail` message.

## 4. Pagination

All list endpoints support:

| Parameter | Default | Validation | Purpose |
|---|---:|---|---|
| `offset` | `0` | Minimum `0` | Number of matching records to skip |
| `limit` | `20` | Minimum `1`, maximum `100` | Maximum records to return |

The response shape is:

```json
{
  "items": [],
  "total": 0,
  "offset": 0,
  "limit": 20
}
```

`total` counts all matching records, not only the current page. Records are ordered by ascending database ID for deterministic pagination.

## 5. Health check

### `GET /health`

Checks whether the backend process is responding.

**Parameters:** none.

**Success:** `200 OK`

```json
{
  "status": "ok"
}
```

This endpoint does not verify database connectivity.

## 6. Policyholders

### `POST /api/v1/policyholders`

Creates a policyholder.

**Request schema**

```json
{
  "full_name": "Taylor Example",
  "email": "taylor@example.test",
  "phone": "555-0100"
}
```

- `full_name` is required and must not be blank.
- `email` and `phone` are optional.
- Unexpected fields are rejected.

**Success:** `201 Created`

```json
{
  "id": 1,
  "full_name": "Taylor Example",
  "email": "taylor@example.test",
  "phone": "555-0100",
  "created_at": "2025-06-15T10:30:00Z"
}
```

**Errors:** `422` for invalid input.

### `GET /api/v1/policyholders`

Lists policyholders with pagination.

**Query parameters:** `offset`, `limit`.

**Success:** `200 OK`

```json
{
  "items": [
    {
      "id": 1,
      "full_name": "Taylor Example",
      "email": "taylor@example.test",
      "phone": "555-0100",
      "created_at": "2025-06-15T10:30:00Z"
    }
  ],
  "total": 1,
  "offset": 0,
  "limit": 20
}
```

**Errors:** `422` for invalid pagination values.

### `GET /api/v1/policyholders/{policyholder_id}`

Retrieves one policyholder.

**Success:** `200 OK` with the policyholder response schema above.

**Errors:** `404` when the policyholder does not exist.

## 7. Insurance policies

### `POST /api/v1/policies`

Creates an insurance policy associated with an existing policyholder.

**Request schema**

```json
{
  "policyholder_id": 1,
  "policy_number": "POL-100",
  "policy_type": "home",
  "coverage_limit": "250000.00"
}
```

- `policyholder_id` must reference an existing policyholder.
- `policy_number` and `policy_type` must not be blank.
- `coverage_limit` must be a positive Decimal with at most two decimal places.
- Unexpected fields are rejected.

**Success:** `201 Created`

```json
{
  "id": 1,
  "policyholder_id": 1,
  "policy_number": "POL-100",
  "policy_type": "home",
  "coverage_limit": "250000.00",
  "created_at": "2025-06-15T10:30:00Z"
}
```

**Errors:** `404` when the policyholder does not exist; `409` when the policy number already exists; `422` for invalid input.

### `GET /api/v1/policies`

Lists insurance policies with pagination and optional filtering.

**Query parameters**

| Parameter | Validation | Purpose |
|---|---|---|
| `offset` | Minimum `0` | Pagination offset |
| `limit` | `1` to `100` | Page size |
| `policyholder_id` | Positive integer | Filter by policyholder |

**Success:** `200 OK` with a paginated insurance-policy response.

**Errors:** `422` for invalid query values.

### `GET /api/v1/policies/{policy_id}`

Retrieves one insurance policy.

**Success:** `200 OK` with the policy response schema above.

**Errors:** `404` when the policy does not exist.

## 8. Claims

### `POST /api/v1/claims`

Creates a claim associated with an existing insurance policy.

**Request schema**

```json
{
  "policy_id": 1,
  "claim_number": "CLM-100",
  "incident_date": "2025-06-15",
  "claimed_amount": "1250.00"
}
```

- `policy_id` must reference an existing policy.
- `claim_number` must not be blank.
- `incident_date` is an ISO date.
- `claimed_amount` must be positive with at most two decimal places.
- The client cannot choose the initial status; new claims start as `submitted`.
- Unexpected fields, including `status`, are rejected.

**Success:** `201 Created`

```json
{
  "id": 1,
  "policy_id": 1,
  "claim_number": "CLM-100",
  "incident_date": "2025-06-15",
  "claimed_amount": "1250.00",
  "status": "submitted",
  "allowed_next_statuses": ["under_review"],
  "created_at": "2025-06-15T10:30:00Z",
  "updated_at": "2025-06-15T10:30:00Z"
}
```

`allowed_next_statuses` is computed by the backend from the current status. It is not a stored database field and must not be treated as a client-maintained workflow rule.

**Errors:** `404` when the policy does not exist; `409` when the claim number already exists; `422` for invalid input.

### `GET /api/v1/claims`

Lists claims with pagination and optional filtering.

**Query parameters**

| Parameter | Validation | Purpose |
|---|---|---|
| `offset` | Minimum `0` | Pagination offset |
| `limit` | `1` to `100` | Page size |
| `policy_id` | Positive integer | Filter by policy |
| `status` | `submitted`, `under_review`, `approved`, `rejected`, or `closed` | Filter by current status |

**Success:** `200 OK` with a paginated claim response.

**Errors:** `422` for invalid query values.

### `GET /api/v1/claims/{claim_id}`

Retrieves one claim.

**Success:** `200 OK` with the claim response schema above.

**Errors:** `404` when the claim does not exist.

### `PATCH /api/v1/claims/{claim_id}`

Partially updates permitted claim information.

**Request schema**

```json
{
  "incident_date": "2025-07-01",
  "claimed_amount": "1500.25"
}
```

Both fields are optional in a PATCH, but at least one field must be supplied. Each supplied field must not be null.

Only `incident_date` and `claimed_amount` may be changed. Attempts to change `claim_number`, `policy_id`, `status`, `created_at`, or `updated_at` are rejected.

**Success:** `200 OK` with the updated claim response schema.

**Errors:** `404` when the claim does not exist; `422` for an empty request, null values, forbidden fields, unknown fields, or invalid monetary/date values.

The ordinary PATCH endpoint remains restricted to `incident_date` and `claimed_amount`; status changes are only accepted through the transition endpoint.

### `POST /api/v1/claims/{claim_id}/transitions`

Requests a controlled claim-status transition.

**Request schema**

```json
{
  "new_status": "under_review"
}
```

The requested status must be a known claim status. The transition must be permitted by the backend matrix; a known but forbidden or redundant transition returns `409 Conflict`.

**Success:** `200 OK` with the updated claim response schema, including the new `status` and derived `allowed_next_statuses`.

**Errors:** `404` when the claim does not exist; `409` for a forbidden transition or stale concurrent status; `422` for malformed or unknown status values.

### `GET /api/v1/claims/{claim_id}/history`

Retrieves status-history entries for one claim.

**Query parameters:** `offset`, `limit`.

**Success:** `200 OK`

```json
{
  "items": [
    {
      "previous_status": null,
      "new_status": "submitted",
      "changed_at": "2025-06-15T10:30:00Z"
    }
  ],
  "total": 1,
  "offset": 0,
  "limit": 20
}
```

Entries are ordered oldest first by `changed_at`, with `id` as the deterministic tie-breaker. A claim with no history returns an empty `items` list. Existing claims created before M005 are not assigned fabricated history.

**Errors:** `404` when the claim does not exist; `422` for invalid pagination.

## 9. Interactive documentation

With the backend running, open:

- Swagger UI: `http://127.0.0.1:8000/docs`
- OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

## 10. Local frontend access

The backend allows browser requests from:

- `http://localhost:5173`
- `http://127.0.0.1:5173`

Other origins are not allowed by the current CORS configuration.
