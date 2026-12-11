import { describe, expect, it } from "vitest";
import { cleanName, createCollection, deleteCollection, movePlace, renameCollection, sanitize, togglePlace } from "../src/core/collections";
import { absoluteURL, mapViewHash, parseSharedCollection, parseYearParam, sharedCollectionHash, MAX_SHARED_STOPS } from "../src/core/links";
import { buildTour, walkingMinutes, WALKABLE_LEG_M } from "../src/core/tour";
import { reportBody, reportTitle, reportURL } from "../src/core/report";
import { seed } from "./helpers";

describe("personal collections", () => {
  const base = createCollection([], "  My   Rome  ", ["a", "b", "a"], 1, "c1");
  it("creates with a clean name and no duplicate stops", () => {
    expect(base).toEqual([{ id: "c1", name: "My Rome", placeIds: ["a", "b"], createdAt: 1, updatedAt: 1 }]);
    expect(createCollection([], "   ", [], 1, "x")[0].name).toBe("Untitled collection");
    expect(cleanName("x".repeat(200))).toHaveLength(80);
  });
  it("renames, ignoring blank names", () => {
    expect(renameCollection(base, "c1", "Roma", 2)[0]).toMatchObject({ name: "Roma", updatedAt: 2 });
    expect(renameCollection(base, "c1", "  ", 2)).toBe(base);
  });
  it("toggles and reorders stops", () => {
    expect(togglePlace(base, "c1", "c", 3)[0].placeIds).toEqual(["a", "b", "c"]);
    expect(togglePlace(base, "c1", "a", 3)[0].placeIds).toEqual(["b"]);
    expect(movePlace(base, "c1", "b", -1, 4)[0].placeIds).toEqual(["b", "a"]);
    expect(movePlace(base, "c1", "a", -1, 4)).toBe(base);
    expect(movePlace(base, "c1", "b", 1, 4)).toBe(base);
  });
  it("deletes", () => expect(deleteCollection(base, "c1")).toEqual([]));
  it("survives corrupted storage", () => {
    expect(sanitize("nope")).toEqual([]);
    expect(sanitize([null, { id: 1 }, { id: "k", name: "N", placeIds: ["a", 3, "a"] }])).toEqual([{ id: "k", name: "N", placeIds: ["a"], createdAt: 0, updatedAt: 0 }]);
  });
});

describe("links", () => {
  it("encodes a map view and reads years safely", () => {
    expect(mapViewHash({ cityId: "rome", year: -43, placeId: "rome-forum" })).toBe("#/explore?city=rome&year=-43&place=rome-forum");
    expect(mapViewHash({ cityId: null, year: null, placeId: null })).toBe("#/explore?year=all");
    expect(parseYearParam("800")).toBe(800);
    expect(parseYearParam("all")).toBeNull();
    for (const bad of [null, "", "1e3", "abc", "-5000", "800.5"]) expect(parseYearParam(bad)).toBeUndefined();
  });
  it("round-trips a shared collection and rejects junk ids", () => {
    const h = sharedCollectionHash("Rome & more", ["rome-forum", "rome-colosseum"]);
    const back = parseSharedCollection(new URLSearchParams(h.split("?")[1]));
    expect(back).toEqual({ name: "Rome & more", placeIds: ["rome-forum", "rome-colosseum"] });
    expect(parseSharedCollection(new URLSearchParams("ids=ok-1,<script>,ok-1,,A B")).placeIds).toEqual(["ok-1"]);
    const many = Array.from({ length: 80 }, (_, i) => `p${i}`).join(",");
    expect(parseSharedCollection(new URLSearchParams(`ids=${many}`)).placeIds).toHaveLength(MAX_SHARED_STOPS);
  });
  it("builds absolute URLs under any sub-path", () => {
    expect(absoluteURL("#/x", { origin: "https://u.github.io", pathname: "/time-machine/" })).toBe("https://u.github.io/time-machine/#/x");
  });
});

describe("tours", () => {
  const d = seed();
  it("builds a tour from an editorial collection, skipping stops without a location", () => {
    const col = d.collections[0];
    const t = buildTour(`collection:${col.id}`, d, [])!;
    expect(t.title).toBe(col.title);
    expect(t.stops.length + t.skipped).toBe(col.items.length);
    expect(t.legs).toHaveLength(Math.max(0, t.stops.length - 1));
    expect(t.totalMeters).toBeCloseTo(t.legs.reduce((a, b) => a + b, 0));
  });
  it("builds a tour from a personal collection and judges walkability", () => {
    const rome = d.places.filter((p) => p.cityId === "rome").slice(0, 3).map((p) => p.id);
    const t = buildTour("mine:m", d, [{ id: "m", name: "Mine", placeIds: [...rome, "missing"] }])!;
    expect(t.stops.map((s) => s.id)).toEqual(rome);
    expect(t.skipped).toBe(1);
    expect(t.walkable).toBe(t.legs.every((l) => l <= WALKABLE_LEG_M));
    const far = buildTour("mine:f", d, [{ id: "f", name: "Far", placeIds: [rome[0], d.places.find((p) => p.cityId === "zurich")!.id] }])!;
    expect(far.walkable).toBe(false);
  });
  it("returns null for unknown tours", () => {
    expect(buildTour("collection:nope", d, [])).toBeNull();
    expect(buildTour("bogus", d, [])).toBeNull();
  });
  it("estimates walking time", () => { expect(walkingMinutes(0)).toBe(1); expect(walkingMinutes(1500)).toBe(20); });
});

describe("problem reports", () => {
  const r = { kind: "place" as const, id: "rome-forum", title: "Roman Forum", reason: "wrong_date" as const, details: " Founded earlier ", datasetVersion: "v1", pageURL: "https://x/#/place/rome-forum" };
  it("describes the record and the problem", () => {
    expect(reportTitle(r)).toBe("[place:rome-forum] Wrong or imprecise date");
    expect(reportBody(r)).toContain("Founded earlier");
    expect(reportBody(r)).toContain("Dataset: v1");
  });
  it("prefills an issue URL", () => {
    const u = new URL(reportURL("https://github.com/o/r/issues/new", r));
    expect(u.searchParams.get("title")).toBe(reportTitle(r));
    expect(u.searchParams.get("body")).toBe(reportBody(r));
  });
});
