# ClaimDesk Data Model

## Relationships

```text
User 1 ───── many UserSession
Policyholder 1 ───── many InsurancePolicy
InsurancePolicy 1 ─ many Claim
Claim 1 ──────────── many ClaimStatusHistory
Claim 1 ──────────── many Reimbursement
```

Foreign keys are restrictive. User or business-history deletion is not implemented.

## User

| Field | Constraints |
|---|---|
| `id` | Integer primary key |
| `email` | Required, normalized lowercase, unique, maximum 320 |
| `full_name` | Required, 1-200 characters |
| `password_hash` | Required Argon2id hash, never exposed |
| `role` | `admin`, `claims_handler`, `finance`, or `read_only` |
| `is_active` | Boolean, default true |
| `must_change_password` | Boolean, default false |
| `created_at` | UTC timestamp |
| `updated_at` | UTC timestamp |

Email normalization occurs before persistence. Public schemas never expose `password_hash`.

## UserSession

| Field | Constraints |
|---|---|
| `id` | Integer primary key |
| `user_id` | Required foreign key to `user.id`, restrictive |
| `token_hash` | SHA-256 hash of opaque token, unique |
| `csrf_token` | Server-side session-bound CSRF token |
| `created_at` | UTC timestamp |
| `expires_at` | UTC timestamp, eight hours after creation |
| `revoked_at` | Nullable UTC timestamp |

Raw session tokens and CSRF tokens are never stored in the database. Session lookup uses the SHA-256 token hash. Expired, revoked, or inactive-user sessions are rejected.

## Existing business entities

### Policyholder

`id`, `full_name`, `email`, `phone`, `created_at`.

### InsurancePolicy

`id`, `policyholder_id`, `policy_number`, `policy_type`, `coverage_limit`, `created_at`. Policy number is unique.

### Claim

`id`, `policy_id`, `claim_number`, `incident_date`, `claimed_amount`, nullable `approved_amount`, `status`, `created_at`, `updated_at`.

Claim amounts use fixed-precision `Numeric(12,2)` and Decimal calculations.

### ClaimStatusHistory

`id`, `claim_id`, `previous_status`, `new_status`, `approved_amount`, `changed_at`.

### Reimbursement

`id`, `claim_id`, `amount`, `payment_date`, `payment_reference`, `created_at`.

Reimbursement records are immutable. `(claim_id,payment_reference)` is unique for non-empty references.

## Database behavior

- SQLite foreign-key enforcement is enabled per connection.
- Alembic creates/upgrades schema; startup does not.
- M007 adds `user` and `user_session`.
- Role values and boolean fields have database constraints.
- Password hashes and session token hashes are stored, never plaintext credentials.
- Reimbursement writes serialize SQLite transactions and prevent overpayments.
