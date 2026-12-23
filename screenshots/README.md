# ClaimDesk screenshots

This directory contains real application screenshots captured from the public
ClaimDesk demo workflow. Do not substitute generated mockups or fabricated
images.

## Capture targets

The automation captures these views at a consistent 1440 × 1000 desktop viewport:

| Filename | View |
|---|---|
| `login.png` | English light login |
| `dashboard.png` | English light dashboard |
| `claims-list.png` | English light claims list |
| `claim-detail.png` | English light claim details and status history |
| `reimbursements.png` | English light reimbursements |
| `dashboard-dark.png` | English dark dashboard |
| `dashboard-arabic.png` | Arabic dashboard with RTL document direction |
| `claims-croatian.png` | Croatian claims list with LTR document direction |

The automation uses only the public **Explore Demo** flow and fictional
demonstration records. It does not seed, migrate, or modify production records.
It does not store credentials or browser authentication state.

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

The script verifies PNG signatures and dimensions, then closes the browser
without saving authentication state or cookies.
