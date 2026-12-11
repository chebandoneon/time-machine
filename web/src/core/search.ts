import type { City, HistoricalEvent, Place } from "./model";

export type SearchHit =
  | { kind: "city"; city: City; score: number }
  | { kind: "place"; place: Place; score: number }
  | { kind: "event"; event: HistoricalEvent; score: number };

export const hitTitle = (h: SearchHit) => (h.kind === "city" ? h.city.name : h.kind === "place" ? h.place.name : h.event.title);
export const hitId = (h: SearchHit) => `${h.kind}:${h.kind === "city" ? h.city.id : h.kind === "place" ? h.place.id : h.event.id}`;

/** Case- and diacritic-insensitive: "Zürich" = "zurich", "Topkapı" = "topkapi", "Straße" = "strasse". */
export function normalize(s: string): string {
  return s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss").replace(/ı/g, "i").trim();
}

interface Entry { make: (score: number) => SearchHit; title: string; isCity: boolean; primary: string; secondary: string[]; body: string }

/** Local search over cities, places (incl. historical names such as Byzantion, Turicum, Serdica) and events. */
export class SearchIndex {
  private entries: Entry[] = [];

  constructor(cities: City[], places: Place[], events: HistoricalEvent[]) {
    for (const c of cities) {
      this.entries.push({ make: (score) => ({ kind: "city", city: c, score }), title: c.name, isCity: true, primary: normalize(c.name),
        secondary: [...c.historicalNames.map((n) => normalize(n.name)), normalize(c.country)], body: normalize(c.summary) });
    }
    for (const p of places) {
      this.entries.push({ make: (score) => ({ kind: "place", place: p, score }), title: p.name, isCity: false, primary: normalize(p.name),
        secondary: [...p.alternateNames, ...p.tags].map(normalize), body: normalize(p.summary) });
    }
    for (const e of events) {
      this.entries.push({ make: (score) => ({ kind: "event", event: e, score }), title: e.title, isCity: false, primary: normalize(e.title),
        secondary: [], body: normalize(e.summary) });
    }
  }

  search(query: string, limit = 30): SearchHit[] {
    const q = normalize(query);
    if ([...q].length < 2) return [];
    const tokens = q.split(" ").filter(Boolean);
    const scored: { e: Entry; score: number }[] = [];
    for (const e of this.entries) {
      let score = 0;
      if (e.primary === q) score = 100;
      else if (e.primary.startsWith(q)) score = 80;
      else if (e.secondary.includes(q)) score = 75;
      else if (e.secondary.some((s) => s.startsWith(q))) score = 60;
      else if (e.primary.includes(q)) score = 50;
      else if (tokens.every((t) => e.primary.includes(t) || e.secondary.some((s) => s.includes(t)))) score = 40;
      else if (tokens.every((t) => e.body.includes(t))) score = 15;
      if (score === 0) continue;
      if (e.isCity) score += 5; // "Rome" should surface the city before "Sack of Rome"
      scored.push({ e, score });
    }
    scored.sort((a, b) => (a.score !== b.score ? b.score - a.score : a.e.title < b.e.title ? -1 : a.e.title > b.e.title ? 1 : 0));
    return scored.slice(0, limit).map(({ e, score }) => e.make(score));
  }
}
