# Architecture

```
┌──────────────────────────── iPhone app (SwiftUI, iOS 17) ────────────────────────────┐
│ Explore · Timeline · Discover · Compare · Profile · Place/Event detail · Historian   │
│        │ AppModel (@Observable): city, year, filters, dataset, services              │
│        │ SwiftData: SavedPlace, Visit (on device only)                               │
├────────┴──────────────────── TimeMachineKit (Swift package) ─────────────────────────┤
│ Dates: HistoricalDate (astronomical years), parser, formatter, ranges               │
│ Timeline: TimeScale (non-linear 3000 BCE → today), TimeStops                         │
│ Query: TemporalClassifier, HistoricalFilter, HistoricalQuery, SearchIndex           │
│ Confidence: ConfidenceClassifier (evidence class from sources; can only downgrade)  │
│ Repository: HistoricalRepository protocol → Bundled seed (+ fallback chain)         │
│ Services: HTTPClient (throttle, retry, 429), WikimediaService (REST, Commons, SPARQL)│
│ AI: HistorianContextBuilder → HistorianAssistant (Remote | RecordOnly) + grounding  │
└───────────────┬───────────────────────────────────────────────┬─────────────────────┘
                │ HTTPS (anon key)                              │ HTTPS (User-Agent)
     ┌──────────▼───────────┐                       ┌───────────▼────────────┐
     │ Supabase             │                       │ Wikipedia REST,        │
     │ Edge fn ask-historian│── Anthropic API ──▶   │ Commons API, Wikidata  │
     │ (AI key as secret)   │   (key server-side)   │ SPARQL (free, no key)  │
     │ Postgres + PostGIS   │                       └────────────────────────┘
     └──────────────────────┘
```

## Key decisions

**Logic lives in a platform-independent package.** Everything that can be wrong about history
(date arithmetic, BCE handling, filtering, evidence classes, grounding) is in `TimeMachineKit`
and unit-tested on Linux and macOS. The app layer only presents it.

**Astronomical years internally.** Year 0 = 1 BCE, −43 = 44 BCE, so subtraction and ranges are
plain arithmetic. Text uses BCE/CE and is parsed by one grammar (`HistoricalDateParser`) that the
Python seed tools mirror; `tools/test_date_parity.sh` proves they agree. Each date carries a
precision (year/decade/century/millennium) and an approximate flag, which give a tolerance. A place
whose start lies within that tolerance of the selected year is shown as *uncertain* (dashed
marker), not as present or absent.

**Evidence classes are derived, not just declared.** `ConfidenceClassifier` computes the strongest
class the sources can support and takes the weaker of that and the curator's label. Legends are
interpretation; anything without sources is speculative; AI imagery is always speculative and
carries the exact disclaimer.

**No invented geography.** Locations are points with an explicit precision and an uncertainty
radius drawn on the map. Civilizations are described in words ("extent"), never as polygons; there
is no source-backed border dataset in Phase 1.

**Offline first.** The curated dataset is bundled; maps, search, filters, timeline, compare-by-period
and the records-only historian all work offline. Wikipedia/Commons content is fetched live, labelled
as live, cached by `URLCache`, and optional (Profile → Preferences).

**AI is grounded and optional.** The app builds a context of up to 24 retrieved records (selected
place, city with its rulers that year, search hits, places standing that year, nearby events, active
civilizations). The Edge Function asks the model for structured JSON where every claim cites record
ids and has an evidence class. Grounding is enforced twice, server and client: uncited claims are
capped at interpretation, no claim can be stronger than its weakest cited record, and unknown ids and
source URLs are dropped. If the service is unconfigured or fails, the app lists matching records
verbatim and says it is not AI.

**Secrets stay server-side.** The app has only the Supabase host and anon key (publishable, protected
by row-level security). The AI key exists only as an Edge Function secret.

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
  matching the Swift logic.

The iOS app does not read from the database in Phase 1 (it uses the bundled copy of the same
data). Sync and user accounts are Phase 3.
