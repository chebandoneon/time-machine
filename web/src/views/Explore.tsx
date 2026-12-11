import type L from "leaflet";
import { ArrowRight, Filter as FilterIcon, Layers, LocateFixed, MessageCircleQuestion, Search, X, Globe2, AlertTriangle, Play, Pause, Share2, ChevronLeft, ChevronRight, Footprints } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDate, formatRange, formatYear } from "../core/dates";
import { formatDistance } from "../core/geo";
import {
  CATEGORY_NAMES, cityControlInYear, cityNameInYear, Coordinate, Evidence, EVIDENCE_NAMES, PLACE_CATEGORIES, PlaceCategory,
} from "../core/model";
import { activeConstraintCount, activePhase, comparePeriods, eventCoordinate, matchesEvent, placesNear, Snapshot, snapshots, temporalStatus } from "../core/query";
import { absoluteURL, mapViewHash, parseYearParam } from "../core/links";
import { buildTour, Tour, walkingMinutes } from "../core/tour";
import { cityStops } from "../core/timescale";
import { hitId, hitTitle } from "../core/search";
import { NearbyItem } from "../core/wikimedia";
import { href, navigate } from "../state/router";
import { distance } from "../core/geo";
import { useApp } from "../state/store";
import { EventIcon, PlaceIcon, TimeSlider, yearLabel } from "../ui/common";
import { CATEGORY_ICON } from "../ui/icons";
import { EvidenceBadge, Sheet } from "../ui/kit";
import { MapEventPin, MapView } from "../ui/MapView";
import { availableLayers, LAYERS, resolveLayer } from "../ui/layers";
import { config } from "../config";

type Selection = { kind: "place" | "event"; id: string } | null;
type SheetName = "search" | "filters" | "layers" | "nearby" | null;

/** Zoom level that shows roughly `spanM` metres across a phone-width map. */
const zoomFor = (spanM: number, lat: number) => Math.max(3, Math.min(17, Math.log2((156543.03 * Math.cos((lat * Math.PI) / 180) * 380) / spanM)));

export function Explore({ visible, params }: { visible: boolean; params: URLSearchParams }) {
  const app = useApp();
  const { dataset, city, year, setYear, effectiveFilter, prefs, placesById, eventsById, cities } = app;
  const [selection, setSelection] = useState<Selection>(null);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [fly, setFly] = useState({ center: city?.coordinate ?? { latitude: 47.37, longitude: 8.54 }, zoom: zoomFor(city?.viewSpanMeters ?? 4000, city?.coordinate.latitude ?? 47), key: 0 });
  const [userLocation, setUserLocation] = useState<Coordinate | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  // City focus requests (city chips, "show in its time" from other screens).
  useEffect(() => {
    if (!city || app.focusRequest === 0) return;
    setFly((f) => ({ center: city.coordinate, zoom: zoomFor(city.viewSpanMeters, city.coordinate.latitude), key: f.key + 1 }));
  }, [app.focusRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  const [tour, setTour] = useState<{ tour: Tour; index: number } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [toast, setToast] = useState("");
  const flash = (msg: string) => { setToast(msg); window.setTimeout(() => setToast(""), 2500); };

  // Deep links: #/explore?city=<id>&year=<y|all>&place=<id>&tour=<collection:id|mine:id>&t=<nonce>.
  // Once applied, the address goes back to plain #/explore so later changes are not undone by a reload.
  const cityParam = params.get("city"), placeParam = params.get("place"), yearParam = params.get("year"), tourParam = params.get("tour"), nonce = params.get("t");
  useEffect(() => {
    if (!dataset || (!cityParam && !placeParam && yearParam === null && !tourParam)) return;
    const y = parseYearParam(yearParam);
    if (y !== undefined) setYear(y);
    const c = cityParam ? cities.find((x) => x.id === cityParam) : undefined;
    const p = placeParam ? placesById.get(placeParam) : undefined;
    if (c && !p) { app.selectCity(c.id); setSelection(null); }
    if (p) {
      if (p.cityId) app.selectCity(p.cityId, false);
      setSelection({ kind: "place", id: p.id });
      setFly((f) => ({ center: p.coordinate, zoom: 16, key: f.key + 1 }));
    }
    if (tourParam) {
      const t = buildTour(tourParam, dataset, app.collections);
      if (t && t.stops.length) startTour(t);
      else flash("That tour has no stops with a known location.");
    }
    navigate(href("explore"), true);
  }, [cityParam, placeParam, yearParam, tourParam, nonce, dataset]); // eslint-disable-line react-hooks/exhaustive-deps

  const startTour = (t: Tour) => {
    setTour({ tour: t, index: 0 });
    setPlaying(false);
    const lats = t.stops.map((s) => s.coordinate.latitude), lons = t.stops.map((s) => s.coordinate.longitude);
    const center = { latitude: (Math.min(...lats) + Math.max(...lats)) / 2, longitude: (Math.min(...lons) + Math.max(...lons)) / 2 };
    const span = Math.max(600, ...t.stops.map((s) => distance(center, s.coordinate) * 2.6));
    setFly((f) => ({ center, zoom: zoomFor(span, center.latitude), key: f.key + 1 }));
    const first = t.stops[0];
    setSelection({ kind: first.kind, id: first.id });
    const firstCity = first.place?.cityId ?? first.event?.cityId;
    if (firstCity) app.selectCity(firstCity, false);
  };
  const goToStop = (index: number) => {
    if (!tour) return;
    const st = tour.tour.stops[index];
    setTour({ ...tour, index });
    setSelection({ kind: st.kind, id: st.id });
    setFly((f) => ({ center: st.coordinate, zoom: 16, key: f.key + 1 }));
  };

  // Play through time: step through the quick-jump years.
  useEffect(() => {
    if (!playing) return;
    const stops = cityStops();
    const id = window.setInterval(() => {
      const next = stops.find((s) => year === null || s > year);
      if (next === undefined) { setPlaying(false); return; }
      setYear(next);
    }, 1800);
    return () => window.clearInterval(id);
  }, [playing, year]); // eslint-disable-line react-hooks/exhaustive-deps
  const togglePlay = () => {
    if (playing) { setPlaying(false); return; }
    const stops = cityStops();
    if (year === null || year >= stops[stops.length - 1]) setYear(stops[0]);
    setPlaying(true);
  };

  // What changed in the selected city between the previous year and this one.
  const prevYear = useRef<number | null>(year);
  const [change, setChange] = useState<{ from: number; to: number; appeared: number; disappeared: number } | null>(null);
  useEffect(() => {
    const from = prevYear.current;
    prevYear.current = year;
    if (!dataset || !city || from === null || year === null || from === year) { if (year === null) setChange(null); return; }
    const r = comparePeriods(dataset.places.filter((p) => p.cityId === city.id), from, year);
    setChange({ from: r.earlierYear, to: r.laterYear, appeared: r.appeared.length, disappeared: r.disappeared.length });
  }, [year, city?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const shareView = async () => {
    const url = absoluteURL(mapViewHash({ cityId: city?.id ?? null, year, placeId: selection?.kind === "place" ? selection.id : null }));
    try {
      if (navigator.share) { await navigator.share({ title: "TIME MACHINE", url }); return; }
      await navigator.clipboard.writeText(url);
      flash("Link to this view copied");
    } catch (e) { if ((e as DOMException)?.name !== "AbortError") flash("Could not share; copy the address from the browser bar."); }
  };

  const shown = useMemo<Snapshot[]>(() => {
    if (!dataset) return [];
    if (!tour) return snapshots(dataset.places, effectiveFilter);
    // On a tour every stop stays on the map; stops that did not exist in the selected year are faded.
    return tour.tour.stops.flatMap((st) => st.place ? [{ place: st.place, status: year === null ? "present" as const : temporalStatus(st.place.existence, year), phase: year === null ? null : activePhase(st.place, year) }] : []);
  }, [dataset, effectiveFilter, tour, year]);
  const route = useMemo(() => tour?.tour.stops.map((s) => s.coordinate), [tour?.tour]);
  const stopNumbers = useMemo(() => tour ? new Map(tour.tour.stops.map((s, i) => [s.id, i + 1])) : undefined, [tour?.tour]);
  const eventPins = useMemo<MapEventPin[]>(() => {
    if (tour) return tour.tour.stops.flatMap((s) => (s.event ? [{ event: s.event, coordinate: s.coordinate }] : []));
    if (!dataset || !prefs.showEvents) return [];
    return dataset.events.filter((e) => matchesEvent(effectiveFilter, e, prefs.eventWindowYears)).flatMap((event) => {
      // Events at a place already on the map would sit on top of its marker; offset them slightly.
      const c = eventCoordinate(event, placesById);
      return c ? [{ event, coordinate: event.coordinate ? c : { latitude: c.latitude + 0.0004, longitude: c.longitude + 0.0004 } }] : [];
    });
  }, [dataset, effectiveFilter, prefs.showEvents, prefs.eventWindowYears, placesById, tour]);

  const onSelectPlace = useCallback((id: string) => setSelection({ kind: "place", id }), []);
  const onSelectEvent = useCallback((id: string) => setSelection({ kind: "event", id }), []);
  const onMapTap = useCallback(() => setSelection(null), []);

  if (!dataset) return null;
  const constraints = activeConstraintCount(effectiveFilter);
  const inCity = city ? shown.filter((s) => s.place.cityId === city.id).length : shown.length;

  return (
    <div className="explore">
      <MapView
        center={fly.center} zoom={fly.zoom} flyKey={fly.key} layer={prefs.mapLayer} snapshots={shown} events={eventPins}
        showUncertainty={prefs.showUncertaintyCircles} selectedId={selection?.kind === "place" ? selection.id : null}
        userLocation={userLocation} onSelectPlace={onSelectPlace} onSelectEvent={onSelectEvent} onMapTap={onMapTap}
        route={route} stopNumbers={stopNumbers} flyOffsetY={tour || selection ? 150 : 90}
        visible={visible} mapRef={mapRef}
      />

      <div className="explore-top">
        <div className="row gap8">
          <button className="searchbar" onClick={() => setSheet("search")}><Search size={18} />Search places, events, cities</button>
          <button className="fab" onClick={() => setSheet("filters")} aria-label={`Filters${constraints ? ` (${constraints} active)` : ""}`}>
            <FilterIcon size={20} />{constraints > 0 && <span className="dot" />}
          </button>
        </div>
        <div className="chips" role="group" aria-label="Cities">
          {cities.map((c) => (
            <button key={c.id} className="chip" aria-pressed={city?.id === c.id} style={{ boxShadow: "var(--shadow)" }}
              onClick={() => { app.selectCity(c.id); setSelection(null); app.recordVisit({ kind: "city", id: c.id, title: c.name, year }); }}>
              {year === null ? c.name : cityNameInYear(c, year)}
            </button>
          ))}
        </div>
      </div>

      <div className="explore-fabs" style={{ top: "calc(112px + var(--safe-t))" }}>
        <button className="fab" onClick={() => setSheet("layers")} aria-label="Map layers"><Layers size={20} /></button>
        <button className="fab" onClick={() => setSheet("nearby")} aria-label="What stood here?"><LocateFixed size={20} /></button>
        <button className="fab" onClick={shareView} aria-label="Share this view"><Share2 size={20} /></button>
        <a className="fab" href={href("ask") + (selection?.kind === "place" ? `?place=${encodeURIComponent(selection.id)}` : "")} aria-label="Ask the historian"><MessageCircleQuestion size={20} /></a>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}
      <div className="explore-bottom">
        {tour && (() => {
          const t = tour.tour, i = tour.index, st = t.stops[i];
          return (
            <div className="panel" aria-label="Tour">
              <div className="row spread gap8">
                <div className="grow">
                  <div className="overline" style={{ marginBottom: 2 }}><Footprints size={12} /> Tour · stop {i + 1} of {t.stops.length}</div>
                  <h3 className="ellipsis">{t.title}</h3>
                </div>
                <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => { setTour(null); setSelection(null); }} aria-label="End tour"><X size={18} /></button>
              </div>
              <div className="small muted" style={{ marginTop: 4 }}>
                {i > 0 ? `${formatDistance(t.legs[i - 1])} from the previous stop · ` : ""}
                {t.stops.length > 1 ? `${formatDistance(t.totalMeters)} in all${t.walkable ? `, about ${walkingMinutes(t.totalMeters)} min on foot` : ""}` : "One stop"}
              </div>
              <div className="tiny faint">Straight-line distances; real routes are longer.{t.skipped ? ` ${t.skipped} stop(s) without a known location are left out.` : ""}</div>
              <div className="row gap8" style={{ marginTop: 8 }}>
                {st.place ? <PlaceIcon place={st.place} size={30} /> : st.event ? <EventIcon event={st.event} size={30} /> : null}
                <div className="grow"><b>{st.title}</b>
                  <div className="small muted">{st.place ? (year === null ? formatRange(st.place.existence) : ({ present: `Standing in ${formatYear(year)}`, uncertain: `Uncertain in ${formatYear(year)}`, not_yet: `Not yet built in ${formatYear(year)}`, gone: `Gone by ${formatYear(year)}` } as const)[temporalStatus(st.place.existence, year)]) : st.event ? formatDate(st.event.date.start) : ""}</div>
                </div>
              </div>
              {st.note && <div className="small" style={{ marginTop: 4 }}>{st.note}</div>}
              <div className="btn-row" style={{ marginTop: 8 }}>
                <button className="btn small" onClick={() => goToStop(i - 1)} disabled={i === 0} aria-label="Previous stop"><ChevronLeft size={16} />Prev</button>
                <a className="btn small" href={href(st.kind, st.id)}>Details</a>
                <button className="btn small primary" onClick={() => goToStop(i + 1)} disabled={i === t.stops.length - 1} aria-label="Next stop">Next<ChevronRight size={16} /></button>
              </div>
            </div>
          );
        })()}
        {!tour && selection?.kind === "place" && placesById.get(selection.id) && (() => {
          const p = placesById.get(selection.id)!;
          const status = year === null ? null : temporalStatus(p.existence, year);
          const statusText = year === null ? formatRange(p.existence)
            : status === "present" ? `Standing in ${formatYear(year)}`
            : status === "uncertain" ? `Uncertain whether it stood in ${formatYear(year)}`
            : status === "not_yet" ? `Not yet built in ${formatYear(year)}` : `No longer standing in ${formatYear(year)}`;
          return (
            <div className="panel">
              <div className="preview">
                <PlaceIcon place={p} />
                <div className="grow">
                  <div className="row spread gap8"><h3 className="ellipsis">{p.name}</h3>
                    <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setSelection(null)} aria-label="Close preview"><X size={18} /></button></div>
                  <div className="small muted">{statusText} · {formatRange(p.existence)}</div>
                  <div className="row gap8 wrap" style={{ marginTop: 6 }}>
                    <EvidenceBadge evidence={p.evidence} compact />{p.isLost && <span className="tag">Lost</span>}
                  </div>
                </div>
              </div>
              <div className="btn-row" style={{ marginTop: 10 }}>
                <a className="btn primary small" href={href("place", p.id)}>Details<ArrowRight size={14} /></a>
                <a className="btn small" href={`${href("ask")}?place=${encodeURIComponent(p.id)}`}>Ask about it</a>
              </div>
            </div>
          );
        })()}
        {!tour && selection?.kind === "event" && eventsById.get(selection.id) && (() => {
          const e = eventsById.get(selection.id)!;
          return (
            <div className="panel">
              <div className="preview">
                <EventIcon event={e} />
                <div className="grow">
                  <div className="row spread gap8"><h3>{e.title}</h3>
                    <button className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setSelection(null)} aria-label="Close preview"><X size={18} /></button></div>
                  <div className="small muted">{formatDate(e.date.start)}{e.date.end ? ` – ${formatDate(e.date.end)}` : ""}</div>
                  <div style={{ marginTop: 6 }}><EvidenceBadge evidence={e.evidence} compact /></div>
                </div>
              </div>
              <div className="btn-row" style={{ marginTop: 10 }}><a className="btn primary small" href={href("event", e.id)}>Details<ArrowRight size={14} /></a></div>
            </div>
          );
        })()}
        <div className="panel">
          {city && !selection && !tour && (
            <div className="small" style={{ marginBottom: 6 }}>
              <CityLine />
              <div className="faint tiny">{inCity} {inCity === 1 ? "place" : "places"} shown in {city.name}{constraints ? " (filtered)" : ""}</div>
            </div>
          )}
          <TimeSlider year={year} onChange={(y) => { setPlaying(false); setYear(y); }} dataset={dataset} allowAll compact={!!selection || !!tour}
            below={!selection && change && city ? (
              <div className="change-line" aria-live="polite">
                {formatYear(change.from)} → {formatYear(change.to)} in {city.name}: <b className="up">+{change.appeared}</b> appeared, <b className="down">−{change.disappeared}</b> gone
              </div>
            ) : null}
            extra={<button className="chip" onClick={togglePlay} aria-label={playing ? "Pause" : "Play through time"} aria-pressed={playing}>{playing ? <Pause size={15} /> : <Play size={15} />}</button>} />
        </div>
      </div>

      <SearchSheet open={sheet === "search"} onClose={() => setSheet(null)} onPick={(kind, id) => {
        setSheet(null);
        if (kind === "city") { app.selectCity(id); setSelection(null); }
        else if (kind === "place") { const p = placesById.get(id); if (p) { setSelection({ kind, id }); setFly((f) => ({ center: p.coordinate, zoom: 16, key: f.key + 1 })); if (p.cityId) app.selectCity(p.cityId, false); } }
        else navigate(href("event", id));
      }} />
      <FilterSheet open={sheet === "filters"} onClose={() => setSheet(null)} />
      <LayerSheet open={sheet === "layers"} onClose={() => setSheet(null)} />
      <NearbySheet open={sheet === "nearby"} onClose={() => setSheet(null)} mapRef={mapRef} onLocated={(c) => { setUserLocation(c); setFly((f) => ({ center: c, zoom: 15, key: f.key + 1 })); }} />
    </div>
  );
}

/** "Zurich in 1500: Zürich · Old Swiss Confederacy (documented)" — who held the city that year, never a drawn border. */
function CityLine() {
  const { city, year } = useApp();
  if (!city) return null;
  if (year === null) return <div><b>{city.name}</b>, {city.country}</div>;
  const name = cityNameInYear(city, year);
  const control = cityControlInYear(city, year);
  return (
    <div>
      <b>{name}</b>{name !== city.name && <span className="muted"> (today {city.name})</span>}
      {control.length > 0 ? (
        <span className="muted"> · {control.map((c) => c.polity).join(" / ")} <EvidenceInline e={control[0].evidence} /></span>
      ) : <span className="faint"> · no ruling power recorded for {yearLabel(year)}</span>}
    </div>
  );
}
const EvidenceInline = ({ e }: { e: Evidence }) => <span className="faint tiny">({EVIDENCE_NAMES[e].toLowerCase()})</span>;

function SearchSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (kind: "city" | "place" | "event", id: string) => void }) {
  const { searchIndex, cityName } = useApp();
  const [q, setQ] = useState("");
  const hits = useMemo(() => (searchIndex ? searchIndex.search(q, 30) : []), [searchIndex, q]);
  return (
    <Sheet open={open} onClose={onClose} title="Search">
      <input className="input" autoFocus type="search" placeholder="Try “Colosseum”, “Serdica” or “Reformation”" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      <div style={{ marginTop: 12 }}>
        {q.trim().length >= 2 && hits.length === 0 && <p className="muted">Nothing in the curated records matches “{q}”.</p>}
        {q.trim().length < 2 && <p className="muted small">Search covers the curated records, including historical names (Byzantion, Turicum, Serdica, Roma…).</p>}
        {hits.length > 0 && (
          <ul className="list">
            {hits.map((h) => (
              <li key={hitId(h)}>
                <button className="list-item" onClick={() => onPick(h.kind, h.kind === "city" ? h.city.id : h.kind === "place" ? h.place.id : h.event.id)}>
                  {h.kind === "place" ? <PlaceIcon place={h.place} /> : h.kind === "event" ? <EventIcon event={h.event} /> : <span className="cat-icon" style={{ background: "var(--accent)" }}><Globe2 size={18} /></span>}
                  <div className="grow">
                    <div className="title">{hitTitle(h)}</div>
                    <div className="small muted">
                      {h.kind === "city" ? `City · ${h.city.country}` : h.kind === "place" ? `${CATEGORY_NAMES[h.place.category]} · ${cityName(h.place.cityId) ?? ""}` : `Event · ${formatDate(h.event.date.start)}`}
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

function FilterSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { filter, setFilter, prefs, setPrefs } = useApp();
  const toggleCat = (c: PlaceCategory) => setFilter({ ...filter, categories: filter.categories.includes(c) ? filter.categories.filter((x) => x !== c) : [...filter.categories, c] });
  const levels: [Evidence, string][] = [["speculative_reconstruction", "All records"], ["historical_interpretation", "Interpretation +"], ["documented_fact", "Documented only"]];
  return (
    <Sheet open={open} onClose={onClose} title="Filters">
      <h2 className="overline">Categories</h2>
      <div className="row wrap gap8">
        {PLACE_CATEGORIES.map((c) => {
          const [Icon] = CATEGORY_ICON[c];
          return <button key={c} className="chip" aria-pressed={filter.categories.includes(c)} onClick={() => toggleCat(c)}><Icon size={15} />{CATEGORY_NAMES[c]}</button>;
        })}
      </div>
      <h2 className="overline" style={{ marginTop: 20 }}>Evidence</h2>
      <div className="segmented">
        {levels.map(([e, label]) => <button key={e} aria-pressed={filter.weakestEvidence === e} onClick={() => setFilter({ ...filter, weakestEvidence: e })}>{label}</button>)}
      </div>
      <div style={{ marginTop: 16 }}>
        <label className="toggle"><input type="checkbox" checked={prefs.showUncertainDates} onChange={(e) => setPrefs({ showUncertainDates: e.target.checked })} />
          <div className="grow"><div>Include uncertain dates</div><div className="small muted">Places whose existence in the selected year cannot be confirmed (dashed markers).</div></div></label>
        <label className="toggle"><input type="checkbox" checked={filter.onlyLost} onChange={(e) => setFilter({ ...filter, onlyLost: e.target.checked })} />
          <div className="grow"><div>Only lost places</div><div className="small muted">Buildings and sites that no longer stand.</div></div></label>
      </div>
      <div className="btn-row" style={{ marginTop: 16 }}>
        <button className="btn" onClick={() => { setFilter({ ...filter, categories: [], weakestEvidence: "speculative_reconstruction", onlyLost: false }); setPrefs({ showUncertainDates: true }); }}>Reset</button>
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

function LayerSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { prefs, setPrefs } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title="Map">
      <h2 className="overline">Base map (modern)</h2>
      <div className="segmented">
        {availableLayers(config.cartoApiKey).map((l) => <button key={l} aria-pressed={resolveLayer(prefs.mapLayer, config.cartoApiKey) === l} onClick={() => setPrefs({ mapLayer: l })}>{LAYERS[l].name}</button>)}
      </div>
      <p className="small muted" style={{ marginTop: 8 }}>
        History is shown by what stood where in the selected year. The app does not draw historical borders: reliable, sourced boundary data for these cities is not available, and invented borders would be misleading.
      </p>
      <label className="toggle"><input type="checkbox" checked={prefs.showUncertaintyCircles} onChange={(e) => setPrefs({ showUncertaintyCircles: e.target.checked })} />
        <div className="grow"><div>Location uncertainty</div><div className="small muted">Circles around places whose exact position is approximate.</div></div></label>
      <label className="toggle"><input type="checkbox" checked={prefs.showEvents} onChange={(e) => setPrefs({ showEvents: e.target.checked })} />
        <div className="grow"><div>Events</div><div className="small muted">Within ±{prefs.eventWindowYears} years of the selected year.</div></div></label>
    </Sheet>
  );
}

function NearbySheet({ open, onClose, mapRef, onLocated }: { open: boolean; onClose: () => void; mapRef: React.MutableRefObject<L.Map | null>; onLocated: (c: Coordinate) => void }) {
  const { dataset, year, prefs, wikimedia } = useApp();
  const [point, setPoint] = useState<{ c: Coordinate; origin: "gps" | "map" } | null>(null);
  const [geo, setGeo] = useState<"idle" | "locating" | "error">("idle");
  const [geoError, setGeoError] = useState("");
  const [live, setLive] = useState<{ status: "idle" | "loading" | "done" | "error"; items: NearbyItem[]; error?: string }>({ status: "idle", items: [] });

  useEffect(() => { if (!open) { setLive({ status: "idle", items: [] }); } }, [open]);

  const locate = () => {
    if (!("geolocation" in navigator)) { setGeo("error"); setGeoError("This browser does not provide location."); return; }
    setGeo("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => { const c = { latitude: pos.coords.latitude, longitude: pos.coords.longitude }; setPoint({ c, origin: "gps" }); setGeo("idle"); onLocated(c); setLive({ status: "idle", items: [] }); },
      (err) => { setGeo("error"); setGeoError(err.code === err.PERMISSION_DENIED ? "Location permission was denied. You can use the map centre instead." : window.isSecureContext ? "Your location could not be determined." : "Location needs HTTPS. Open the app over https:// or use the map centre."); },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };
  const useCentre = () => {
    const m = mapRef.current; if (!m) return;
    const c = m.getCenter();
    setPoint({ c: { latitude: c.lat, longitude: c.lng }, origin: "map" }); setLive({ status: "idle", items: [] });
  };
  // Only a rounded position (~1 km) leaves the device, and only when the user asks for live results.
  const loadLive = async () => {
    if (!point) return;
    setLive({ status: "loading", items: [] });
    const rounded = { latitude: Math.round(point.c.latitude * 100) / 100, longitude: Math.round(point.c.longitude * 100) / 100 };
    try { setLive({ status: "done", items: await wikimedia.nearby(rounded, 1.5, 40) }); }
    catch (e) { setLive({ status: "error", items: [], error: e instanceof Error ? e.message : String(e) }); }
  };

  const near = point && dataset ? placesNear(point.c, 1500, dataset.places) : [];
  return (
    <Sheet open={open} onClose={onClose} title="What stood here?">
      <div className="btn-row">
        <button className="btn primary" onClick={locate} disabled={geo === "locating"}><LocateFixed size={16} />{geo === "locating" ? "Locating…" : "Use my location"}</button>
        <button className="btn" onClick={useCentre}>Use map centre</button>
      </div>
      {geo === "error" && <div className="notice error" style={{ marginTop: 12 }}><AlertTriangle size={18} />{geoError}</div>}
      <p className="tiny faint" style={{ marginTop: 8 }}>Your location is used on this device only. It is not stored or sent anywhere unless you load live Wikidata results below.</p>
      {point && (
        <>
          <h2 className="overline" style={{ marginTop: 16 }}>Curated records within 1.5 km {point.origin === "map" ? "of the map centre" : "of you"}</h2>
          {near.length === 0 ? <p className="muted">No curated place lies within 1.5 km. The demo covers Zurich, Sofia, Rome and Istanbul.</p> : (
            <ul className="list">
              {near.map(({ place, distance }) => {
                const s = year === null ? null : temporalStatus(place.existence, year);
                const when = s === null ? formatRange(place.existence) : s === "present" ? `Standing in ${yearLabel(year)}` : s === "uncertain" ? `Uncertain in ${yearLabel(year)}` : s === "not_yet" ? `Not yet in ${yearLabel(year)}` : `Gone by ${yearLabel(year)}`;
                return (
                  <li key={place.id}><a className="list-item" href={href("place", place.id)} onClick={onClose}>
                    <PlaceIcon place={place} />
                    <div className="grow"><div className="title">{place.name}</div><div className="small muted">{formatDistance(distance)} · {when}</div></div>
                    <EvidenceBadge evidence={place.evidence} compact />
                  </a></li>
                );
              })}
            </ul>
          )}
          <h2 className="overline" style={{ marginTop: 20 }}>Live from Wikidata</h2>
          {!prefs.loadOnlineContent ? <p className="small muted">Online content is switched off in Profile → Preferences.</p>
            : live.status === "idle" ? (
              <div>
                <p className="small muted">Look up other recorded places nearby. This sends a position rounded to about 1 km to query.wikidata.org. Results are live external data: not curated and not evidence-classified.</p>
                <button className="btn" onClick={loadLive}><Globe2 size={16} />Load live results</button>
              </div>
            ) : live.status === "loading" ? <div className="row gap8"><div className="spinner" />Asking Wikidata…</div>
            : live.status === "error" ? <div className="notice error"><AlertTriangle size={18} /><div>Wikidata could not be reached ({live.error}). <button className="btn small" onClick={loadLive}>Retry</button></div></div>
            : live.items.length === 0 ? <p className="muted">Wikidata has no georeferenced items with an article within 1.5 km.</p>
            : (
              <ul className="list">
                {live.items.map((it) => (
                  <li key={it.id}><a className="list-item" href={it.articleURL ?? `https://www.wikidata.org/wiki/${it.id}`} target="_blank" rel="noopener noreferrer">
                    <div className="grow"><div className="title">{it.label}</div>
                      <div className="small muted">{it.inception ? `Inception ${formatDate(it.inception)}` : "Inception not recorded"} · Wikidata {it.id}</div></div>
                    <span className="tag">Live</span>
                  </a></li>
                ))}
              </ul>
            )}
        </>
      )}
    </Sheet>
  );
}
