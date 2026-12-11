/** Personal collections, kept on the device. Pure functions so every change is testable. */
export interface UserCollection { id: string; name: string; placeIds: string[]; createdAt: number; updatedAt: number }

export const MAX_NAME = 80;
export const cleanName = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

export function newId(now = Date.now(), rand = Math.random): string {
  return `c${now.toString(36)}${Math.floor(rand() * 1e6).toString(36)}`;
}

export function createCollection(list: UserCollection[], name: string, placeIds: string[] = [], now = Date.now(), id = newId(now)): UserCollection[] {
  const n = cleanName(name) || "Untitled collection";
  return [...list, { id, name: n, placeIds: [...new Set(placeIds)], createdAt: now, updatedAt: now }];
}

const update = (list: UserCollection[], id: string, f: (c: UserCollection) => Partial<UserCollection>, now: number) =>
  list.map((c) => (c.id === id ? { ...c, ...f(c), updatedAt: now } : c));

export const renameCollection = (list: UserCollection[], id: string, name: string, now = Date.now()) =>
  cleanName(name) ? update(list, id, () => ({ name: cleanName(name) }), now) : list;

export const deleteCollection = (list: UserCollection[], id: string) => list.filter((c) => c.id !== id);

export const togglePlace = (list: UserCollection[], id: string, placeId: string, now = Date.now()) =>
  update(list, id, (c) => ({ placeIds: c.placeIds.includes(placeId) ? c.placeIds.filter((p) => p !== placeId) : [...c.placeIds, placeId] }), now);

/** Moves a stop up (-1) or down (+1); out-of-range moves are ignored. */
export function movePlace(list: UserCollection[], id: string, placeId: string, delta: -1 | 1, now = Date.now()): UserCollection[] {
  const c = list.find((x) => x.id === id);
  if (!c) return list;
  const i = c.placeIds.indexOf(placeId), j = i + delta;
  if (i < 0 || j < 0 || j >= c.placeIds.length) return list;
  const ids = [...c.placeIds];
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return update(list, id, () => ({ placeIds: ids }), now);
}

/** Drops malformed entries from storage instead of crashing on them. */
export function sanitize(raw: unknown): UserCollection[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) => {
    if (!c || typeof c.id !== "string" || typeof c.name !== "string" || !Array.isArray(c.placeIds)) return [];
    return [{ id: c.id, name: cleanName(c.name) || "Untitled collection", placeIds: [...new Set<string>(c.placeIds.filter((p: unknown) => typeof p === "string"))],
      createdAt: Number(c.createdAt) || 0, updatedAt: Number(c.updatedAt) || 0 }];
  });
}
