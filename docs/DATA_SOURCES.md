# Data sources, APIs and licences

## Rules the data follows

- Every record stores sources (name, URL, type, licence, attribution, access date when verified,
  verification state), a date range with precision, coordinates with a precision, an evidence class,
  a confidence level and a provenance (`curated_seed`, `live_external`, `backend`, `mock`).
- Nothing is presented as documented fact without sources that support it (see `ConfidenceClassifier`).
- The seed contains no invented numbers: there are 56 places because that is what was written
  carefully, not to reach a target.
- No photographs are bundled. Images come live from Wikimedia Commons and are shown only when
  Commons reports a free licence (public domain, CC0, CC BY, CC BY-SA); NC, ND and fair-use files
  are rejected. Author, licence and a link to the file page are shown under every image.
- AI-generated imagery is not produced in Phase 1. The data model supports it only with the
  disclaimer "AI-generated historical interpretation – not an authentic historical image.", the
  evidence and assumptions used, and the speculative class.

## The curated seed

Hand-written for Zurich, Sofia, Rome and Istanbul from well-established facts. Sources cited are
Wikipedia articles (CC BY-SA 4.0) and UNESCO World Heritage pages. Coordinates are rounded and
marked approximate/area/representative; none is marked verified. All sources are marked *unverified*
because the development environment could not reach Wikimedia; run `tools/verify_seed.py` to check
links and compare coordinates with Wikidata before treating any as verified.

Known simplifications: political control per city is coarse (e.g. Sofia under the "Ottoman Empire"
1382–1878); legends (Romulus, Charlemagne at the Grossmünster, Byzas) are labelled interpretation.

## APIs

| Service | Used for | Key needed | Status in app |
|---|---|---|---|
| Wikipedia REST (`/api/rest_v1/page/summary`) | Live summary and lead image per place | No (browsers send their own User-Agent; tools set one) | Implemented |
| Wikimedia Commons API | Image licence/author metadata; image search for Compare | No | Implemented |
| Wikidata SPARQL | "What stood here?" nearby dated items | No | Implemented |
| Wikidata entity JSON | Coordinate checks in `verify_seed.py` | No | Tool |
| CARTO basemaps (Voyager) | "Atlas" base map | No for light, non-commercial use; check CARTO's terms for production traffic | Implemented |
| OpenStreetMap standard tiles | "Streets" base map | No, but the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) forbids heavy use | Implemented |
| Esri World Imagery | "Satellite" base map | No for light use; Esri's terms apply (an ArcGIS account for production) | Implemented |
| Anthropic API (via Supabase function) | AI historian | **Yes**, server-side secret | Implemented, needs config |
| Supabase | Postgres/PostGIS, Edge Functions, later auth & sync | Project anon key (public) | Schema + function; app sync Phase 3 |
| OpenStreetMap / Overpass | Historic features (`historic=*`) | No (fair-use limits) | Phase 2 |
| GeoNames | Historical/alternate place names | Free account username | Phase 2 |
| Europeana | Historical images & documents | **Free API key** | Phase 2 |
| Library of Congress | Historical photographs (mostly US) | No | Phase 2 |
| Internet Archive | Scanned books, maps | No | Phase 2 |
| Smithsonian Open Access | Images and objects | **Free api.data.gov key** | Phase 2 |
| Getty vocabularies (TGN/AAT) | Place and period vocabularies | No (SPARQL) | Phase 4 |
| Swisstopo Journey Through Time, Sofia/Rome/Istanbul archives | Dated historical maps for overlays | Varies by licence | Phase 4 |

Keys for Europeana or Smithsonian must also go into backend secrets, not the app.

## Attribution

- Wikipedia text: "Text: CC BY-SA 4.0, Wikipedia contributors", with a link to the article.
- Commons images: author/credit, licence short name, licence link and file page link.
- Wikidata: CC0, labelled "Live external data".
- Map data: each base map's attribution is shown in the map corner and on the About page (© OpenStreetMap contributors, © CARTO, Esri and its imagery providers).
- For a site with real traffic, switch the tile URLs in `web/src/ui/MapView.tsx` to a provider you have an agreement with (for example MapTiler, Stadia Maps, Thunderforest, or your own tiles). The app does not cache tiles for offline use, as the public providers' policies do not allow it.
