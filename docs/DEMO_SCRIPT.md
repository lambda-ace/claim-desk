# ClaimDesk demonstration script

This walkthrough is designed for a 2–3 minute portfolio demonstration. Use fictional
demo accounts and records only.

Before starting:

- Obtain the demo account credentials privately from the repository owner.
- Use an administrator or claims-handler account for claim creation and approval.
- Use a finance account to demonstrate reimbursement recording.
- Use a read-only account to demonstrate restrictions.
- If the demo database does not already contain a policy, create a fictional policyholder
  and policy first.

## 1. Login — 20 seconds

1. Open the live ClaimDesk URL.
2. Show the login screen.
3. Sign in with the fictional demo account.
4. If the account requires a password change, complete it and explain that the account
   is restricted until the change is complete.

Say: "ClaimDesk uses server-side sessions in HTTP-only cookies. The frontend restores the
session and retrieves a CSRF token before allowing authenticated actions."

## 2. Dashboard — 20 seconds

1. Open the Overview page.
2. Point out the policyholder, policy, claim, and reimbursement totals.
3. Show claims by status and the recent-claims table.

Say: "The dashboard is assembled from typed API calls and shows current operational and
financial totals."

## 3. Create or view a claim — 30 seconds

1. Open Claims.
2. If a suitable claim already exists, select it.
3. Otherwise, select Register claim and create a claim against an existing fictional
   policy.
4. Use a claim number, incident date, and claimed amount that are clearly fictional.

Say: "Claim creation validates the policy reference and amount. The backend creates the
initial submitted status history entry."

## 4. Approve a claim — 30 seconds

1. Open the claim details.
2. Change the status from submitted to under review.
3. Confirm the transition.
4. Change the status from under review to approved.
5. Enter an approved amount no greater than the claimed amount.
6. Confirm the transition.

Say: "The backend supplies permitted next statuses and rejects invalid transitions.
Approval records the approved amount in both the claim and status history."

## 5. Record reimbursements — 30 seconds

1. With the approved claim open, use the reimbursement form.
2. Enter a fictional payment amount, date, and reference.
3. Record the payment.
4. Point out the updated total reimbursed and outstanding amount.

Say: "Reimbursement creation is restricted to finance and administrator roles. The
backend checks that the claim is approved and prevents a payment from exceeding the
remaining approved amount."

## 6. View financial history — 20 seconds

1. Open the Reimbursements page.
2. Show the payment history and claim reference.
3. Return to the claim details and show the reimbursement timeline.

Say: "Reimbursement entries are recorded as a ledger and have no application update or
delete endpoints. The claim detail combines status history and financial history."

## 7. Demonstrate role restrictions — 20 seconds

1. Log out.
2. Sign in with the fictional read-only account.
3. Show that claims and reimbursements can be viewed.
4. Point out that create, transition, reimbursement, and user-administration controls
   are unavailable.
5. If appropriate, attempt an unauthorized action through the UI and show the backend
   error.

Say: "Frontend visibility is not the security boundary. FastAPI dependencies independently
enforce authentication, password-change, CSRF, and role requirements."

## Closing — 10 seconds

Summarize the implementation:

- React and TypeScript frontend.
- FastAPI, SQLModel, Pydantic, and Alembic backend.
- SQLite locally and PostgreSQL in the hosted deployment.
- Server-side sessions, CSRF protection, and role-based authorization.
- GitHub Actions CI and a CI-gated Render deployment.
