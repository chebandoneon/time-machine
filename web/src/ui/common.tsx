import { ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { formatDate, formatRange, formatYear } from "../core/dates";
import { CATEGORY_NAMES, Dataset, HistoricalEvent, Period, Place } from "../core/model";
import { TimeScale, cityStops } from "../core/timescale";
import { href } from "../state/router";
import { CATEGORY_ICON, EVENT_ICON, categoryColor } from "./icons";
import { EvidenceBadge } from "./kit";

export const yearLabel = (y: number | null) => (y === null ? "All periods" : formatYear(y));

/** The period(s) the year falls in, most specific (shortest) first. */
export function erasAt(periods: Period[], year: number): Period[] {
  return periods
    .filter((p) => year >= p.range.start.y && year <= (p.range.end ? p.range.end.y : Infinity))
    .sort((a, b) => ((a.range.end?.y ?? 3000) - a.range.start.y) - ((b.range.end?.y ?? 3000) - b.range.start.y));
}

export function PlaceIcon({ place, size = 36 }: { place: Place; size?: number }) {
  const [Icon] = CATEGORY_ICON[place.category];
  return (
    <span className="cat-icon" style={{ background: categoryColor(place.category), width: size, height: size, opacity: place.isLost ? 0.75 : 1 }} aria-hidden>
      <Icon size={Math.round(size * 0.5)} />
    </span>
  );
}

export function EventIcon({ event, size = 36 }: { event: HistoricalEvent; size?: number }) {
  const [Icon] = EVENT_ICON[event.category];
  return (
    <span className="cat-icon" style={{ background: "var(--bg-sunk)", color: "var(--accent)", width: size, height: size }} aria-hidden>
      <Icon size={Math.round(size * 0.5)} />
    </span>
  );
}

export function PlaceRow({ place, detail, cityName, badge = true }: { place: Place; detail?: string; cityName?: string | null; badge?: boolean }) {
  return (
    <a className="list-item" href={href("place", place.id)}>
      <PlaceIcon place={place} />
      <div className="grow">
        <div className="title ellipsis">{place.name}</div>
        <div className="small muted ellipsis">{detail ?? [formatRange(place.existence), cityName ?? CATEGORY_NAMES[place.category]].filter(Boolean).join(" · ")}</div>
      </div>
      {badge && <EvidenceBadge evidence={place.evidence} compact />}
    </a>
  );
}

export function EventRow({ event, detail }: { event: HistoricalEvent; detail?: string }) {
  return (
    <a className="list-item" href={href("event", event.id)}>
      <EventIcon event={event} />
      <div className="grow">
        <div className="title">{event.title}</div>
        <div className="small muted">{detail ?? formatDate(event.date.start)}</div>
      </div>
      <EvidenceBadge evidence={event.evidence} compact />
    </a>
  );
}

export function LinkRow({ to, title, subtitle, icon }: { to: string; title: string; subtitle?: string; icon?: React.ReactNode }) {
  return (
    <a className="list-item" href={to}>
      {icon}
      <div className="grow"><div className="title">{title}</div>{subtitle && <div className="small muted">{subtitle}</div>}</div>
      <ChevronRight size={18} className="faint" />
    </a>
  );
}

/**
 * Year control: a continuous slider on a non-linear scale (3000 BCE … today) plus the quick-jump
 * stops from the specification. `allowAll` adds an "All periods" choice (year = null).
 */
export function TimeSlider({ year, onChange, dataset, allowAll = false, compact = false, extra, below }: {
  year: number | null; onChange: (y: number | null) => void; dataset: Dataset; allowAll?: boolean; compact?: boolean;
  /** Controls placed beside the year (e.g. play). */ extra?: React.ReactNode;
  /** A line under the era label (e.g. what changed). */ below?: React.ReactNode;
}) {
  const scale = useMemo(() => TimeScale.global(), []);
  const stops = useMemo(() => cityStops(), []);
  const era = year === null ? null : erasAt(dataset.periods, year)[0];
  const pos = year === null ? 1 : scale.positionOf(year);
  return (
    <div>
      <div className="row spread gap8">
        <div className="grow">
          <div className="year-display" aria-live="polite">{yearLabel(year)}</div>
          {!compact && <div className="era ellipsis">{year === null ? "Showing every record regardless of date" : era ? era.name : " "}</div>}
          {below}
        </div>
        {extra}
        {allowAll && (
          <button className="chip" aria-pressed={year === null} onClick={() => onChange(year === null ? scale.snapped(scale.yearAt(pos)) : null)}>All</button>
        )}
      </div>
      <input
        className="slider" type="range" min={0} max={1000} step={1} value={Math.round(pos * 1000)}
        aria-label="Year" aria-valuetext={yearLabel(year)}
        onChange={(e) => onChange(scale.snapped(scale.yearAt(Number(e.target.value) / 1000)))}
      />
      <div className="chips" role="group" aria-label="Jump to year">
        {stops.map((s) => (
          <button key={s} className="chip" style={{ height: 30, fontSize: ".8rem" }} aria-pressed={year === s} onClick={() => onChange(s)}>
            {formatYear(s)}
          </button>
        ))}
      </div>
    </div>
  );
}
