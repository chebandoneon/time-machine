/**
 * Shareable links. Everything is in the URL fragment (#/...), which browsers never send to the
 * server, so a shared link reveals nothing to the host beyond the page itself.
 */
export interface MapView { cityId: string | null; year: number | null; placeId: string | null }

/** Hash for a map view: "#/explore?city=rome&year=800&place=rome-colosseum". year null = all periods. */
export function mapViewHash(v: MapView): string {
  const q = new URLSearchParams();
  if (v.cityId) q.set("city", v.cityId);
  q.set("year", v.year === null ? "all" : String(v.year));
  if (v.placeId) q.set("place", v.placeId);
  return `#/explore?${q}`;
}

/** Year from a link: an integer within the slider's range, "all" (null), or undefined when absent/invalid. */
export function parseYearParam(raw: string | null, min = -2999, max = 9999): number | null | undefined {
  if (raw === null || raw === "") return undefined;
  if (raw === "all") return null;
  if (!/^-?\d{1,5}$/.test(raw)) return undefined;
  const y = Number(raw);
  return y >= min && y <= max ? y : undefined;
}

export const MAX_SHARED_STOPS = 50;
const ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

/** "#/shared?name=…&ids=a,b,c": a personal collection as a link (no server needed). */
export function sharedCollectionHash(name: string, placeIds: string[]): string {
  const q = new URLSearchParams({ name, ids: placeIds.slice(0, MAX_SHARED_STOPS).join(",") });
  return `#/shared?${q}`;
}

export function parseSharedCollection(params: URLSearchParams): { name: string; placeIds: string[] } {
  const ids = (params.get("ids") ?? "").split(",").map((s) => s.trim()).filter((s) => ID.test(s));
  return { name: (params.get("name") ?? "").slice(0, 80), placeIds: [...new Set(ids)].slice(0, MAX_SHARED_STOPS) };
}

/** Absolute URL for a hash, relative to wherever the app is hosted. */
export const absoluteURL = (hash: string, location: { origin: string; pathname: string } = window.location) =>
  `${location.origin}${location.pathname}${hash}`;
