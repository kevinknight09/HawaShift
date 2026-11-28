# Architecture and trust boundaries

## Module structure

- **`api/[...route].mjs`** — Vercel serverless adapter wrapping the Hono app via `hono/vercel` (`serveClient: false`).
- **`server/index.mjs`** — Hono HTTP entrypoint composing security headers, `/api/*` rate limiting and JSON body cap middleware, route handlers (`handleAirRoute`, `handlePlanRoute`, `handleRefineRoute`), and static asset serving.
- **`server/air-quality.mjs`** — Curated major Indian cities list, coordinate/city validation, Open-Meteo geocoding + air-quality fetch, Nominatim reverse-geocoding fallback, and 10-minute bounded in-memory cache.
- **`server/impact.mjs`** — Pure timezone-aware lowest 2-hour daytime window finder and India-only commute CO₂ delta calculation.
- **`server/plan-builders.mjs`** — Deterministic action-card builders for flexible routines, fixed commitments, commute alternatives, and home source-control/ventilation steps.
- **`server/plan.mjs`** — Request/air-data validation (`validateProfile`, `validateAir`), deterministic plan assembly (`makeLocalPlan`), follow-up prompt screening (`checkRefineQuestion`), and optional consent-gated Gemini personalization (`createPlan`, `refinePlan`).
- **`client/app.js`** — Browser state coordinator, geolocation/manual city picker, API fetch/error handling, and DOM event wiring.
- **`client/air-view.js`**, **`client/plan-view.js`**, **`client/formatters.js`** — Native ES module UI renderers and formatting helpers using `textContent`/`replaceChildren` with no framework or build step.

## Request flow

1. On load, the browser starts with an empty live-forecast placeholder (no demo values) and optionally requests geolocation if permitted, or waits for the user to click **Use my location** / **Refresh local forecast**.
2. A forecast refresh calls `GET /api/air?lat=…&lon=…` (reverse-geocoded on the server and rounded to 2 decimal places) or `GET /api/air?city=…`. The server fetches the Open-Meteo air forecast, normalizes times to UTC timestamps, and returns the provider's city time zone.
3. Submitting the household form sends the profile and forecast to `POST /api/plan`. Deterministic server code calculates the window and impact figures and generates a complete local plan.
4. Only when the user checks the Gemini consent box does the request ask Gemini to personalize summary/headline wording. Action details and calculations remain local and deterministic.
5. Follow-up questions go to `POST /api/refine`. The server returns a local explanation unless consent is present and the Gemini key is configured.

## Privacy

- There is no account, database, analytics, cookie, or browser storage in this prototype.
- Household settings remain in browser memory and are sent to this server only when the user builds or refines a plan.
- The consent disclosure lists the city, forecast, schedule, budget, selected extra-care needs, and follow-up question sent to Gemini.
- The Gemini key is read only by the server from `.env`; `.env` is excluded from Git.
- The Gemini path is off by default. If the key is absent or the model call fails, the local plan remains available.

## Security controls

- Built on Hono (`hono` + `@hono/node-server`) with a vanilla browser frontend and no client framework dependencies.
- Hono `secureHeaders` and `bodyLimit` middleware apply CSP, security headers, and an 18 KB JSON cap; client scripts/styles are same-origin and generated strings are placed with `textContent`.
- A per-IP in-memory request limit applies to air and planning endpoints. Air results are cached for ten minutes to reduce repeated upstream calls.
- Gemini output is limited to a strict JSON schema; plan headlines are checked and deterministic action details are retained.
- Same-origin geolocation (`permissions-policy: geolocation=(self)`) is only used when permitted by the user to fetch the regional forecast; coordinates are rounded to 2 decimal places and not persisted. Manual city entry remains available as a fallback.

## Deliberate boundaries

This prototype has no shared deployment, persistent profile, device sensor reading, location-level monitoring station integration, or health triage. IP-based rate limiting is process-local and is suitable for a single-instance demo, not a horizontally scaled service. Production hosting should add HTTPS, centralized limits, operational logging that excludes household payloads, and a reviewed privacy notice.
