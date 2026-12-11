# Plan, phases and risks

## Phases

**Phase 1: Foundation (this delivery).** Core date/time/filter/confidence logic with tests; curated
seed for four cities; PostGIS schema with row-level security; grounded AI function; mobile-first web
app (PWA, installable, offline): map with time slider, detail pages, Timeline, Discover, Compare,
Historian, Profile; saved places and history on the device.

**Phase 2: More data, still honest.** Run and act on `verify_seed.py`; ingest OSM `historic=*`,
Wikidata items and GeoNames names into the database through a reviewed import pipeline (provenance
`backend`, unverified until checked); Europeana and LoC image search behind backend proxies; app
downloads dataset updates from Supabase Storage (versioned JSON, replacing the shipped copy when newer).

**Phase 3: Accounts and sync.** Supabase Auth (email link, Apple, Google); sync saved places and user
collections to the owner-only tables; shareable collections.

**Phase 4: Historical maps.** Georeferenced, licensed historical map overlays (e.g. Swisstopo's
"Journey Through Time" for Zurich), shown only with their date and source; curated before/after
image pairs with the same viewpoint.

**Phase 5: Reconstructions.** Optional AI reconstructions generated server-side, stored with
evidence and assumptions, always classed speculative with the mandatory disclaimer, reviewable and
reportable by users.

## Risks

| Risk | Mitigation |
|---|---|
| Seed errors (dates, positions) | Validator, honesty tests, approximate precision everywhere; `verify_seed.py` before release; report-an-error flow in Phase 2. |
| Overstating certainty | Derived evidence classes, uncertain markers, grounding enforced twice; legends as interpretation. |
| Wikimedia rate limits / outages | Throttle 5 req/s, Retry-After, backoff, service-worker image cache, offline-first design. |
| Public tile servers' usage limits | Fine for testing and light use; switch to a contracted tile provider before a busy public launch (one file: `web/src/ui/MapView.tsx`). |
| Licence mistakes with images | Only Commons files with free licences; attribution shown; no bundled photos. |
| AI cost and abuse | Function requires the anon key; add per-IP rate limiting (e.g. Upstash or a Postgres counter) before release; question length and record count capped. |
| Supabase key format changes | With the newer publishable keys (`sb_publishable_…`) the gateway's JWT check may reject calls: deploy with `--no-verify-jwt` and rely on rate limiting, since the anon key is public anyway. |
| Historical borders requested | Not drawn without a sourced, licensed dataset; described in text. |
| Browser differences (iOS Safari) | Built on standard APIs with fallbacks (share → copy link, geolocation → map centre); test on a real iPhone and Android phone after hosting. |
