import { useMemo, useState } from "react";
import { contains, endYear, formatRange, formatYear } from "../core/dates";
import { cityControlInYear, cityNameInYear, REGION_NAMES, REGIONS } from "../core/model";
import { TimeScale } from "../core/timescale";
import { href } from "../state/router";
import { useApp } from "../state/store";
import { erasAt, EventRow, LinkRow, TimeSlider } from "../ui/common";
import { EvidenceBadge, Section } from "../ui/kit";

export function Timeline() {
  const { dataset, year: mapYear, setYear: setMapYear, cities, selectCity } = useApp();
  // The timeline has its own year (defaulting to the map's), so browsing it does not move the map.
  const [year, setYear] = useState<number>(mapYear ?? 1500);
  const [span, setSpan] = useState(50);
  const scale = useMemo(() => TimeScale.global(), []);
  if (!dataset) return null;

  const eras = erasAt(dataset.periods, year);
  const civs = dataset.civilizations.filter((c) => contains(c.range, year));
  const events = dataset.events
    .filter((e) => e.date.start.y <= year + span && (e.date.end ? e.date.end.y : e.date.start.y) >= year - span)
    .sort((a, b) => a.date.start.y - b.date.start.y);
  const lanes = dataset.periods.slice().sort((a, b) => a.range.start.y - b.range.start.y);

  return (
    <div className="content">
      <div className="screen-title"><h1>Timeline</h1><span className="muted small">3000 BCE – today</span></div>
      <div className="card">
        <TimeSlider year={year} onChange={(y) => setYear(y ?? 1500)} dataset={dataset} />
        <div className="btn-row" style={{ marginTop: 10 }}>
          <a className="btn small primary" href={href("explore")} onClick={() => setMapYear(year)}>See {formatYear(year)} on the map</a>
        </div>
      </div>

      <Section title="Eras">
        <div className="periodbar card" aria-label="Periods">
          {lanes.map((p) => {
            const a = scale.positionOf(Math.max(p.range.start.y, scale.minYear)), b = scale.positionOf(Math.min(endYear(p.range), scale.maxYear));
            const on = contains(p.range, year);
            return (
              <button key={p.id} className={`lane ${on ? "on" : ""}`} onClick={() => setYear(Math.round((p.range.start.y + endYear(p.range)) / 2))} title={`${p.name}: ${formatRange(p.range)}`}>
                <span className="bar" style={{ left: `${a * 100}%`, width: `${Math.max(1.5, (b - a) * 100)}%` }} />
                {/* Labels sit beside the bar, flipped to the left when the bar is near the right edge. */}
                <span className="label" style={a > 0.55 ? { right: `${(1 - b) * 100}%`, textAlign: "right" } : { left: `${a * 100}%` }}>{p.name}</span>
              </button>
            );
          })}
          <div className="cursor" style={{ left: `${scale.positionOf(year) * 100}%` }} aria-hidden />
        </div>
        {eras.length > 0 ? eras.map((e) => (
          <div key={e.id} className="card" style={{ marginTop: 8 }}>
            <div className="row spread"><b>{e.name}</b><span className="small faint">{formatRange(e.range)}</span></div>
            <div className="small muted">{e.summary}</div>
            <div className="tiny faint">{e.region}</div>
          </div>
        )) : <p className="muted small">No era in the records spans {formatYear(year)}.</p>}
        <p className="tiny faint" style={{ marginTop: 6 }}>Era boundaries are conventions used by historians, not sharp breaks; they differ by region.</p>
      </Section>

      <Section title={`The four cities in ${formatYear(year)}`}>
        <ul className="list">
          {cities.map((c) => {
            const control = cityControlInYear(c, year);
            const name = cityNameInYear(c, year);
            return (
              <li key={c.id}>
                <a className="list-item" href={href("explore")} onClick={() => { setMapYear(year); selectCity(c.id); }}>
                  <div className="grow">
                    <div className="title">{name}{name !== c.name && <span className="muted small"> · today {c.name}</span>}</div>
                    <div className="small muted">{control.length ? control.map((x) => x.polity).join(" / ") : "No ruling power recorded"}</div>
                  </div>
                  {control[0] && <EvidenceBadge evidence={control[0].evidence} compact />}
                </a>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title={`Civilizations active in ${formatYear(year)}`}>
        {civs.length === 0 ? <p className="muted">None of the recorded civilizations spans this year.</p> : REGIONS.map((r) => {
          const inRegion = civs.filter((c) => c.regions.includes(r));
          if (!inRegion.length) return null;
          return (
            <div key={r} style={{ marginBottom: 12 }}>
              <div className="small" style={{ fontWeight: 700, marginBottom: 4 }}>{REGION_NAMES[r]}</div>
              <ul className="list">
                {inRegion.map((c) => (
                  <li key={c.id} className="list-item" style={{ cursor: "default", alignItems: "flex-start" }}>
                    <div className="grow">
                      <div className="row spread gap8"><span className="title">{c.name}</span><EvidenceBadge evidence={c.evidence} compact /></div>
                      <div className="small faint">{formatRange(c.range)}{c.capitalName ? ` · capital ${c.capitalName}` : ""}</div>
                      <div className="small muted">{c.summary}</div>
                      <div className="tiny faint">Extent: {c.geographicalExtent}</div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <p className="tiny faint">Extents are described in words. No borders are drawn because reliable boundary data is not part of these records.</p>
      </Section>

      <Section title="Events">
        <div className="segmented" style={{ marginBottom: 10 }}>
          {[25, 50, 100, 250].map((w) => <button key={w} aria-pressed={span === w} onClick={() => setSpan(w)}>±{w} yrs</button>)}
        </div>
        {events.length === 0 ? <p className="muted">No recorded events within ±{span} years.</p>
          : <ul className="list">{events.map((e) => <li key={e.id}><EventRow event={e} detail={`${formatRange(e.date)}${e.cityId ? ` · ${cities.find((c) => c.id === e.cityId)?.name ?? ""}` : ""}`} /></li>)}</ul>}
      </Section>

      <Section title="Browse"><ul className="list"><li><LinkRow to={href("discover")} title="Collections and categories" subtitle="Curated paths through the records" /></li></ul></Section>
    </div>
  );
}
