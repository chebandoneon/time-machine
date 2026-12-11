import { AlertTriangle, ImageOff, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatDate, formatYear, HDate } from "../core/dates";
import { cityControlInYear, cityNameInYear, Place } from "../core/model";
import { comparePeriods } from "../core/query";
import { cityStops } from "../core/timescale";
import { attributionLine, CommonsImage, imageYear } from "../core/wikimedia";
import { useApp } from "../state/store";
import { PlaceRow } from "../ui/common";
import { EvidenceBadge, Section } from "../ui/kit";

type Mode = "periods" | "images";

export function Compare({ params }: { params: URLSearchParams }) {
  const placeId = params.get("place");
  const [mode, setMode] = useState<Mode>(placeId ? "images" : "periods");
  return (
    <div className="content">
      <div className="screen-title"><h1>Compare</h1></div>
      <div className="segmented" style={{ marginBottom: 16 }}>
        <button aria-pressed={mode === "periods"} onClick={() => setMode("periods")}>Two years</button>
        <button aria-pressed={mode === "images"} onClick={() => setMode("images")}>Then &amp; now images</button>
      </div>
      {mode === "periods" ? <ComparePeriods /> : <CompareImages initialPlaceId={placeId} />}
    </div>
  );
}

function ComparePeriods() {
  const { dataset, cities, cityId } = useApp();
  const stops = useMemo(() => cityStops(), []);
  const [city, setCity] = useState(cityId);
  const [a, setA] = useState(1500);
  const [b, setB] = useState(stops[stops.length - 1]);
  if (!dataset) return null;
  const c = cities.find((x) => x.id === city)!;
  const result = comparePeriods(dataset.places.filter((p) => p.cityId === city), a, b);
  const yearSelect = (value: number, set: (n: number) => void, label: string) => (
    <label className="field grow"><span>{label}</span>
      <select className="input" value={value} onChange={(e) => set(Number(e.target.value))}>
        {stops.map((s) => <option key={s} value={s}>{formatYear(s)}</option>)}
      </select>
    </label>
  );
  const side = (y: number) => {
    const ctl = cityControlInYear(c, y);
    return (
      <div className="card grow">
        <div className="year-display" style={{ fontSize: "1.3rem" }}>{formatYear(y)}</div>
        <div className="small"><b>{cityNameInYear(c, y)}</b></div>
        <div className="small muted">{ctl.length ? ctl.map((x) => x.polity).join(" / ") : "No ruling power recorded"}</div>
        {ctl[0] && <div style={{ marginTop: 4 }}><EvidenceBadge evidence={ctl[0].evidence} compact /></div>}
      </div>
    );
  };
  const group = (title: string, places: Place[], note: string) => places.length > 0 && (
    <Section title={`${title} (${places.length})`}>
      <p className="small muted" style={{ marginTop: -4 }}>{note}</p>
      <ul className="list">{places.map((p) => <li key={p.id}><PlaceRow place={p} /></li>)}</ul>
    </Section>
  );
  return (
    <>
      <div className="chips" style={{ marginBottom: 12 }}>
        {cities.map((x) => <button key={x.id} className="chip" aria-pressed={city === x.id} onClick={() => setCity(x.id)}>{x.name}</button>)}
      </div>
      <div className="row gap8">{yearSelect(a, setA, "Earlier")}{yearSelect(b, setB, "Later")}</div>
      <div className="row gap8" style={{ marginTop: 12, alignItems: "stretch" }}>{side(Math.min(a, b))}{side(Math.max(a, b))}</div>
      {a === b && <p className="muted" style={{ marginTop: 12 }}>Pick two different years.</p>}
      {a !== b && <>
        {group("Appeared", result.appeared, `Built or founded between ${formatYear(result.earlierYear)} and ${formatYear(result.laterYear)}.`)}
        {group("Disappeared", result.disappeared, `Standing in ${formatYear(result.earlierYear)}, gone by ${formatYear(result.laterYear)}.`)}
        {group("Stood in both years", result.persisted, "Present at both dates (it may have changed a lot in between).")}
        {group("Cannot say", result.uncertain, "Dates too uncertain to classify honestly at one of the two years.")}
        {result.appeared.length + result.disappeared.length + result.persisted.length + result.uncertain.length === 0 &&
          <p className="muted" style={{ marginTop: 16 }}>No curated place in {c.name} stood at either date.</p>}
      </>}
    </>
  );
}

type Shot = { img: CommonsImage; year: HDate | null };

function CompareImages({ initialPlaceId }: { initialPlaceId: string | null }) {
  const { dataset, placesById, wikimedia, prefs, cityId } = useApp();
  const initial = initialPlaceId ? placesById.get(initialPlaceId) : undefined;
  const candidates = useMemo(() => (dataset?.places ?? []).filter((p) => p.wikipedia && !p.isLost && p.cityId === (initial?.cityId ?? cityId)), [dataset, initial, cityId]);
  const [placeId, setPlaceId] = useState(initial?.id ?? candidates[0]?.id ?? "");
  const place = placesById.get(placeId);
  const [query, setQuery] = useState(place?.name ?? "");
  const [state, setState] = useState<{ status: "idle" | "loading" | "done" | "error"; shots: Shot[]; error?: string }>({ status: "idle", shots: [] });
  const [pick, setPick] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [view, setView] = useState<"slider" | "side" | "overlay">("slider");

  useEffect(() => { if (place) setQuery(place.name); }, [placeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const search = async () => {
    if (!query.trim()) return;
    setState({ status: "loading", shots: [] }); setPick({ a: null, b: null });
    try {
      const imgs = await wikimedia.searchImages(query.trim(), 30, 1024);
      const shots = imgs.map((img) => ({ img, year: imageYear(img) })).sort((x, y) => (x.year?.y ?? 9999) - (y.year?.y ?? 9999));
      setState({ status: "done", shots });
      const dated = shots.map((s, i) => [s, i] as const).filter(([s]) => s.year);
      if (dated.length >= 2) setPick({ a: dated[0][1], b: dated[dated.length - 1][1] });
    } catch (e) { setState({ status: "error", shots: [], error: e instanceof Error ? e.message : String(e) }); }
  };

  const choose = (i: number) => setPick((p) => p.a === null || (p.a !== null && p.b !== null) ? { a: i, b: null } : p.a === i ? { a: null, b: null } : { a: p.a, b: i });
  const A = pick.a !== null ? state.shots[pick.a] : null, B = pick.b !== null ? state.shots[pick.b] : null;
  const label = (s: Shot) => (s.year ? formatDate(s.year) : "Date unknown");

  if (!prefs.loadOnlineContent) return <div className="notice"><ImageOff size={18} />Image comparison uses freely licensed photographs from Wikimedia Commons. Online content is switched off in Profile → Preferences.</div>;

  return (
    <>
      <p className="small muted">Freely licensed photographs and artworks from Wikimedia Commons (public domain, CC0, CC BY, CC BY-SA only). Dates come from the file descriptions and may be approximate. The images are not aligned to each other; viewpoints differ.</p>
      <div className="row gap8" style={{ marginTop: 8 }}>
        <label className="field grow"><span>Place</span>
          <select className="input" value={placeId} onChange={(e) => setPlaceId(e.target.value)}>
            {candidates.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            {initial && !candidates.includes(initial) && <option value={initial.id}>{initial.name}</option>}
          </select>
        </label>
      </div>
      <form className="row gap8" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); search(); }}>
        <input className="input grow" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search Commons" aria-label="Image search" />
        <button className="btn primary" type="submit" disabled={state.status === "loading"}><Search size={16} />Find</button>
      </form>

      {state.status === "loading" && <div className="row gap8 muted" style={{ marginTop: 16 }}><div className="spinner" />Searching Wikimedia Commons…</div>}
      {state.status === "error" && <div className="notice error" style={{ marginTop: 16 }}><AlertTriangle size={18} /><div>Wikimedia Commons could not be reached ({state.error}). Check the connection and try again.</div></div>}
      {state.status === "done" && state.shots.length === 0 && <p className="muted" style={{ marginTop: 16 }}>No freely licensed images found for “{query}”.</p>}

      {A && B && (
        <Section title="Comparison">
          <div className="segmented" style={{ marginBottom: 10 }}>
            <button aria-pressed={view === "slider"} onClick={() => setView("slider")}>Slider</button>
            <button aria-pressed={view === "side"} onClick={() => setView("side")}>Side by side</button>
            <button aria-pressed={view === "overlay"} onClick={() => setView("overlay")}>Overlay</button>
          </div>
          {view === "slider" && <BeforeAfter a={A} b={B} labelA={label(A)} labelB={label(B)} />}
          {view === "side" && (
            <div className="side">
              <figure><img src={A.img.thumbnailURL ?? A.img.imageURL} alt={A.img.objectName ?? "Earlier image"} /><span className="label">{label(A)}</span></figure>
              <figure><img src={B.img.thumbnailURL ?? B.img.imageURL} alt={B.img.objectName ?? "Later image"} /><span className="label">{label(B)}</span></figure>
            </div>
          )}
          {view === "overlay" && <Overlay a={A} b={B} labelA={label(A)} labelB={label(B)} />}
          <ol className="small muted" style={{ paddingLeft: 18, marginTop: 10 }}>
            {[A, B].map((s, i) => <li key={i}>{label(s)}: {s.img.descriptionPageURL ? <a href={s.img.descriptionPageURL} target="_blank" rel="noopener noreferrer">{attributionLine(s.img)}</a> : attributionLine(s.img)}</li>)}
          </ol>
        </Section>
      )}

      {state.shots.length > 0 && (
        <Section title="Choose two images">
          <p className="small muted" style={{ marginTop: -4 }}>Tap one for “then” (A), another for “now” (B).</p>
          <div className="thumbs">
            {state.shots.map((s, i) => (
              <button key={s.img.fileName} className={pick.a === i ? "a" : pick.b === i ? "b" : ""} onClick={() => choose(i)} aria-pressed={pick.a === i || pick.b === i} aria-label={`${s.img.objectName ?? s.img.fileName}, ${label(s)}`}>
                <img src={s.img.thumbnailURL ?? s.img.imageURL} alt="" loading="lazy" />
                {(pick.a === i || pick.b === i) && <span className="pick" style={{ background: pick.a === i ? "var(--ev-documented)" : "var(--accent)" }}>{pick.a === i ? "A" : "B"}</span>}
                <span className="yr">{label(s)}</span>
              </button>
            ))}
          </div>
        </Section>
      )}
    </>
  );
}

function BeforeAfter({ a, b, labelA, labelB }: { a: Shot; b: Shot; labelA: string; labelB: string }) {
  const [pos, setPos] = useState(50);
  const box = useRef<HTMLDivElement>(null);
  const move = (clientX: number) => {
    const r = box.current?.getBoundingClientRect(); if (!r) return;
    setPos(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };
  return (
    <>
      <div className="ba" ref={box}
        onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); move(e.clientX); }}
        onPointerMove={(e) => { if (e.buttons) move(e.clientX); }}>
        <img src={b.img.thumbnailURL ?? b.img.imageURL} alt={b.img.objectName ?? "Later image"} draggable={false} />
        <img src={a.img.thumbnailURL ?? a.img.imageURL} alt={a.img.objectName ?? "Earlier image"} draggable={false} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
        <div className="divider" style={{ left: `${pos}%` }} />
        <span className="label" style={{ left: 8 }}>{labelA}</span>
        <span className="label" style={{ right: 8 }}>{labelB}</span>
      </div>
      <input className="slider" type="range" min={0} max={100} value={Math.round(pos)} onChange={(e) => setPos(Number(e.target.value))} aria-label="Before/after position" />
    </>
  );
}

function Overlay({ a, b, labelA, labelB }: { a: Shot; b: Shot; labelA: string; labelB: string }) {
  const [opacity, setOpacity] = useState(50);
  return (
    <>
      <div className="ba">
        <img src={a.img.thumbnailURL ?? a.img.imageURL} alt={a.img.objectName ?? "Earlier image"} />
        <img src={b.img.thumbnailURL ?? b.img.imageURL} alt={b.img.objectName ?? "Later image"} style={{ opacity: opacity / 100 }} />
        <span className="label" style={{ left: 8 }}>{labelA}</span>
        <span className="label" style={{ right: 8 }}>{labelB} · {opacity}%</span>
      </div>
      <input className="slider" type="range" min={0} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} aria-label="Opacity of the later image" />
    </>
  );
}
