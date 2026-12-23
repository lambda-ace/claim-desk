# ClaimDesk demonstration script

This walkthrough is designed for a 2–3 minute portfolio demonstration. Use fictional
demo accounts and records only.

Before starting:

- Open https://claimdesk-rq49.onrender.com/.
- Confirm that **Explore Demo** is visible.
- Use the public guest session for read-only browsing.
- Use a private administrator session only when demonstrating user administration.

## 1. Login — 20 seconds

1. Open the live ClaimDesk URL.
2. Show the login screen.
3. Show the shared theme and language selectors.
4. Switch to dark mode, then return to light mode.
5. Switch to Arabic to show RTL, then switch back to English.
6. Select **Explore Demo**.
7. Point out the demonstration-mode banner and 30-minute read-only explanation.

Say: "ClaimDesk uses server-side sessions in HTTP-only cookies. The frontend restores the
session and retrieves a CSRF token before allowing authenticated actions."

## 2. Dashboard — 20 seconds

1. Open the Overview page.
2. Point out the policyholder, policy, claim, and reimbursement totals.
3. Show claims by status and the recent-claims table.
4. Switch to Croatian and point out the localized labels and LTR layout.

Say: "The dashboard is assembled from typed API calls and shows current operational and
financial totals."

## 3. View synthetic claims — 30 seconds

1. Open Claims.
2. Select `CLM-DEMO-103`, which is approved and partially reimbursed.
3. Point out the claim details, status history, approved amount, and payment history.

Say: "Claim creation validates the policy reference and amount. The backend creates the
initial submitted status history entry."

## 4. Explain claim approval — 30 seconds

1. Open `CLM-DEMO-103`.
2. Show the submitted → under_review → approved history.
3. Explain that approval requires an amount no greater than the claimed amount.

Say: "The backend supplies permitted next statuses and rejects invalid transitions.
Approval records the approved amount in both the claim and status history."

## 5. Explain reimbursement recording — 30 seconds

1. With `CLM-DEMO-103` open, point out the two fictional payments.
2. Show the total reimbursed and outstanding amount.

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

1. Stay in the guest session.
2. Show that claims and reimbursements can be viewed.
3. Point out that create, transition, reimbursement, and user-administration controls
   are unavailable.
4. If appropriate, attempt an unauthorized action through the UI and show the backend
   error.

Say: "Frontend visibility is not the security boundary. FastAPI dependencies independently
enforce authentication, password-change, CSRF, and role requirements."

## Closing — 10 seconds

Summarize the implementation:

- React and TypeScript frontend.
- FastAPI, SQLModel, Pydantic, and Alembic backend.
- SQLite locally and PostgreSQL in the hosted deployment.
- Server-side sessions, CSRF protection, and role-based authorization.
- A dedicated 30-minute public guest session and fictional single-tenant dataset.
- Persistent light/dark/system themes and English, Arabic, and Croatian localization.
- Arabic RTL layout with locale-aware dates, numbers, and EUR formatting.
- GitHub Actions CI and a CI-gated Render deployment.
