# ClaimDesk Data Model

## 1. Purpose and status

This document describes the initial persistent data model implemented in Milestone 002.

Milestone 003 uses these existing entities and constraints without changing the database schema. The API creates policyholders, policies, and claims; policy associations and unique identifiers are enforced by the existing foreign keys and unique constraints.

The backend currently defines four SQLModel table models:

| Entity | Purpose | Status |
|---|---|---|
| Policyholder | A fictional person or organization associated with policies | Implemented |
| InsurancePolicy | A policy under which claims may be submitted | Implemented |
| Claim | A reported incident and its claim-management details | Implemented |
| ClaimStatusHistory | A record of changes to a claim's status | Implemented |
| Reimbursement | A reimbursement record associated with a claim | Planned |

Use fictional sample data only.

## 2. Relationships

```text
Policyholder 1 ───── many InsurancePolicy
InsurancePolicy 1 ─ many Claim
Claim 1 ──────────── many ClaimStatusHistory
```

All relationships use database foreign keys. SQLite foreign-key enforcement is enabled for each connection. Deletion is restrictive so the database does not silently remove related records.

## 3. Implemented entities

### Policyholder

| Field | Type | Constraints |
|---|---|---|
| `id` | Integer | Primary key |
| `full_name` | String | Required, 1-200 characters |
| `email` | Optional string | Maximum 320 characters |
| `phone` | Optional string | Maximum 30 characters |
| `created_at` | UTC timestamp | Required, defaults to the current UTC time |

The `policies` relationship returns all policies owned by the policyholder.

### InsurancePolicy

| Field | Type | Constraints |
|---|---|---|
| `id` | Integer | Primary key |
| `policyholder_id` | Integer | Required foreign key to `Policyholder.id`, indexed |
| `policy_number` | String | Required, unique, indexed, 1-64 characters |
| `policy_type` | String | Required, 1-50 characters |
| `coverage_limit` | Decimal | Required, positive, precision 12, scale 2 |
| `created_at` | UTC timestamp | Required, defaults to the current UTC time |

The `policyholder` relationship resolves the owning policyholder. The `claims` relationship returns the policy's claims.

### Claim

| Field | Type | Constraints |
|---|---|---|
| `id` | Integer | Primary key |
| `policy_id` | Integer | Required foreign key to `InsurancePolicy.id`, indexed |
| `claim_number` | String | Required, unique, indexed, 1-64 characters |
| `incident_date` | Date | Required |
| `claimed_amount` | Decimal | Required, positive, precision 12, scale 2 |
| `status` | ClaimStatus enum | Required, defaults to `submitted` |
| `created_at` | UTC timestamp | Required, defaults to the current UTC time |
| `updated_at` | UTC timestamp | Required, defaults to the current UTC time |

The `policy` relationship resolves the associated insurance policy. The `status_history` relationship returns status-history entries for the claim.

### ClaimStatusHistory

| Field | Type | Constraints |
|---|---|---|
| `id` | Integer | Primary key |
| `claim_id` | Integer | Required foreign key to `Claim.id`, indexed |
| `previous_status` | Optional ClaimStatus | Null for the initial status entry |
| `new_status` | ClaimStatus | Required |
| `changed_at` | UTC timestamp | Required, defaults to the current UTC time |

The `claim` relationship resolves the associated claim.

## 4. Claim statuses

The centrally defined status values are:

- `submitted`
- `under_review`
- `approved`
- `rejected`
- `closed`

The initial claim status is `submitted`.

## 5. Database behavior

- SQLModel metadata creates the four tables during FastAPI lifespan startup.
- The development database is `backend/claim_desk.db`.
- Tests use isolated temporary SQLite database files.
- Unique constraints reject duplicate policy numbers and claim numbers.
- Positive check constraints reject zero or negative coverage limits and claimed amounts.
- Foreign keys prevent orphaned policies, claims, and status-history records.
- Schema migrations are deferred; a migration framework will be needed before production schema changes.

## 6. Planned model work

Reimbursement records and any additional claim workflow fields are not implemented in this milestone. Do not treat planned entities or fields as part of the current database schema.
