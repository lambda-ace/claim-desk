# ClaimDesk screenshots

This directory contains real application screenshots captured by Playwright.
Do not substitute generated mockups or fabricated images.

## Legacy captures

The existing login and dashboard files are prior production captures. They do
not include the local theme or localization implementation and must not be used
as evidence of the new frontend.

## Automated capture targets

The automation can capture these views when the demo flow is available:

| Filename | View |
|---|---|
| `dashboard.png` | English light dashboard |
| `claims-list.png` | English light claims list |
| `claim-detail.png` | English light claim details and timeline |
| `reimbursements.png` | English light reimbursements |
| `dashboard-dark.png` | English dark dashboard |
| `dashboard-arabic.png` | Arabic dashboard with RTL document direction |
| `claims-croatian.png` | Croatian claims list with LTR direction |
| `user-administration.png` | Administrator view, optional credentials |

The public live workflow reached the demo dashboard, but the hosted deployment
does not expose a `Theme` selector. The automation therefore stops before
capturing dark, Arabic, Croatian, claims-list, claim-detail, or reimbursement
views. The local demo flow also returned 503 from the existing developer
database. The automation does not seed or migrate a database.

## Capture automation

From `frontend/`:

```powershell
npm ci
npx playwright install chromium
npm run screenshots
```

The script defaults to the public live application. For a local frontend and
backend:

```powershell
$env:CLAIM_DESK_SCREENSHOT_BASE_URL = "http://127.0.0.1:5173/"
$env:CLAIM_DESK_SCREENSHOT_API_URL = "http://127.0.0.1:8000"
npm run screenshots
```

The script verifies PNG dimensions and closes the browser without saving
authentication state or cookies. Never place credentials in source files.
