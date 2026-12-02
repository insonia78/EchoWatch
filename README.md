# EchoWatch

Explore EPA ECHO records near a US address or ZIP code. Run with Node.js 20.9 or newer:

```powershell
npm install
npm run dev
```

Open http://localhost:3000. Address searches use OpenStreetMap Nominatim; ZIP searches use Zippopotam.us and represent an approximate ZIP center. Your search is sent to the relevant geocoding service and EPA; map tiles are requested from OpenStreetMap. These public services are suitable for development and have usage policies and limits. The address rate limit is per server process only. Configure a suitable production geocoding/tile provider and distributed rate limiting before public deployment.

The app queries EPA ECHO's live all-program facility search. It displays the nearest 2,000 returned facilities with usable coordinates and an identifier in the four requested programs; it reports when EPA returns fewer records than its total or when records are omitted. Results and locations may be incomplete or out of date. Statuses are EPA's reported values, not safety ratings; the linked EPA facility reports provide additional history and context.

PostgreSQL/Supabase is not yet connected. No database credentials are required for the live search. Supply connection details through a local environment file, not in source control or chat, once the desired database use is defined.

## Tests

Use Node.js 24 for the test suite, as in CI. Install the Chromium browser once with `npx playwright install chromium` (on Linux CI, use `npx playwright install --with-deps chromium`). Then run `npm test` for unit, integration, and Playwright end-to-end tests, or run `npm run test:unit`, `npm run test:integration`, and `npm run test:e2e` separately.

The browser tests start their own Next.js server on port 3107 and exercise the UI and search API together. Their server-side geocoding and EPA responses are deterministic fixtures, and map tiles are blocked; they do not verify the availability or current behavior of those external services. Stop any other process using port 3107 before running them.
