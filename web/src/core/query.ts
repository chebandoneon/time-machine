import { contains, definitelyContains, earliestPossible, HRange, latestPossible, possiblyContains } from "./dates";
import { bboxContains, boundingBox, distance } from "./geo";
import {
  allCategories, Coordinate, Evidence, evidenceRank, HistoricalEvent, Phase, Place, PlaceCategory,
} from "./model";

/** What can honestly be said about a record in a year, given date uncertainty. */
export type TemporalStatus = "present" | "uncertain" | "not_yet" | "gone";
export const isVisibleStatus = (s: TemporalStatus) => s === "present" || s === "uncertain";

export function temporalStatus(r: HRange, year: number): TemporalStatus {
  if (definitelyContains(r, year)) return "present";
  if (possiblyContains(r, year)) return "uncertain";
  return year < r.start.y ? "not_yet" : "gone";
}

/** The phase active in a year; on overlap the most recently started phase wins. */
export function activePhase(p: Place, year: number): Phase | null {
  let best: Phase | null = null;
  for (const ph of p.phases) {
    if (contains(ph.range, year) && (!best || ph.range.start.y >= best.range.start.y)) best = ph;
  }
  return best;
}

export interface Filter {
  /** null = ignore time. */
  year: number | null;
  /** Empty = all categories. */
  categories: PlaceCategory[];
  /** Hide records weaker than this. */
  weakestEvidence: Evidence;
  includeUncertainDates: boolean;
  cityId: string | null;
  onlyLost: boolean;
}

export const defaultFilter = (overrides: Partial<Filter> = {}): Filter => ({
  year: null, categories: [], weakestEvidence: "speculative_reconstruction", includeUncertainDates: true,
  cityId: null, onlyLost: false, ...overrides,
});

export function matchesPlace(f: Filter, p: Place): boolean {
  if (f.cityId !== null && p.cityId !== f.cityId) return false;
  if (f.onlyLost && !p.isLost) return false;
  if (f.categories.length > 0 && !allCategories(p).some((c) => f.categories.includes(c))) return false;
  if (evidenceRank(p.evidence) > evidenceRank(f.weakestEvidence)) return false;
  if (f.year !== null) {
    const s = temporalStatus(p.existence, f.year);
    if (s === "not_yet" || s === "gone") return false;
    if (s === "uncertain" && !f.includeUncertainDates) return false;
  }
  return true;
}

export function matchesEvent(f: Filter, e: HistoricalEvent, yearWindow = 0): boolean {
  if (f.cityId !== null && e.cityId !== f.cityId) return false;
  if (evidenceRank(e.evidence) > evidenceRank(f.weakestEvidence)) return false;
  if (f.year !== null) {
    const lower = earliestPossible(e.date.start) - yearWindow;
    const upper = (e.date.end ? latestPossible(e.date.end) : latestPossible(e.date.start)) + yearWindow;
    if (f.year < lower || f.year > upper) return false;
  }
  return true;
}

export function activeConstraintCount(f: Filter): number {
  return (f.categories.length > 0 ? 1 : 0) + (f.weakestEvidence !== "speculative_reconstruction" ? 1 : 0)
    + (f.includeUncertainDates ? 0 : 1) + (f.onlyLost ? 1 : 0);
}

/** A place with its status in the selected year: the unit the map draws. */
export interface Snapshot { place: Place; status: TemporalStatus; phase: Phase | null }

export function snapshots(places: Place[], f: Filter): Snapshot[] {
  return places.filter((p) => matchesPlace(f, p)).map((place) =>
    f.year === null
      ? { place, status: "present" as const, phase: null }
      : { place, status: temporalStatus(place.existence, f.year), phase: activePhase(place, f.year) });
}

export function placesNear(point: Coordinate, radiusM: number, places: Place[]): { place: Place; distance: number }[] {
  const box = boundingBox(point, radiusM);
  return places.filter((p) => bboxContains(box, p.coordinate))
    .map((place) => ({ place, distance: distance(point, place.coordinate) }))
    .filter((x) => x.distance <= radiusM)
    .sort((a, b) => a.distance - b.distance);
}

export function eventCoordinate(e: HistoricalEvent, placesById: Map<string, Place>): Coordinate | null {
  return e.coordinate ?? (e.placeId ? placesById.get(e.placeId)?.coordinate ?? null : null);
}

export function eventsNear(point: Coordinate, radiusM: number, events: HistoricalEvent[], placesById: Map<string, Place>) {
  return events.flatMap((event) => {
    const c = eventCoordinate(event, placesById);
    if (!c) return [];
    const d = distance(point, c);
    return d <= radiusM ? [{ event, distance: d }] : [];
  }).sort((a, b) => a.distance - b.distance);
}

export interface PeriodComparison {
  earlierYear: number;
  laterYear: number;
  appeared: Place[];
  disappeared: Place[];
  persisted: Place[];
  /** Too uncertain at one of the two years to classify honestly. */
  uncertain: Place[];
}

export function comparePeriods(places: Place[], yearA: number, yearB: number): PeriodComparison {
  const [early, late] = yearA <= yearB ? [yearA, yearB] : [yearB, yearA];
  const out: PeriodComparison = { earlierYear: early, laterYear: late, appeared: [], disappeared: [], persisted: [], uncertain: [] };
  for (const p of places) {
    const sa = temporalStatus(p.existence, early), sb = temporalStatus(p.existence, late);
    if (sa === "uncertain" || sb === "uncertain") {
      if (isVisibleStatus(sa) || isVisibleStatus(sb)) out.uncertain.push(p);
      continue;
    }
    const a = sa === "present", b = sb === "present";
    if (!a && b) out.appeared.push(p);
    else if (a && !b) out.disappeared.push(p);
    else if (a && b) out.persisted.push(p);
  }
  const byStart = (x: Place, y: Place) => x.existence.start.y - y.existence.start.y;
  out.appeared.sort(byStart); out.disappeared.sort(byStart); out.persisted.sort(byStart); out.uncertain.sort(byStart);
  return out;
}
