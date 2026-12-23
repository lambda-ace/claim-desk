# ClaimDesk screenshots

This directory contains screenshots of the live application captured by Playwright.

Do not substitute generated mockups or fabricated images for the real application.

## Required captures

The capture automation targets the following views:

| Filename | Required view |
|---|---|
| `login.png` | Login screen (captured) |
| `dashboard.png` | Dashboard with claim, policy, policyholder, and reimbursement totals (captured) |
| `claims-list.png` | Claims list with policy/status filters (captured) |
| `claim-detail.png` | `CLM-DEMO-103` details with status timeline and partial reimbursements |
| `reimbursements.png` | Reimbursement history (captured) |
| `user-administration.png` | User administration view for an administrator (captured with personal details blurred) |

## Capture automation

From `frontend/`:

```powershell
npm install
npx playwright install chromium
npm run screenshots
```

The script:

- Opens the live application in headed Chromium at 1440 × 1000.
- Waits up to five minutes for the Render service to wake.
- Captures `login.png` before authentication.
- Uses **Explore Demo** for the guest session and dashboard, claims, claim-detail,
  and reimbursement views.
- Targets `CLM-DEMO-103` for claim-detail.png.
- Uses environment-provided administrator credentials only for
  user-administration.png.
- Verifies that every PNG exists and has the 1440 × 1000 viewport dimensions.
- Closes the browser without saving authentication state or cookies.

Do not place credentials in source files, automation scripts, logs, or Git.

Set credentials only in the shell environment:

```powershell
$env:CLAIM_DESK_ADMIN_EMAIL = "..."
$env:CLAIM_DESK_ADMIN_PASSWORD = "..."
npm run screenshots
```
