import { earliestPossible } from "./dates";
import { Dataset, isValidCoordinate } from "./model";

export interface Issue { recordId: string; message: string }

/** Structural and honesty checks: run by the tests and, in development, at start-up. */
export function validateDataset(d: Dataset): Issue[] {
  const issues: Issue[] = [];
  const check = (ok: boolean, id: string, message: string) => { if (!ok) issues.push({ recordId: id, message }); };
  const cityIds = new Set(d.cities.map((c) => c.id));
  const placeIds = new Set(d.places.map((p) => p.id));
  const eventIds = new Set(d.events.map((e) => e.id));
  const civIds = new Set(d.civilizations.map((c) => c.id));

  const groups: [string[], string][] = [
    [d.cities.map((x) => x.id), "city"], [d.places.map((x) => x.id), "place"], [d.events.map((x) => x.id), "event"],
    [d.civilizations.map((x) => x.id), "civilization"], [d.collections.map((x) => x.id), "collection"],
  ];
  for (const [ids, label] of groups) {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) issues.push({ recordId: id, message: `duplicate ${label} id` });
      seen.add(id);
    }
  }
  for (const c of d.cities) {
    check(isValidCoordinate(c.coordinate), c.id, "invalid coordinate");
    check(c.sources.length > 0, c.id, "city has no sources");
    for (const pc of c.politicalControl) if (pc.civilizationId) check(civIds.has(pc.civilizationId), c.id, `unknown civilization ${pc.civilizationId}`);
  }
  for (const p of d.places) {
    check(isValidCoordinate(p.coordinate), p.id, "invalid coordinate");
    check(p.sources.length > 0, p.id, "place has no sources");
    check(p.summary.length > 0, p.id, "empty summary");
    if (p.cityId) check(cityIds.has(p.cityId), p.id, `unknown city ${p.cityId}`);
    check(p.sources.every((s) => s.url), p.id, "a source has no URL");
    check(p.locationPrecision !== "verified" || p.sources.some((s) => s.verification === "verified"), p.id,
      "location marked verified without a verified source");
    for (const ph of p.phases) {
      check(ph.range.start.y >= earliestPossible(p.existence.start), p.id, `phase '${ph.title}' starts before the place exists`);
    }
    if (p.tags.includes("legend")) check(p.evidence !== "documented_fact", p.id, "legend tagged as documented fact");
  }
  for (const e of d.events) {
    check(e.sources.length > 0, e.id, "event has no sources");
    check(e.coordinate !== null || e.placeId !== null, e.id, "event has no location");
    if (e.placeId) check(placeIds.has(e.placeId), e.id, `unknown place ${e.placeId}`);
    if (e.cityId) check(cityIds.has(e.cityId), e.id, `unknown city ${e.cityId}`);
    if (e.coordinate) check(isValidCoordinate(e.coordinate), e.id, "invalid coordinate");
  }
  for (const c of d.civilizations) {
    check(c.sources.length > 0, c.id, "civilization has no sources");
    if (c.capital) check(isValidCoordinate(c.capital), c.id, "invalid capital coordinate");
  }
  for (const col of d.collections) {
    check(col.items.length > 0, col.id, "empty collection");
    for (const item of col.items) {
      check(item.kind === "place" ? placeIds.has(item.id) : eventIds.has(item.id), col.id, `collection references missing ${item.kind} ${item.id}`);
    }
  }
  return issues;
}
