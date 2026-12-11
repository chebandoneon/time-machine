import { distance } from "./geo";
import { Coordinate, Dataset, HistoricalEvent, Place } from "./model";
import { eventCoordinate } from "./query";

export interface TourStop { kind: "place" | "event"; id: string; title: string; coordinate: Coordinate; note: string | null; place?: Place; event?: HistoricalEvent }
export interface Tour { id: string; title: string; stops: TourStop[]; skipped: number; legs: number[]; totalMeters: number; walkable: boolean }

/** Tours are "walkable" when no leg is longer than this (straight line). */
export const WALKABLE_LEG_M = 5000;

/** "collection:<id>" (editorial) or "mine:<id>" (personal). */
export function buildTour(ref: string, d: Dataset, mine: { id: string; name: string; placeIds: string[] }[]): Tour | null {
  const [kind, id] = [ref.slice(0, ref.indexOf(":")), ref.slice(ref.indexOf(":") + 1)];
  const places = new Map(d.places.map((p) => [p.id, p]));
  const events = new Map(d.events.map((e) => [e.id, e]));
  let title: string;
  let items: { kind: "place" | "event"; id: string; note: string | null }[];
  if (kind === "collection") {
    const c = d.collections.find((x) => x.id === id);
    if (!c) return null;
    title = c.title; items = c.items;
  } else if (kind === "mine") {
    const c = mine.find((x) => x.id === id);
    if (!c) return null;
    title = c.name; items = c.placeIds.map((p) => ({ kind: "place" as const, id: p, note: null }));
  } else return null;

  const stops: TourStop[] = [];
  let skipped = 0;
  for (const it of items) {
    if (it.kind === "place") {
      const p = places.get(it.id);
      if (p) stops.push({ kind: "place", id: p.id, title: p.name, coordinate: p.coordinate, note: it.note, place: p }); else skipped++;
    } else {
      const e = events.get(it.id);
      const c = e ? eventCoordinate(e, places) : null;
      // An event without a known location cannot be a stop on a map tour.
      if (e && c) stops.push({ kind: "event", id: e.id, title: e.title, coordinate: c, note: it.note, event: e }); else skipped++;
    }
  }
  const legs = stops.slice(1).map((s, i) => distance(stops[i].coordinate, s.coordinate));
  const totalMeters = legs.reduce((a, b) => a + b, 0);
  return { id: ref, title, stops, skipped, legs, totalMeters, walkable: stops.length > 1 && legs.every((l) => l <= WALKABLE_LEG_M) };
}

/** Rough walking time at 4.5 km/h along straight lines (real routes are longer). */
export const walkingMinutes = (m: number) => Math.max(1, Math.round(m / 75));
