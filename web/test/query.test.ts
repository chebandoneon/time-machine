import { describe, expect, it } from "vitest";
import { parseRange } from "../src/core/dates";
import { distance } from "../src/core/geo";
import { decodeEvent, decodePlace } from "../src/core/model";
import { activePhase, comparePeriods, defaultFilter, matchesEvent, matchesPlace, placesNear, snapshots, temporalStatus } from "../src/core/query";
import { cityStops, nearestStop, TimeScale } from "../src/core/timescale";
import { place } from "./helpers";

const ids = (ps: { id: string }[]) => ps.map((p) => p.id).sort();

describe("filtering and time", () => {
  it("classifies temporal status", () => {
    const r = parseRange({ start: "1479", end: "1484" });
    expect(temporalStatus(r, 1400)).toBe("not_yet");
    expect(temporalStatus(r, 1480)).toBe("present");
    expect(temporalStatus(r, 1500)).toBe("gone");
    const fuzzy = parseRange({ start: "c. 1100", end: null });
    expect(temporalStatus(fuzzy, 1090)).toBe("uncertain");
    expect(temporalStatus(fuzzy, 1000)).toBe("not_yet");
    const century = parseRange({ start: "4th century", end: null });
    expect(temporalStatus(century, 320)).toBe("uncertain");
    expect(temporalStatus(century, 500)).toBe("present");
  });

  it("filters by year, category, evidence, city and lost", () => {
    const colosseum = place("colosseum", "c. 72", null, { category: "roman_empire" });
    const church = place("church", "1100", null, { category: "religious_monument", evidence: "historical_interpretation" });
    const lost = place("lost", "c. 320", "1506", { category: "lost_city", lost: true });
    const other = place("other", "1000", null, { city: "y" });
    const all = [colosseum, church, lost, other];
    const f = (o: Parameters<typeof defaultFilter>[0]) => all.filter((p) => matchesPlace(defaultFilter(o), p));
    expect(ids(f({ year: 1000 }))).toEqual(["colosseum", "lost", "other"]);
    expect(ids(f({ year: 2026 }))).toEqual(["church", "colosseum", "other"]);
    expect(ids(f({ categories: ["religious_monument"] }))).toEqual(["church"]);
    expect(ids(f({ weakestEvidence: "documented_fact" }))).toEqual(["colosseum", "lost", "other"]);
    expect(ids(f({ cityId: "y" }))).toEqual(["other"]);
    expect(ids(f({ onlyLost: true }))).toEqual(["lost"]);
    expect(matchesPlace(defaultFilter({ year: 60 }), colosseum)).toBe(true);
    expect(matchesPlace(defaultFilter({ year: 60, includeUncertainDates: false }), colosseum)).toBe(false);
  });

  it("matches secondary categories", () => {
    const p = place("p", "1500", null, { category: "religious_monument", secondary: ["historical_building"] });
    expect(matchesPlace(defaultFilter({ categories: ["historical_building"] }), p)).toBe(true);
  });

  it("matches events within a year window", () => {
    const e = decodeEvent({ id: "e", title: "t", summary: "s", date: { start: "1453", end: "1453" }, cityId: "x",
      coordinate: { latitude: 41, longitude: 28.9 }, category: "military", evidence: "documented_fact", confidence: "high", sources: [] });
    expect(matchesEvent(defaultFilter({ year: 1453 }), e)).toBe(true);
    expect(matchesEvent(defaultFilter({ year: 1460 }), e)).toBe(false);
    expect(matchesEvent(defaultFilter({ year: 1460 }), e, 10)).toBe(true);
  });

  it("picks the active phase, latest-started winning", () => {
    const p = decodePlace({ id: "hs", name: "hs", category: "religious_monument", coordinate: { latitude: 41, longitude: 28.98 },
      locationPrecision: "approximate", existence: { start: "532", end: "present" }, summary: "s", significance: "s",
      phases: [
        { title: "Church", kind: "in_use", range: { start: "537", end: "1453" }, summary: "", evidence: "documented_fact" },
        { title: "Mosque", kind: "conversion", range: { start: "1453", end: "1934" }, summary: "", evidence: "documented_fact" },
      ], evidence: "documented_fact", confidence: "high", sources: [] });
    expect(activePhase(p, 1000)?.title).toBe("Church");
    expect(activePhase(p, 1453)?.title).toBe("Mosque");
    expect(activePhase(p, 2000)).toBeNull();
    expect(snapshots([p], defaultFilter({ year: 1600 }))[0].phase?.title).toBe("Mosque");
  });

  it("compares two periods", () => {
    const cmp = comparePeriods([place("a", "100", "500"), place("b", "800", null), place("c", "50", null), place("d", "c. 600", null)], 1000, 300);
    expect(cmp.earlierYear).toBe(300);
    expect(cmp.appeared.map((p) => p.id)).toEqual(["d", "b"]);
    expect(cmp.uncertain).toEqual([]);
    expect(cmp.disappeared.map((p) => p.id)).toEqual(["a"]);
    expect(cmp.persisted.map((p) => p.id)).toEqual(["c"]);
  });

  it("measures proximity", () => {
    const zurich = { latitude: 47.37, longitude: 8.544 };
    const near = place("near", "1000", null, { lat: 47.373, lon: 8.5409 });
    const far = place("far", "1000", null, { lat: 42.6977, lon: 23.3219 });
    const d = distance(zurich, near.coordinate);
    expect(d).toBeGreaterThan(350); expect(d).toBeLessThan(500);
    expect(placesNear(zurich, 500, [near, far]).map((x) => x.place.id)).toEqual(["near"]);
    const zs = distance(zurich, far.coordinate);
    expect(zs).toBeGreaterThan(1_250_000); expect(zs).toBeLessThan(1_350_000);
  });

  it("time scale is monotonic, invertible and favours recent history", () => {
    const s = TimeScale.global(2026);
    expect(s.yearAt(0)).toBe(-2999);
    expect(s.yearAt(1)).toBe(2026);
    let last = -Infinity;
    for (let i = 0; i <= 200; i++) { const y = s.yearAt(i / 200); expect(y).toBeGreaterThanOrEqual(last); last = y; }
    for (const y of [-2999, -999, -43, 1, 800, 1453, 1900, 2026]) expect(Math.abs(s.yearAt(s.positionOf(y)) - y)).toBeLessThanOrEqual(1);
    const deep = s.positionOf(-999) - s.positionOf(-2999), recent = s.positionOf(2026) - s.positionOf(1800);
    expect(recent / 226).toBeGreaterThan(deep / 2000);
  });

  it("snaps like the native app (halves round away from zero)", () => {
    const s = TimeScale.global(2026);
    expect(s.snapped(-1234)).toBe(-1250);
    expect(s.snapped(-1225)).toBe(-1250);
    expect(s.snapped(1453)).toBe(1455);
    expect(s.snapped(1917)).toBe(1917);
    expect(s.snapped(5000)).toBe(2026);
  });

  it("has the city stops from the specification", () => {
    const stops = cityStops(2026);
    expect(stops[0]).toBe(-999);
    expect(stops.at(-1)).toBe(2026);
    expect([...stops].sort((a, b) => a - b)).toEqual(stops);
    expect(nearestStop(1449, stops)).toBe(1400);
    expect(nearestStop(1450, stops)).toBe(1400);
  });
});
