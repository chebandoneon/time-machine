import type { Place, PlaceCategory } from "./model";

export interface Visit {
  kind: "place" | "city" | "event";
  id: string;
  title: string;
  year: number | null;
  /** Epoch milliseconds. */
  at: number;
}

/** Most recent first, one entry per (kind, id). */
export function recents(visits: Visit[], limit = 30): Visit[] {
  const seen = new Set<string>();
  const out: Visit[] = [];
  for (const v of [...visits].sort((a, b) => b.at - a.at)) {
    const key = `${v.kind}:${v.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
    if (out.length === limit) break;
  }
  return out;
}

/** Visits older than the retention window. 0 days = keep forever. */
export function expired(visits: Visit[], retentionDays: number, now = Date.now()): Visit[] {
  if (retentionDays <= 0) return [];
  const cutoff = now - retentionDays * 86_400_000;
  return visits.filter((v) => v.at < cutoff);
}

/** Visited places per category, most visited first. */
export function categoryCounts(visits: Visit[], places: Map<string, Place>): [PlaceCategory, number][] {
  const counts = new Map<PlaceCategory, number>();
  for (const v of visits) {
    if (v.kind !== "place") continue;
    const p = places.get(v.id);
    if (p) counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => (a[1] !== b[1] ? b[1] - a[1] : a[0] < b[0] ? -1 : 1));
}
