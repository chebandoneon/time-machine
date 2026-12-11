import { Bookmark, Clock, Database, Info, ShieldCheck, Trash2, HardDriveDownload, FolderPlus, Library } from "lucide-react";
import { navigate } from "../state/router";
import { useEffect, useMemo, useState } from "react";
import { formatYear } from "../core/dates";
import { categoryCounts, recents } from "../core/history";
import { CATEGORY_NAMES } from "../core/model";
import { config } from "../config";
import { href } from "../state/router";
import { DATA_FILES, MapLayer, useApp } from "../state/store";
import { LinkRow } from "../ui/common";
import { availableLayers, LAYERS, resolveLayer } from "../ui/layers";
import { Section } from "../ui/kit";

const ago = (ms: number) => {
  const m = Math.round((Date.now() - ms) / 60000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export function Profile() {
  const app = useApp();
  const { prefs, setPrefs, dataset } = app;
  const recent = useMemo(() => recents(app.visits, 12), [app.visits]);
  const interests = useMemo(() => categoryCounts(app.visits, app.placesById).slice(0, 5), [app.visits, app.placesById]);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [offline, setOffline] = useState<{ sw: boolean; cached: number | null; busy: boolean; msg: string }>({ sw: false, cached: null, busy: false, msg: "" });

  const refreshOffline = async () => {
    const sw = !!navigator.serviceWorker?.controller;
    let cached: number | null = null;
    if ("caches" in window) {
      cached = 0;
      for (const k of await caches.keys()) cached += (await (await caches.open(k)).keys()).length;
    }
    setOffline((o) => ({ ...o, sw, cached }));
  };
  useEffect(() => { refreshOffline(); }, []);

  const saveOffline = async () => {
    if (!("caches" in window)) return;
    setOffline((o) => ({ ...o, busy: true, msg: "" }));
    try {
      const c = await caches.open("tm-data");
      await c.addAll(DATA_FILES.map((f) => `./data/${f}.json`));
      setOffline((o) => ({ ...o, msg: "Records saved on this device." }));
    } catch (e) { setOffline((o) => ({ ...o, msg: `Could not save: ${e instanceof Error ? e.message : e}` })); }
    setOffline((o) => ({ ...o, busy: false })); refreshOffline();
  };
  const clearImages = async () => {
    if ("caches" in window) await caches.delete("tm-images");
    setOffline((o) => ({ ...o, msg: "Cached images removed." })); refreshOffline();
  };
  const ask = (id: string, action: () => void) => (confirm === id ? (action(), setConfirm(null)) : setConfirm(id));

  return (
    <div className="content">
      <div className="screen-title"><h1>Profile</h1><span className="small muted">Stored on this device only</span></div>

      <Section title={`Saved places (${app.saved.length})`}>
        {app.saved.length === 0 ? <div className="card muted small"><Bookmark size={16} /> Tap the bookmark on a place to save it here.</div> : (
          <ul className="list">
            {app.saved.map((s) => (
              <li key={s.placeId} className="row">
                <a className="list-item grow" href={href("place", s.placeId)}>
                  <div className="grow"><div className="title">{s.name}</div><div className="small muted">{[s.cityName, `saved ${ago(s.savedAt)}`].filter(Boolean).join(" · ")}</div></div>
                </a>
                <button className="icon-btn" onClick={() => app.removeSaved(s.placeId)} aria-label={`Remove ${s.name}`}><Trash2 size={18} /></button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title={`My collections (${app.collections.length})`}>
        {app.collections.length > 0 && (
          <ul className="list" style={{ marginBottom: 10 }}>
            {app.collections.map((c) => <li key={c.id}><LinkRow to={href("my", c.id)} title={c.name} subtitle={`${c.placeIds.length} ${c.placeIds.length === 1 ? "place" : "places"}`} icon={<Library size={20} className="faint" />} /></li>)}
          </ul>
        )}
        <form className="row gap8" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const name = (f.elements.namedItem("name") as HTMLInputElement).value; if (name.trim()) { navigate(href("my", app.createCollection(name))); } }}>
          <input className="input grow" name="name" placeholder="New collection, e.g. “Rome in a day”" aria-label="New collection name" maxLength={80} />
          <button className="btn" type="submit"><FolderPlus size={16} />Create</button>
        </form>
      </Section>

      <Section title="Recently viewed">
        {recent.length === 0 ? <div className="card muted small"><Clock size={16} /> Places, events and cities you open appear here.</div> : (
          <ul className="list">
            {recent.map((v) => (
              <li key={`${v.kind}:${v.id}`}>
                <a className="list-item" href={v.kind === "city" ? href("explore") : href(v.kind, v.id)} onClick={() => { if (v.kind === "city") app.selectCity(v.id); }}>
                  <div className="grow"><div className="title">{v.title}</div>
                    <div className="small muted">{v.kind}{v.year !== null ? ` · viewed at ${formatYear(v.year)}` : ""} · {ago(v.at)}</div></div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {interests.length > 0 && (
        <Section title="Your interests">
          <div className="row wrap gap8">{interests.map(([c, n]) => <a key={c} className="chip" href={href("category", c)}>{CATEGORY_NAMES[c]} · {n}</a>)}</div>
          <p className="tiny faint" style={{ marginTop: 6 }}>Counted from your viewing history on this device.</p>
        </Section>
      )}

      <Section title="Preferences">
        <div className="card">
          <label className="field"><span>Base map</span>
            <select className="input" value={resolveLayer(prefs.mapLayer, config.cartoApiKey)} onChange={(e) => setPrefs({ mapLayer: e.target.value as MapLayer })}>
              {availableLayers(config.cartoApiKey).map((l) => <option key={l} value={l}>{LAYERS[l].name}</option>)}
            </select>
          </label>
          <label className="toggle" style={{ marginTop: 8 }}><input type="checkbox" checked={prefs.showUncertainDates} onChange={(e) => setPrefs({ showUncertainDates: e.target.checked })} />
            <div className="grow"><div>Show uncertain dates</div><div className="small muted">Include places that may or may not have stood in the selected year.</div></div></label>
          <label className="toggle"><input type="checkbox" checked={prefs.showUncertaintyCircles} onChange={(e) => setPrefs({ showUncertaintyCircles: e.target.checked })} />
            <div className="grow"><div>Location uncertainty circles</div></div></label>
          <label className="toggle"><input type="checkbox" checked={prefs.showEvents} onChange={(e) => setPrefs({ showEvents: e.target.checked })} />
            <div className="grow"><div>Events on the map</div></div></label>
          <label className="field" style={{ marginTop: 8 }}><span>Event window on the map: ±{prefs.eventWindowYears} years</span>
            <input className="slider" type="range" min={0} max={200} step={5} value={prefs.eventWindowYears} onChange={(e) => setPrefs({ eventWindowYears: Number(e.target.value) })} /></label>
          <label className="toggle"><input type="checkbox" checked={prefs.loadOnlineContent} onChange={(e) => setPrefs({ loadOnlineContent: e.target.checked })} />
            <div className="grow"><div>Load online content</div><div className="small muted">Wikipedia summaries and Wikimedia Commons images. Off: curated records only, no requests to Wikimedia.</div></div></label>
        </div>
      </Section>

      <Section title="Offline">
        <div className="card stack small">
          <div className="row gap8"><Database size={16} className="faint" /><div>Dataset {dataset?.metadata.datasetVersion}: {dataset?.places.length} places, {dataset?.events.length} events, {dataset?.civilizations.length} civilizations.</div></div>
          <div className="muted">{offline.sw ? "Offline mode is active: the app and records open without a connection." : "Offline mode starts after the app is installed or reloaded once over HTTPS."}{offline.cached !== null ? ` ${offline.cached} files cached.` : ""} Map tiles need a connection.</div>
          <div className="btn-row">
            <button className="btn small" onClick={saveOffline} disabled={offline.busy || !("caches" in window)}><HardDriveDownload size={15} />Save records offline</button>
            <button className="btn small" onClick={clearImages}>Clear cached images</button>
          </div>
          {offline.msg && <div role="status">{offline.msg}</div>}
        </div>
      </Section>

      <Section title="Privacy">
        <div className="card stack small">
          <div className="row gap8"><ShieldCheck size={16} className="faint" /><div>No account, no tracking, no analytics. Saved places, collections, history and preferences stay in this browser's storage. Your location is only used on the device when you tap “What stood here?”.</div></div>
          <label className="field"><span>Keep viewing history</span>
            <select className="input" value={prefs.historyRetentionDays} onChange={(e) => setPrefs({ historyRetentionDays: Number(e.target.value) })}>
              <option value={0}>Until I clear it</option><option value={1}>1 day</option><option value={7}>7 days</option><option value={30}>30 days</option>
            </select>
          </label>
          <div className="btn-row">
            <button className="btn small danger" onClick={() => ask("history", app.clearHistory)}>{confirm === "history" ? "Tap again to clear history" : `Clear history (${app.visits.length})`}</button>
            <button className="btn small danger" onClick={() => ask("saved", app.clearSaved)} disabled={!app.saved.length}>{confirm === "saved" ? "Tap again to remove all" : "Remove saved places"}</button>
            <button className="btn small danger" onClick={() => ask("collections", app.clearCollections)} disabled={!app.collections.length}>{confirm === "collections" ? "Tap again to delete all" : "Delete my collections"}</button>
            <button className="btn small danger" onClick={() => ask("all", () => { localStorage.clear(); if ("caches" in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))); location.reload(); })}>
              {confirm === "all" ? "Tap again to erase everything" : "Erase all local data"}</button>
          </div>
        </div>
      </Section>

      <Section title="About">
        <ul className="list">
          <li><LinkRow to={href("about")} title="About the data" subtitle="Evidence classes, sources, licences, AI use" icon={<Info size={20} className="faint" />} /></li>
        </ul>
        <p className="tiny faint" style={{ marginTop: 8 }}>AI historian: {config.isAIConfigured ? "configured" : "not configured (records-only answers)"}.</p>
      </Section>
    </div>
  );
}
