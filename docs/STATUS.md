# Status after Phase 1 (web app)

## Verified (in a Linux container, 2026-12-11)

| Check | Result |
|---|---|
| `npm test` (Vitest) | 71 tests pass (including collections, share links, tours, reports and map layers): date parsing/formatting/BCE arithmetic, time scale, filtering, temporal status, comparison, evidence classification, seed honesty rules, search, Wikimedia/Wikidata parsing (fixtures), HTTP retry/429/throttle/timeout, AI grounding and records-only fallback, history retention |
| `npm run build` (TypeScript strict + Vite) | Passes; 152 KB of JavaScript gzipped |
| `web/e2e/smoke.cjs`, Chromium at 390×844 (iPhone size), Wikimedia mocked with test fixtures | 42 checks pass. Added since the first release: personal collections (create, add, reorder, tour, save a shared link), editorial collection tour, shared map-view link, play through time with change summary, report a problem. Earlier checks: map markers, city chips with historical names, year stops, marker → preview → place page, phases/sources/status in year, live Wikipedia block labelled, licensed Commons image with attribution, save, back keeps state, search by historical name, filters, "What stood here" with live Wikidata labelled, Timeline, Discover → collection, Compare periods, Compare images (slider, overlay), records-only historian clearly labelled, Profile persistence across reload, direct link back-navigation, dark mode, no page errors |
| Same test with every external service blocked | Passes: tile, Wikipedia, Commons and Wikidata failures are shown as messages and the curated content keeps working |
| Offline (service worker) | After one visit, the app, the map markers and place pages load with the network off |
| `supabase/tests/run_local_postgis_test.sh` (PostGIS 16-3.4) | Migration + seed apply; spatial and temporal queries; constraints; full-text search; row-level security |
| `tools/test_date_parity.sh` | The app's TypeScript parser and the Python SQL generator agree on all 222 date literals |
| Seed regeneration | `build_seed.py` and `generate_seed_sql.py` reproduce `web/public/data` and `supabase/seed.sql` byte for byte |
| Edge Function (Deno 2) | `deno check` passes; 6 tests (grounding, CORS) pass |

## Not verified

- **Real map tiles, Wikipedia, Commons and Wikidata.** Those hosts were blocked by the network here,
  so the map showed its "tiles could not be loaded" notice and live content was tested with fixtures
  shaped like the documented responses. Check them on the hosted site.
- **A real phone.** Tests ran in desktop Chromium emulating a phone. Safari on iOS (Add to Home
  Screen, geolocation prompt, safe areas) has not been tried.
- **The AI function has not called the model.** No API key was available. Request/response handling
  is type-checked; grounding and CORS are tested.
- **Seed sources and coordinates have not been checked online** (run `tools/verify_seed.py`).
- **The GitHub workflows** (`ci.yml`, `pages.yml`) are syntax-checked but have not run on GitHub.

## Known gaps (planned)

- No historical map overlays or borders (no sourced dataset yet; see PLAN.md, Phase 4).
- Compare → Images finds Commons images by search; there are no curated same-viewpoint pairs yet,
  and images are not aligned to each other.
- Map tiles are not stored for offline use (tile providers' policies); records and viewed images are.
- Public tile servers are for light use; a busy public site needs its own tile provider.
- The app ships the records as JSON; download of dataset updates from Supabase is Phase 2,
  accounts and sync Phase 3.
- The Edge Function needs rate limiting before a public release.
