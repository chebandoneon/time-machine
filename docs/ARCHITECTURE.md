# Architecture

```
┌──────────────────── Web app (static files, PWA; React + Leaflet) ────────────────────┐
│ Explore · Timeline · Discover · Compare · Profile · Place/Event pages · Ask          │
│        │ AppProvider (state/store.tsx): city, year, filters, preferences, dataset    │
│        │ localStorage: saved places, history, preferences (on the device only)       │
│        │ Service worker: app shell + records offline; viewed Commons images cached   │
├────────┴──────────────────────── web/src/core (no UI) ───────────────────────────────┤
│ dates: astronomical years, parser, formatter, ranges, tolerance                      │
│ timescale: non-linear 3000 BCE → today, quick-jump stops                             │
│ query: temporal status, filter, snapshots, nearby, period comparison                 │
│ confidence: evidence class from sources (can only downgrade)                         │
│ search: diacritic-insensitive, historical names    validate: dataset checks          │
│ http: throttle, retry, Retry-After, timeout     wikimedia: REST, Commons, SPARQL     │
│ assistant: context builder → remote (grounded) | records-only fallback               │
└───────────────┬───────────────────────────────────────────────┬─────────────────────┘
                │ HTTPS (anon key, CORS)                        │ HTTPS (CORS, no key)
     ┌──────────▼───────────┐                       ┌───────────▼────────────┐
     │ Supabase             │                       │ Wikipedia REST,        │
     │ Edge fn ask-historian│── Anthropic API ──▶   │ Commons API, Wikidata  │
     │ (AI key as secret)   │   (key server-side)   │ SPARQL (free, no key)  │
     │ Postgres + PostGIS   │                       └────────────────────────┘
     └──────────────────────┘          Map tiles: CARTO / OSM / Esri (attribution shown)
```

## Key decisions

**A static web app.** No server of our own is needed to use the app: `npm run build` produces
files that any HTTPS host can serve, under any sub-path (`base: "./"`, hash routes such as
`#/place/rome-colosseum`, which also make every page a shareable link). Installed to the home
screen it runs full-screen, and the service worker makes the app and the records available offline.

**Logic is separate from the UI.** Everything that can be wrong about history (date arithmetic,
BCE handling, filtering, evidence classes, grounding) lives in `web/src/core` and is unit-tested.
It was ported line by line from the earlier Swift library, including its tests, so behaviour
(rounding, truncation, tie-breaking) is identical.

**Astronomical years internally.** Year 0 = 1 BCE, −43 = 44 BCE, so subtraction and ranges are
plain arithmetic. Text uses BCE/CE and is parsed by one grammar that the Python seed tools mirror;
`tools/test_date_parity.sh` proves they agree on every date in the data. Each date carries a
precision (year/decade/century/millennium) and an approximate flag, which give a tolerance. A place
whose start lies within that tolerance of the selected year is shown as *uncertain* (dashed
marker), not as present or absent.

**Evidence classes are derived, not just declared.** `assess()` computes the strongest class the
sources can support and takes the weaker of that and the curator's label; the place page says when
it has lowered a label and why. Legends are interpretation; anything without sources is speculative;
AI imagery (not generated in this version) must carry the exact disclaimer.

**No invented geography.** Locations are points with an explicit precision and an uncertainty
radius drawn on the map. Civilizations are described in words ("extent"), never as polygons, and
who controlled a city is given as dated text. All base maps are modern.

**Offline first.** The curated records are part of the site. Map, search, filters, timeline,
compare-by-period and the records-only historian work without a connection. Wikipedia and Commons
content is fetched live from the browser (these APIs allow cross-origin requests without a key),
labelled "Live external data", and can be switched off (Profile → Preferences). Commons images are
shown only after the Commons API confirms a free licence; author and licence are always shown.

**AI is grounded and optional.** The app builds a context of up to 24 retrieved records (selected
place, city with its rulers that year, records named in the question, places standing that year,
nearby events, active civilizations). The Edge Function asks the model for structured JSON where
every claim cites record ids and has an evidence class. Grounding is enforced twice, in the function
and in the browser: uncited claims are capped at interpretation, no claim can be stronger than its
weakest cited record, and unknown ids and source URLs are dropped. If the function is not configured
or fails, the app lists matching records verbatim and says it is not AI.

**Secrets stay server-side.** The browser has only the Supabase URL and anon key (publishable,
protected by row-level security). The AI key exists only as an Edge Function secret. The function
answers CORS preflights and can be limited to your site's origin with `ALLOWED_ORIGINS`.

**Privacy.** No accounts, analytics or tracking. Saved places, history and preferences stay in the
browser's storage, with retention and erase controls. The location is used on the device; only when
the user asks for live Wikidata results is a position rounded to about 1 km sent to Wikidata.

## Database (Supabase/PostGIS)

`supabase/migrations/20261211000001_initial_schema.sql`:

- Reference data (public read): `cities`, `political_control`, `historical_periods`, `civilizations`,
  `historical_places` (geography(Point,4326) + GIST index, generated tsvector for search),
  `place_phases`, `associated_people`, `historical_events`, `historical_sources` (one table for all
  entity types; *verified* requires an access date), `historical_images` (AI images must carry
  reconstruction notes; `is_ai_generated` is generated from the type), `editorial_collections`.
- User data (owner-only via `auth.uid()`): `user_collections`, `user_collection_items`, `user_saved_places`.
- Functions: `places_near(lat, lon, radius, year)` with temporal status, `events_near`, `city_control`.
- Dates are stored as astronomical year + precision + approximate flag, with a `date_tolerance()` helper
  matching the app's logic.

The web app does not read from the database in Phase 1 (it ships the same records as JSON). Sync
and user accounts are Phase 3.
