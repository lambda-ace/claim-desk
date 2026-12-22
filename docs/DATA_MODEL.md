# ClaimDesk Data Model

## 1. Purpose and status

This document describes the initial persistent data model implemented in Milestone 002.

Milestone 003 uses these existing entities and constraints without changing the database schema. The API creates policyholders, policies, and claims; policy associations and unique identifiers are enforced by the existing foreign keys and unique constraints.

Milestone 005 added status history behavior without schema changes. Milestone 006 adds `approved_amount` to claims and status history and introduces the immutable `Reimbursement` ledger.

The backend currently defines four SQLModel table models:

| Entity | Purpose | Status |
|---|---|---|
| Policyholder | A fictional person or organization associated with policies | Implemented |
| InsurancePolicy | A policy under which claims may be submitted | Implemented |
| Claim | A reported incident and its claim-management details | Implemented |
| ClaimStatusHistory | A record of changes to a claim's status | Implemented |
| Reimbursement | An immutable payment ledger entry associated with a claim | Implemented |

Use fictional sample data only.

## 2. Relationships

```text
Policyholder 1 ───── many InsurancePolicy
InsurancePolicy 1 ─ many Claim
Claim 1 ──────────── many ClaimStatusHistory
Claim 1 ──────────── many Reimbursement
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
| `approved_amount` | Optional Decimal | Nullable for legacy records; positive, precision 12, scale 2, no greater than `claimed_amount` |
| `status` | ClaimStatus enum | Required, defaults to `submitted` |
| `created_at` | UTC timestamp | Required, defaults to the current UTC time |
| `updated_at` | UTC timestamp | Required, defaults to the current UTC time |

The `policy` relationship resolves the associated insurance policy. The `status_history` relationship returns status-history entries for the claim.
The `reimbursements` relationship returns the claim's immutable payment ledger.

### ClaimStatusHistory

| Field | Type | Constraints |
|---|---|---|
| `id` | Integer | Primary key |
| `claim_id` | Integer | Required foreign key to `Claim.id`, indexed |
| `previous_status` | Optional ClaimStatus | Null for the initial status entry |
| `new_status` | ClaimStatus | Required |
| `approved_amount` | Optional Decimal | Approval snapshot; nullable for non-approval events |
| `changed_at` | UTC timestamp | Required, defaults to the current UTC time |

The `claim` relationship resolves the associated claim.

History entries are ordered by `changed_at` and then `id` for deterministic chronological retrieval. Initial entries have a null `previous_status`; older claims without history remain valid and are not assigned fabricated events.

### Reimbursement

| Field | Type | Constraints |
|---|---|---|
| `id` | Integer | Primary key |
| `claim_id` | Integer | Required foreign key to `Claim.id`, indexed, restrictive delete |
| `amount` | Decimal | Required, positive, precision 12, scale 2 |
| `payment_date` | Date | Required |
| `payment_reference` | Optional string | Maximum 128 characters; blank values normalize to null |
| `created_at` | UTC timestamp | Required |

The unique constraint `(claim_id, payment_reference)` prevents duplicate non-empty references within a claim. SQLite permits multiple null references.

## 4. Claim statuses

The centrally defined status values are:

- `submitted`
- `under_review`
- `approved`
- `rejected`
- `closed`

The initial claim status is `submitted`.

The backend transition matrix permits:

- `submitted` → `under_review`
- `under_review` → `approved` or `rejected`
- `approved` → `closed` only when the approved amount has been fully reimbursed
- `rejected` → `closed`
- `closed` → no further transitions

## 5. Database behavior

- Alembic creates and upgrades the schema. FastAPI startup does not create or upgrade tables.
- The development database is `backend/claim_desk.db`.
- Tests use isolated temporary SQLite database files.
- Unique constraints reject duplicate policy numbers and claim numbers.
- Positive check constraints reject zero or negative coverage limits, claimed amounts, approved amounts, and reimbursement amounts.
- Foreign keys prevent orphaned policies, claims, and status-history records.
- Claim creation and initial-history insertion commit together.
- Approval amount and status/history insertion commit together.
- Reimbursement creation uses `BEGIN IMMEDIATE` and a conditional claim update plus ledger insert in one transaction.
- Status updates and subsequent-history insertion commit together.
- Conditional status updates prevent stale requests from creating inconsistent history.
- Alembic tracks the M005 baseline and M006 revision. Existing M005 databases are verified and stamped before the M006 revision is applied.

## 6. Financial calculations and legacy claims

For a claim:

- `total_reimbursed` is the database SUM of reimbursement amounts.
- `remaining_amount` is `approved_amount - total_reimbursed`, never negative.
- `not_approved` applies when approved amount is null.
- `not_reimbursed`, `partially_reimbursed`, or `fully_reimbursed` applies when approved amount exists.

Existing approved/closed claims with no approved amount are preserved. They cannot receive reimbursements and are reconciled only by the explicit CSV utility; the utility never copies claimed amount or infers historical decisions.
