import { describe, expect, it } from "vitest";
import { assess, supportableClass } from "../src/core/confidence";
import { cityControlInYear, cityNameInYear, weakestEvidence, wikipediaArticleURL } from "../src/core/model";
import { defaultFilter, eventsNear, matchesPlace } from "../src/core/query";
import { hitTitle, SearchIndex } from "../src/core/search";
import { validateDataset } from "../src/core/validate";
import { hdate } from "../src/core/dates";
import { seed, src } from "./helpers";

describe("confidence classification", () => {
  it("orders evidence", () => {
    expect(weakestEvidence("documented_fact", "speculative_reconstruction")).toBe("speculative_reconstruction");
    expect(weakestEvidence("historical_interpretation", "documented_fact")).toBe("historical_interpretation");
  });

  it("derives the supportable class from sources", () => {
    expect(supportableClass([])).toBe("speculative_reconstruction");
    expect(supportableClass([src("aiGenerated")])).toBe("speculative_reconstruction");
    expect(supportableClass([src("userContributed")])).toBe("speculative_reconstruction");
    expect(supportableClass([src("encyclopedia")])).toBe("historical_interpretation");
    expect(supportableClass([src("encyclopedia"), src("structuredData")])).toBe("documented_fact");
    expect(supportableClass([src("encyclopedia", "verified")])).toBe("documented_fact");
    expect(supportableClass([src("heritageRegister")])).toBe("documented_fact");
    expect(supportableClass([src("aiGenerated"), src("primary")])).toBe("documented_fact");
  });

  it("can only downgrade", () => {
    expect(assess("speculative_reconstruction", [src("primary")]).effective).toBe("speculative_reconstruction");
    const b = assess("documented_fact", [src("aiGenerated")]);
    expect(b.effective).toBe("speculative_reconstruction");
    expect(b.wasDowngraded).toBe(true);
    expect(b.confidence).toBe("low");
  });

  it("caps disputed sources at interpretation", () => {
    expect(assess("documented_fact", [src("academic", "disputed")]).effective).toBe("historical_interpretation");
  });

  it("lowers confidence for fuzzy dates and locations", () => {
    const fuzzy = assess("documented_fact", [src("academic")], { date: hdate(350, "century") });
    expect(fuzzy.effective).toBe("documented_fact");
    expect(fuzzy.confidence).toBe("medium");
    expect(assess("documented_fact", [src("academic")], { location: "uncertain" }).confidence).toBe("low");
  });
});

describe("seed dataset", () => {
  const d = seed();

  it("is valid", () => expect(validateDataset(d)).toEqual([]));

  it("has 10–20 places in each demo city", () => {
    for (const city of ["zurich", "sofia", "rome", "istanbul"]) {
      const n = d.places.filter((p) => p.cityId === city).length;
      expect(n, city).toBeGreaterThanOrEqual(10);
      expect(n, city).toBeLessThanOrEqual(20);
    }
    expect(d.cities.map((c) => c.id).sort()).toEqual(["istanbul", "rome", "sofia", "zurich"]);
  });

  it("contains the required landmarks", () => {
    const names = new Set(d.places.map((p) => p.name));
    for (const n of ["Grossmünster", "Fraumünster", "Lindenhof", "St. Peter", "Bahnhofstrasse", "Church of St George (Rotunda)",
      "Saint Sofia Church", "Boyana Church", "Alexander Nevsky Cathedral", "Colosseum", "Roman Forum", "Pantheon", "Circus Maximus",
      "Baths of Caracalla", "Hagia Sophia", "Hippodrome of Constantinople", "Topkapı Palace", "Theodosian Walls"]) {
      expect(names.has(n), n).toBe(true);
    }
  });

  it("follows the honesty rules", () => {
    for (const p of d.places) {
      expect(p.sources.length, p.id).toBeGreaterThan(0);
      expect(p.locationPrecision, p.id).not.toBe("verified");
      expect(p.provenance).toBe("curated_seed");
      expect(p.sources.every((s) => s.accessedOn === null && s.verification === "unverified"), p.id).toBe(true);
      if (p.tags.includes("legend") || p.tags.includes("tradition")) expect(p.evidence, p.id).not.toBe("documented_fact");
    }
    for (const id of ["ev-rome-753bce", "ev-istanbul-657bce"]) expect(d.events.find((e) => e.id === id)?.evidence).toBe("historical_interpretation");
    const gm = d.places.find((p) => p.id === "zurich-grossmuenster")!;
    expect(gm.people.find((x) => x.name === "Charlemagne")?.evidence).toBe("historical_interpretation");
    expect(gm.summary).toContain("legend");
    expect(gm.phases.every((ph) => ph.range.start.y >= 1000)).toBe(true);
    expect(d.civilizations.find((c) => c.id === "akkadian-empire")!.capital).toBeNull();
  });

  it("spans deep prehistory to the present", () => {
    expect(Math.min(...d.places.map((p) => p.existence.start.y))).toBeLessThan(-4000);
    expect(d.places.some((p) => p.existence.end === null)).toBe(true);
    expect(Math.min(...d.civilizations.map((c) => c.range.start.y))).toBeLessThan(-2500);
  });

  it("changes the map with the time slider", () => {
    const inYear = (city: string, y: number) => d.places.filter((p) => p.cityId === city && matchesPlace(defaultFilter({ year: y }), p)).map((p) => p.id);
    expect(inYear("zurich", 1000)).toContain("zurich-fraumuenster");
    expect(inYear("zurich", 1000)).not.toContain("zurich-bahnhofstrasse");
    expect(inYear("zurich", 1900)).toContain("zurich-bahnhofstrasse");
    expect(inYear("zurich", 1900)).not.toContain("zurich-pile-dwellings");
    expect(inYear("istanbul", 1400)).not.toContain("istanbul-topkapi");
    expect(inYear("istanbul", 1600)).toContain("istanbul-topkapi");
  });

  it("knows who governed each city and what it was called", () => {
    const c = (id: string) => d.cities.find((x) => x.id === id)!;
    expect(cityControlInYear(c("sofia"), 900).map((x) => x.polity)).toEqual(["First Bulgarian Empire"]);
    expect(cityControlInYear(c("sofia"), 1600)[0].polity).toBe("Ottoman Empire");
    expect(cityNameInYear(c("sofia"), 200)).toBe("Serdica");
    expect(cityControlInYear(c("istanbul"), 1230).map((x) => x.polity)).toEqual(["Latin Empire"]);
    expect(cityNameInYear(c("istanbul"), 1000)).toBe("Constantinople");
    expect(cityControlInYear(c("zurich"), 1500).map((x) => x.polity)).toContain("Old Swiss Confederacy (member)");
  });

  it("searches the four cities, old names and diacritics", () => {
    const index = new SearchIndex(d.cities, d.places, d.events);
    const top = (q: string) => { const h = index.search(q)[0]; return h ? hitTitle(h) : null; };
    for (const q of ["Zurich", "Sofia", "Rome", "Istanbul"]) expect(top(q)).toBe(q);
    expect(top("zürich")).toBe("Zurich");
    expect(top("Grossmunster")).toBe("Grossmünster");
    expect(top("Byzantion")).toBe("Istanbul");
    expect(top("Serdica")).toBe("Sofia");
    expect(top("topkapi")).toBe("Topkapı Palace");
    expect(top("Ayasofya")).toBe("Hagia Sophia");
    expect(index.search("x")).toEqual([]);
  });

  it("finds events within 500 m", () => {
    const byId = new Map(d.places.map((p) => [p.id, p]));
    const near = eventsNear(byId.get("zurich-grossmuenster")!.coordinate, 500, d.events, byId).map((x) => x.event.id);
    expect(near).toContain("ev-zurich-1519");
    expect(near).not.toContain("ev-rome-64");
  });

  it("builds Wikipedia URLs", () => {
    expect(wikipediaArticleURL({ language: "en", title: "Pantheon, Rome" })).toBe("https://en.wikipedia.org/wiki/Pantheon,_Rome");
    expect(wikipediaArticleURL({ language: "de", title: "St. Peter (Zürich)" })).toBe("https://de.wikipedia.org/wiki/St._Peter_(Z%C3%BCrich)");
  });
});
