# ClaimDesk frontend

The frontend is a React 19 + TypeScript application built with Vite.

## Development

```powershell
npm ci
npm run dev
```

The development server runs at `http://localhost:5173`. The API is expected at
`http://localhost:8000`; keep `CLAIM_DESK_TRUSTED_ORIGINS` aligned with the
frontend origin.

## Quality checks

```powershell
npm run lint
npm run test:run
npx tsc -b
npm run build
```

## Theme and language preferences

- Theme modes: light, dark, and system.
- Languages: English (`en`), Arabic (`ar`), and Croatian (`hr`).
- Preferences persist in browser local storage.
- Arabic sets `lang="ar"` and `dir="rtl"` on the document.
- Currency remains EUR; only presentation formatting changes.

## Screenshot automation

```powershell
npx playwright install chromium
npm run screenshots
```

The script defaults to the public live application. For local capture, set:

```powershell
$env:CLAIM_DESK_SCREENSHOT_BASE_URL = "http://127.0.0.1:5173/"
$env:CLAIM_DESK_SCREENSHOT_API_URL = "http://127.0.0.1:8000"
```

The script uses the public demo flow for guest views. It does not store
credentials or browser session state.
