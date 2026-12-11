import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { nowYear } from "../core/dates";
import { expired, Visit } from "../core/history";
import * as C from "../core/collections";
import { City, Dataset, decodeDataset, HistoricalEvent, mergeDatasets, Place } from "../core/model";
import { Filter, defaultFilter } from "../core/query";
import { SearchIndex } from "../core/search";
import { validateDataset } from "../core/validate";
import { WikimediaService } from "../core/wikimedia";

export type MapLayer = "atlas" | "streets" | "satellite";

export interface Preferences {
  mapLayer: MapLayer;
  showUncertainDates: boolean;
  showUncertaintyCircles: boolean;
  showEvents: boolean;
  eventWindowYears: number;
  /** 0 = keep until cleared. */
  historyRetentionDays: number;
  /** Wikipedia summaries and Commons images. Off = fully offline, curated data only. */
  loadOnlineContent: boolean;
}

const DEFAULT_PREFS: Preferences = {
  mapLayer: "atlas", showUncertainDates: true, showUncertaintyCircles: true, showEvents: true,
  eventWindowYears: 25, historyRetentionDays: 0, loadOnlineContent: true,
};

export interface SavedPlace { placeId: string; name: string; cityName: string | null; savedAt: number }

const KEYS = { prefs: "tm.preferences.v1", saved: "tm.saved.v1", visits: "tm.visits.v1", view: "tm.view.v1", collections: "tm.collections.v1" };

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...(fallback as object), ...JSON.parse(raw) } as T : fallback;
  } catch { return fallback; }
}
function loadArray<T>(key: string): T[] {
  try { const v = JSON.parse(localStorage.getItem(key) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
function store(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode or quota: keep working in memory */ }
}

export const DATA_FILES = ["global", "zurich", "sofia", "rome", "istanbul"];

type LoadState = { status: "loading" } | { status: "loaded" } | { status: "failed"; message: string };

interface AppState {
  load: LoadState;
  retry: () => void;
  dataset: Dataset | null;
  placesById: Map<string, Place>;
  eventsById: Map<string, HistoricalEvent>;
  searchIndex: SearchIndex | null;
  cities: City[];

  cityId: string;
  city: City | null;
  /** Astronomical year on the map; null = all periods. */
  year: number | null;
  setYear: (y: number | null) => void;
  /** Select a city; `focus` asks the map to fly there. */
  selectCity: (id: string, focus?: boolean) => void;
  focusRequest: number;
  requestFocus: () => void;

  filter: Filter;
  setFilter: (f: Filter) => void;
  /** The filter applied to the map: user filter + year + uncertain-dates preference. */
  effectiveFilter: Filter;

  prefs: Preferences;
  setPrefs: (p: Partial<Preferences>) => void;

  saved: SavedPlace[];
  isSaved: (placeId: string) => boolean;
  toggleSaved: (p: Place) => void;
  removeSaved: (placeId: string) => void;
  clearSaved: () => void;

  visits: Visit[];
  recordVisit: (v: Omit<Visit, "at">) => void;
  clearHistory: () => void;

  collections: C.UserCollection[];
  /** Returns the new collection's id. */
  createCollection: (name: string, placeIds?: string[]) => string;
  renameCollection: (id: string, name: string) => void;
  deleteCollection: (id: string) => void;
  togglePlaceInCollection: (id: string, placeId: string) => void;
  movePlaceInCollection: (id: string, placeId: string, delta: -1 | 1) => void;
  clearCollections: () => void;

  wikimedia: WikimediaService;
  cityName: (cityId: string | null) => string | null;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside AppProvider");
  return v;
}

const wikimedia = new WikimediaService();

export function AppProvider({ children }: { children: ReactNode }) {
  const [loadState, setLoadState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [dataset, setDataset] = useState<Dataset | null>(null);

  const initialView = load(KEYS.view, { cityId: "zurich", year: nowYear() as number | null });
  const [cityId, setCityId] = useState<string>(initialView.cityId);
  const [year, setYear] = useState<number | null>(initialView.year);
  const [focusRequest, setFocusRequest] = useState(0);
  const [filter, setFilter] = useState<Filter>(defaultFilter());
  const [prefs, setPrefsState] = useState<Preferences>(() => load(KEYS.prefs, DEFAULT_PREFS));
  const [saved, setSaved] = useState<SavedPlace[]>(() => loadArray(KEYS.saved));
  const [collections, setCollections] = useState<C.UserCollection[]>(() => {
    try { return C.sanitize(JSON.parse(localStorage.getItem(KEYS.collections) ?? "[]")); } catch { return []; }
  });
  const [visits, setVisits] = useState<Visit[]>(() => {
    const all = loadArray<Visit>(KEYS.visits);
    const old = new Set(expired(all, load(KEYS.prefs, DEFAULT_PREFS).historyRetentionDays));
    return all.filter((v) => !old.has(v));
  });

  useEffect(() => {
    let cancelled = false;
    setLoadState({ status: "loading" });
    Promise.all(DATA_FILES.map(async (f) => {
      const res = await fetch(`./data/${f}.json`);
      if (!res.ok) throw new Error(`Could not load ${f}.json (HTTP ${res.status})`);
      return decodeDataset(await res.json());
    }))
      .then((parts) => {
        if (cancelled) return;
        const d = mergeDatasets(parts);
        if (import.meta.env.DEV) {
          const issues = validateDataset(d);
          if (issues.length) console.warn("Dataset validation issues", issues);
        }
        setDataset(d);
        setLoadState({ status: "loaded" });
      })
      .catch((e: unknown) => { if (!cancelled) setLoadState({ status: "failed", message: e instanceof Error ? e.message : String(e) }); });
    return () => { cancelled = true; };
  }, [attempt]);

  useEffect(() => store(KEYS.prefs, prefs), [prefs]);
  useEffect(() => store(KEYS.saved, saved), [saved]);
  useEffect(() => store(KEYS.visits, visits.slice(-500)), [visits]);
  useEffect(() => store(KEYS.collections, collections), [collections]);
  useEffect(() => store(KEYS.view, { cityId, year }), [cityId, year]);
  useEffect(() => {
    const old = new Set(expired(visits, prefs.historyRetentionDays));
    if (old.size) setVisits((vs) => vs.filter((v) => !old.has(v)));
  }, [prefs.historyRetentionDays]); // eslint-disable-line react-hooks/exhaustive-deps

  const placesById = useMemo(() => new Map((dataset?.places ?? []).map((p) => [p.id, p])), [dataset]);
  const eventsById = useMemo(() => new Map((dataset?.events ?? []).map((e) => [e.id, e])), [dataset]);
  const searchIndex = useMemo(() => (dataset ? new SearchIndex(dataset.cities, dataset.places, dataset.events) : null), [dataset]);
  const cities = dataset?.cities ?? [];
  const city = cities.find((c) => c.id === cityId) ?? null;
  const effectiveFilter = useMemo(() => ({ ...filter, year, includeUncertainDates: prefs.showUncertainDates }), [filter, year, prefs.showUncertainDates]);

  const setPrefs = useCallback((p: Partial<Preferences>) => setPrefsState((old) => ({ ...old, ...p })), []);
  const selectCity = useCallback((id: string, focus = true) => {
    setCityId(id);
    if (focus) setFocusRequest((n) => n + 1);
  }, []);
  const cityName = useCallback((id: string | null) => cities.find((c) => c.id === id)?.name ?? null, [cities]);

  const value: AppState = {
    load: loadState, retry: () => setAttempt((n) => n + 1), dataset, placesById, eventsById, searchIndex, cities,
    cityId, city, year, setYear, selectCity, focusRequest, requestFocus: () => setFocusRequest((n) => n + 1),
    filter, setFilter, effectiveFilter, prefs, setPrefs,
    saved,
    isSaved: (id) => saved.some((s) => s.placeId === id),
    toggleSaved: (p) => setSaved((list) => list.some((s) => s.placeId === p.id)
      ? list.filter((s) => s.placeId !== p.id)
      : [{ placeId: p.id, name: p.name, cityName: cityName(p.cityId), savedAt: Date.now() }, ...list]),
    removeSaved: (id) => setSaved((list) => list.filter((s) => s.placeId !== id)),
    clearSaved: () => setSaved([]),
    visits,
    recordVisit: (v) => setVisits((vs) => [...vs, { ...v, at: Date.now() }]),
    clearHistory: () => setVisits([]),
    collections,
    createCollection: (name, placeIds = []) => {
      const id = C.newId();
      setCollections((l) => C.createCollection(l, name, placeIds, Date.now(), id));
      return id;
    },
    renameCollection: (id, name) => setCollections((l) => C.renameCollection(l, id, name)),
    deleteCollection: (id) => setCollections((l) => C.deleteCollection(l, id)),
    togglePlaceInCollection: (id, placeId) => setCollections((l) => C.togglePlace(l, id, placeId)),
    movePlaceInCollection: (id, placeId, delta) => setCollections((l) => C.movePlace(l, id, placeId, delta)),
    clearCollections: () => setCollections([]),
    wikimedia, cityName,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
