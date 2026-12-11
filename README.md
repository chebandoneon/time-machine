# Time Machine

A website for exploring how places changed through history, built for phones. Drag a time slider
from 3000 BCE to today and watch the map of Zurich, Sofia, Rome or Istanbul change. Every record
says how it is known (**documented fact**, **historical interpretation** or **speculative
reconstruction**) and lists its sources.

It is a static web app (a PWA): host the built folder anywhere, open the address on your phone,
and add it to the home screen. It then opens full-screen like an app and works offline with the
curated records.

## What it does

- **Explore:** a map of what stood where in any year from 3000 BCE to today, with the city's
  name and rulers for that year. Press play to step through the centuries and see what appeared
  and what vanished.
- **Place and event pages:** each with its history phase by phase, evidence label, sources, live
  Wikipedia summary and a freely licensed photo.
- **Timeline, Discover, Compare:** eras and civilizations, curated collections, two years side by
  side, then-and-now photographs.
- **Tours:** walk any collection stop by stop on the map, with the route and distances.
- **Your collections:** group places, reorder them, tour them, share them as a link.
- **Sharing:** links to any map view (city, year, place), place or collection.
- **Ask the historian:** questions answered from the records, with citations.
- **Report a problem:** on any place or event, to send a correction.

> **Status: Phase 1.** The app is built and tested in a phone-sized browser. See
> [docs/STATUS.md](docs/STATUS.md) for exactly what was verified and what still needs a real
> network or your configuration.

## Try it on your computer

Needs [Node.js](https://nodejs.org) 22 or newer (Windows, macOS or Linux).

```bash
cd web
```

```bash
npm ci
```

```bash
npm run dev
```

Open the address it prints (http://localhost:5173). To try it on your phone, connect the phone
to the same Wi-Fi and open the "Network" address it prints (e.g. http://192.168.1.20:5173).
Over plain http, "Use my location" and offline mode are disabled by the browser; "Use map
centre" still works. Both work once the site is hosted with HTTPS.

## Put it online and open it on your phone

```bash
cd web && npm ci && npm run build
```

This produces `web/dist/`, a folder of static files that works from any address or sub-folder.
Any static host with HTTPS will do. Three easy options:

- **GitHub Pages (included).** Push the repository to GitHub, then in the repository's
  *Settings → Pages* set *Source* to **GitHub Actions**. The workflow
  `.github/workflows/pages.yml` builds and publishes on every push to `main`, at
  `https://<your-user>.github.io/<repository>/`.
- **Netlify, Vercel or Cloudflare Pages.** Import the repository and set *base directory*
  `web`, *build command* `npm run build`, *output/publish directory* `dist`.
- **Your own server.** Copy the contents of `web/dist/` to any web server folder served over HTTPS.

On the phone, open the address, then:

- **iPhone (Safari):** Share → *Add to Home Screen*.
- **Android (Chrome):** menu ⋮ → *Install app* or *Add to Home screen*.

The first visit stores the app and the records on the phone, so it opens without a connection
afterwards. Map tiles, Wikipedia summaries and photos need a connection.

### Reports of problems (optional)

"Report a problem" builds a report the user can copy. To let them open it directly as a GitHub
issue (or any form that accepts `?title=&body=`), set `VITE_REPORT_ISSUE_URL`, e.g.
`https://github.com/OWNER/REPO/issues/new`, as a build variable like the others. Only
collaborators can open issues in a private repository.

### Map tiles

The base maps come from free public tile services (CARTO, OpenStreetMap, Esri). They are fine
for personal use and testing. For a public site with real traffic, use a tile provider you have
an agreement with and change the URLs in `web/src/ui/MapView.tsx`
(see [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)).

## Enable the AI historian (optional)

Without this, the historian answers in **records-only mode** (it lists the matching records,
clearly labelled, no AI). With it, an AI model writes the answer, but only from the records the
app sends, and must cite them. The AI key never reaches the browser: it lives in a Supabase Edge
Function.

1. Create a project at [supabase.com](https://supabase.com) and install the
   [Supabase CLI](https://supabase.com/docs/guides/cli).
2. Link the project and deploy the function with your Anthropic API key as a secret:
   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   ```
   ```bash
   supabase secrets set ANTHROPIC_API_KEY=your-key
   ```
   ```bash
   supabase functions deploy ask-historian
   ```
3. Optionally restrict which websites may call it (default: any):
   ```bash
   supabase secrets set ALLOWED_ORIGINS=https://your-user.github.io
   ```
4. Give the web app the project URL and its **anon/publishable** key (*Project Settings → API*).
   This key is designed to be public. Locally: copy `web/.env.example` to `web/.env.local` and
   fill it in. On GitHub Pages: *Settings → Secrets and variables → Actions → Variables*, add
   `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. On Netlify/Vercel/Cloudflare: add the same
   two environment variables. Rebuild.

The database schema and seed (`supabase db push`, then `psql "$(supabase db url)" -f
supabase/seed.sql`) are optional for now: the app uses its own copy of the records, and the
PostGIS tables are there for later sync. Before a public launch, add rate limiting to the
function (see [docs/PLAN.md](docs/PLAN.md)).

## Tests

Web app: unit tests, typecheck and build:

```bash
cd web && npm test && npm run build
```

Phone-sized browser test of the main workflows (needs the `playwright` package with Chromium;
external services are mocked). Start the preview server, then run the test in a second terminal:

```bash
cd web && npm run preview
```

```bash
cd web && node e2e/smoke.cjs http://localhost:4173/
```

Database schema, seed, spatial queries and row-level security against real PostGIS (Docker):

```bash
supabase/tests/run_local_postgis_test.sh
```

Edge Function grounding and CORS logic (Deno):

```bash
cd supabase/functions/ask-historian && deno test grounding.test.ts cors.test.ts && deno check index.ts
```

The app and the database generator parse every date in the seed the same way:

```bash
tools/test_date_parity.sh
```

**On Windows**, in PowerShell from the repository folder (Node.js required; the database step
also uses Docker Desktop if it is running):

```powershell
powershell -ExecutionPolicy Bypass -File tools\test-windows.ps1
```

GitHub Actions (`.github/workflows/ci.yml`) runs all of this on every push and attaches
phone-sized screenshots of the app to each run.

## Data

The seed covers 56 places and 32 events in four cities, plus 33 civilizations and 10 periods.
It was written by hand from well-known, well-documented facts, cites Wikipedia and UNESCO, and is
labelled **curated seed**. Its sources are marked *not yet machine-checked* because the
development environment could not reach Wikimedia. Check them on a networked machine:

```bash
python3 tools/verify_seed.py --contact "https://github.com/your-org/time-machine"
```

To change the seed, edit `tools/seed_authoring/build_seed.py`, then regenerate the JSON (into
`web/public/data/`) and the SQL:

```bash
python3 tools/seed_authoring/build_seed.py && python3 tools/generate_seed_sql.py
```

See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) for licences, attribution and the API list.

## Repository layout

| Path | What it is |
|---|---|
| `web/src/core` | All logic that can be wrong about history, independent of the UI: historical dates (BCE/CE), time scale, filtering, evidence classification, search, Wikimedia clients, AI grounding. Unit-tested. |
| `web/src/views`, `web/src/ui` | The screens (Explore map, Timeline, Discover, Compare, Profile, place/event pages, Ask) and shared components. React + Leaflet. |
| `web/public/data` | The curated records (JSON), loaded by the app and cached for offline use. |
| `web/sw` | Service worker template (offline support); the build fills in the file list. |
| `web/e2e` | Phone-sized browser test. |
| `supabase/` | PostgreSQL + PostGIS schema, seed SQL, row-level security, and the `ask-historian` Edge Function. |
| `tools/` | Seed authoring, SQL generator, date-parity test, source/coordinate verifier, Windows test script. |
| `docs/` | Architecture, data sources and licences, roadmap and risks, status. |

The first version of this project was a native iPhone app (SwiftUI). It was replaced by this web
app so it can be hosted and opened from any phone; the Swift code remains in the git history.
