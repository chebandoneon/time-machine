import { Footprints, Ghost, Library } from "lucide-react";
import { navigate } from "../state/router";
import { tourLink } from "./MyCollections";
import { useMemo } from "react";
import { CATEGORY_NAMES, PLACE_CATEGORIES, PlaceCategory, allCategories } from "../core/model";
import { href } from "../state/router";
import { useApp } from "../state/store";
import { EventRow, LinkRow, PlaceRow } from "../ui/common";
import { CATEGORY_ICON, categoryColor } from "../ui/icons";
import { Empty, Page, Section } from "../ui/kit";

export function Discover() {
  const { dataset, cities } = useApp();
  const counts = useMemo(() => {
    const m = new Map<PlaceCategory, number>();
    for (const p of dataset?.places ?? []) for (const c of allCategories(p)) m.set(c, (m.get(c) ?? 0) + 1);
    return m;
  }, [dataset]);
  if (!dataset) return null;
  const lost = dataset.places.filter((p) => p.isLost).length;
  const themes = [...new Set(dataset.collections.map((c) => c.theme))];

  return (
    <div className="content">
      <div className="screen-title"><h1>Discover</h1></div>

      <Section title="Collections">
        {themes.map((t) => (
          <div key={t} style={{ marginBottom: 12 }}>
            <div className="small" style={{ fontWeight: 700, marginBottom: 4 }}>{t}</div>
            <ul className="list">
              {dataset.collections.filter((c) => c.theme === t).map((c) => (
                <li key={c.id}><LinkRow to={href("collection", c.id)} title={c.title} subtitle={`${c.subtitle} · ${c.items.length} stops`}
                  icon={<span className="cat-icon" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Library size={18} /></span>} /></li>
              ))}
            </ul>
          </div>
        ))}
      </Section>

      <Section title="Categories">
        <div className="grid2">
          {PLACE_CATEGORIES.filter((c) => counts.get(c)).map((c) => {
            const [Icon] = CATEGORY_ICON[c];
            return (
              <a key={c} className="tile" href={href("category", c)}>
                <span className="cat-icon" style={{ background: categoryColor(c) }}><Icon size={18} /></span>
                <span className="title">{CATEGORY_NAMES[c]}</span>
                <span className="small faint">{counts.get(c)} places</span>
              </a>
            );
          })}
        </div>
      </Section>

      <Section title="Cities">
        <ul className="list">
          {cities.map((c) => <li key={c.id}><LinkRow to={`${href("category", "all")}?city=${c.id}`} title={c.name} subtitle={`${c.country} · ${dataset.places.filter((p) => p.cityId === c.id).length} places`} /></li>)}
          <li><LinkRow to={href("category", "lost")} title="Lost places" subtitle={`${lost} buildings and sites that no longer stand`} icon={<span className="cat-icon" style={{ background: "#6a6a6a" }}><Ghost size={18} /></span>} /></li>
        </ul>
      </Section>
    </div>
  );
}

export function CollectionPage({ id }: { id: string }) {
  const { dataset, placesById, eventsById } = useApp();
  const col = dataset?.collections.find((c) => c.id === id);
  if (!col) return <Page title="Not found" fallback={href("discover")}><Empty title="Collection not found" /></Page>;
  return (
    <Page title={col.title} fallback={href("discover")}>
      <div className="overline">{col.theme}</div>
      <h1>{col.title}</h1>
      <p className="muted">{col.subtitle}</p>
      <div className="btn-row"><button className="btn primary" onClick={() => navigate(tourLink(`collection:${col.id}`))}><Footprints size={16} />Tour on the map</button></div>
      <ol className="list" style={{ marginTop: 16 }}>
        {col.items.map((it, i) => {
          const p = it.kind === "place" ? placesById.get(it.id) : undefined;
          const e = it.kind === "event" ? eventsById.get(it.id) : undefined;
          return (
            <li key={`${it.kind}:${it.id}`}>
              {p && <PlaceRow place={p} />}
              {e && <EventRow event={e} />}
              {!p && !e && <div className="list-item faint">Stop {i + 1}: record “{it.id}” is missing from the dataset.</div>}
              {it.note && <div className="small muted" style={{ padding: "0 14px 12px 62px" }}>{it.note}</div>}
            </li>
          );
        })}
      </ol>
    </Page>
  );
}

/** `id` is a category, "lost", or "all" (with ?city=). */
export function CategoryPage({ id }: { id: string }) {
  const { dataset, cities, cityName } = useApp();
  const cityParam = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("city");
  if (!dataset) return null;
  const isCategory = (PLACE_CATEGORIES as readonly string[]).includes(id);
  const places = dataset.places
    .filter((p) => (id === "lost" ? p.isLost : id === "all" ? true : isCategory && allCategories(p).includes(id as PlaceCategory)))
    .filter((p) => !cityParam || p.cityId === cityParam)
    .sort((a, b) => a.existence.start.y - b.existence.start.y);
  const title = id === "lost" ? "Lost places" : id === "all" ? (cityName(cityParam) ?? "All places") : isCategory ? CATEGORY_NAMES[id as PlaceCategory] : "Not found";
  const groups = cities.map((c) => ({ city: c, places: places.filter((p) => p.cityId === c.id) })).filter((g) => g.places.length);
  return (
    <Page title={title} fallback={href("discover")}>
      <h1>{title}</h1>
      <p className="muted small">{places.length} places, oldest first</p>
      {places.length === 0 && <Empty title="No places in this group" />}
      {groups.map((g) => (
        <Section key={g.city.id} title={g.city.name}>
          <ul className="list">{g.places.map((p) => <li key={p.id}><PlaceRow place={p} /></li>)}</ul>
        </Section>
      ))}
    </Page>
  );
}
