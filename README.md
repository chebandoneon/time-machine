# Time Machine

A native iPhone app for exploring how places changed through history. Drag a time slider from
3000 BCE to today and watch the map of Zurich, Sofia, Rome or Istanbul change. Every record says
how it is known: **documented fact**, **historical interpretation** or **speculative
reconstruction**, with its sources.

> **Status: Phase 1 (foundation).** The core library, data, backend and tests are built and
> tested on Linux. The iOS app code is written but has **not been compiled yet**: it needs a Mac
> with Xcode. See [docs/STATUS.md](docs/STATUS.md) for exactly what has been verified.

## Repository layout

| Path | What it is |
|---|---|
| `Packages/TimeMachineKit` | Swift package with all app logic, independent of UIKit: historical dates (BCE/CE), time scale, filtering, confidence classification, search, Wikimedia clients, AI grounding, bundled seed data. Unit-tested. |
| `App/TimeMachine` | SwiftUI app (iOS 17+): MapKit map, time slider, detail pages, Timeline, Discover, Compare, AI historian, Profile. SwiftData for saved places and history. |
| `project.yml` | [XcodeGen](https://github.com/yonaskolb/XcodeGen) spec. The `.xcodeproj` is generated, not committed. |
| `Config/` | Build configuration. `Secrets.xcconfig` (git-ignored) holds your Supabase host and anon key. |
| `supabase/` | PostgreSQL + PostGIS schema, seed SQL, row-level security, and the `ask-historian` Edge Function (holds the AI key server-side). |
| `tools/` | Seed authoring script, SQL generator, date-parity test, source/coordinate verifier. |
| `docs/` | Architecture, data sources and licences, roadmap and risks, status. |

## Run the app on a Mac

Requirements: macOS 14+, **Xcode 16** (Xcode 15.3+ should work), Homebrew.

```bash
brew install xcodegen
```

```bash
cd TimeMachine && xcodegen generate && open TimeMachine.xcodeproj
```

Pick an iPhone simulator and press Run. With no further setup the app works fully offline with
the bundled records; the historian answers in **records-only mode** (no AI), clearly labelled.

To run on your **own iPhone** you need an Apple ID (free) or an Apple Developer Program
membership (paid, needed for TestFlight and App Store). In Xcode, select the *TimeMachine*
target, then *Signing & Capabilities*, and choose your team, or put `DEVELOPMENT_TEAM` in
`Config/Secrets.xcconfig`. Change `bundleIdPrefix` in `project.yml` to a reverse-DNS prefix you own.

Wikipedia summaries and Commons images load live when online. Set `TM_WIKIMEDIA_CONTACT` to
your project's URL or a project mailbox: Wikimedia asks API clients to identify themselves.

## Enable the AI historian (Supabase)

The AI key never ships in the app. The app calls a Supabase Edge Function, which holds the
Anthropic API key as a server-side secret and answers only from the records the app sends.

1. Create a project at supabase.com, then install the CLI: `brew install supabase/tap/supabase`.
2. Link and push the schema and seed:
   ```bash
   supabase link --project-ref YOUR_PROJECT_REF
   ```
   ```bash
   supabase db push
   ```
   ```bash
   psql "$(supabase db url)" -f supabase/seed.sql
   ```
   (The seed is optional for the AI feature, which uses the app's bundled records; it fills the
   PostGIS tables used by future sync.)
3. Store the AI key as a function secret and deploy:
   ```bash
   supabase secrets set ANTHROPIC_API_KEY=your-key
   ```
   ```bash
   supabase functions deploy ask-historian
   ```
4. Copy `Config/Secrets.xcconfig.example` to `Config/Secrets.xcconfig` and set
   `TM_SUPABASE_HOST` (host only, e.g. `abcd.supabase.co`) and `TM_SUPABASE_ANON_KEY` (the
   project's anon/publishable key, safe in clients because row-level security protects data).
5. Run `xcodegen generate` again and rebuild.

Requests to the function need the project's anon key. Before a public release, also enable
rate limiting (see `docs/PLAN.md`).

## Tests

Core library (works on macOS or Linux):

```bash
cd Packages/TimeMachineKit && swift test
```

Without Swift installed, run them in Docker:

```bash
docker run --rm -v "$PWD/Packages/TimeMachineKit:/pkg" -w /pkg swift:6.0-noble swift test
```

Database schema, seed, spatial queries and row-level security against real PostGIS (Docker):

```bash
supabase/tests/run_local_postgis_test.sh
```

Edge Function grounding logic (Deno):

```bash
cd supabase/functions/ask-historian && deno test grounding.test.ts && deno check index.ts
```

Swift/Python date parser agreement over every date in the seed (Docker):

```bash
tools/test_date_parity.sh
```

App smoke tests (Mac): `xcodebuild test -scheme TimeMachine -destination 'platform=iOS Simulator,name=iPhone 16'`.

## Data

The seed covers 56 places and 32 events in four cities, plus 33 civilizations and 10 periods.
It was written by hand from well-known, well-documented facts, cites Wikipedia and UNESCO, and is
labelled **curated seed**. Its sources are marked *not yet machine-checked* because the
development environment could not reach Wikimedia. Check them on a networked machine:

```bash
python3 tools/verify_seed.py --contact "https://github.com/your-org/time-machine"
```

To change the seed, edit `tools/seed_authoring/build_seed.py`, then regenerate the JSON and SQL:

```bash
python3 tools/seed_authoring/build_seed.py && python3 tools/generate_seed_sql.py
```

See [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) for licences, attribution and the API list.

## Testing from Windows

The iPhone app needs Xcode, which only runs on macOS, so it cannot be built or run on Windows.
Two ways to check it from a Windows PC:

**On GitHub's Macs (builds and runs the real app).** Push the repository to GitHub. The workflow
in `.github/workflows/ci.yml` runs on every push: it builds the app, runs its tests in an iPhone
simulator, and takes screenshots of each tab and a place page. Open the repository on github.com
→ **Actions** → the latest run → download **ios-results** (screenshots and the build log).
macOS runners are free for public repositories; private repositories use your Actions minutes
(macOS minutes count 10×).

**On your PC (logic, data and database).** Install Docker Desktop, start it, then in PowerShell
from the repository folder:

```powershell
powershell -ExecutionPolicy Bypass -File tools\test-windows.ps1
```

To see the app on a real iPhone without a Mac you need a cloud Mac (e.g. a rented macOS machine)
or TestFlight, which also requires an Apple Developer Program membership.
