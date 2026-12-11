# Status after Phase 1

## Verified (run in a Linux container, 2026-12-11)

| Check | Result |
|---|---|
| `swift test` on TimeMachineKit (Swift 6.0, Linux) | 55 tests, 0 failures: date parsing/formatting/BCE arithmetic, time scale, filtering, temporal status, comparison, confidence classification, seed honesty rules, search, Wikimedia/Wikidata parsing (fixtures), HTTP retry/429/throttle, AI grounding and records-only fallback, history retention |
| `supabase/tests/run_local_postgis_test.sh` (PostGIS 16-3.4) | Migration + seed apply; counts; 44 BCE stored as −43; `places_near`/`events_near`/`city_control`; AI-image and verified-source constraints; collection integrity trigger; full-text search; row-level security (owner access, cross-user write blocked, anonymous read-only) |
| `tools/test_date_parity.sh` | Swift and Python parsers agree on all 222 date literals |
| Edge Function (Deno 2) | `deno check` passes; 4 grounding tests pass |
| `xcodegen generate` (XcodeGen 2.43 built on Linux) | Project generates with all 18 app sources, assets, the local package, xcconfig, iOS 17, Swift 5 mode |
| `tools/verify_seed.py` | Logic tested against stubbed responses only |

## Not verified

- **The iOS app has not been compiled or run.** There is no Xcode on Linux, and SwiftUI, MapKit and
  SwiftData don't exist there. The code was written against the iOS 17 SDK APIs and reviewed by hand,
  but expect a round of compile fixes on first build. The app smoke tests (`App/TimeMachineTests`)
  have not run.
- **Live Wikimedia calls have not been made.** Wikipedia, Commons and Wikidata were blocked by the
  network here. Parsing is tested with fixtures shaped like the documented responses.
- **The AI function has not called the model.** No API key was available here. Request and response
  handling are type-checked and the grounding logic is tested.
- **Seed sources and coordinates have not been checked online** (see `verify_seed.py`).

## First steps on a Mac

1. Generate, open and build the project (README). Fix any compile errors (most likely small
   SwiftUI/MapKit signature differences).
2. Run the app smoke tests (`⌘U`), then walk the definition-of-done path: launch, see the map,
   search "Sofia", tap a marker, read the detail, drag the slider to 1000 and 1453, open an event,
   view the Wikipedia image and its attribution, Compare → Images, ask the historian, save a place,
   find it in Profile.
3. Run `tools/verify_seed.py` and review the flags.
4. Optionally set up Supabase and the AI key (README).

## Known gaps (planned)

- No historical map overlays or borders (no sourced dataset yet; see PLAN.md, Phase 4).
- Compare → Images finds Commons images by search; there are no curated same-viewpoint pairs yet.
- No downloadable offline map areas (MapKit doesn't offer them to third-party apps); curated data
  and viewed images work offline.
- The app reads the bundled dataset; download of dataset updates from Supabase is Phase 2;
  accounts and sync are Phase 3.
- The Edge Function needs rate limiting before a public release.
