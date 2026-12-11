import { describe, expect, it } from "vitest";
import { availableLayers, resolveLayer, tileSource } from "../src/ui/layers";

describe("base map layers", () => {
  it("offers Atlas only when a CARTO key is configured", () => {
    expect(availableLayers(null)).toEqual(["streets", "satellite"]);
    expect(availableLayers("k")).toEqual(["atlas", "streets", "satellite"]);
  });
  it("falls back to Streets when Atlas cannot be shown", () => {
    expect(resolveLayer("atlas", null)).toBe("streets");
    expect(resolveLayer("atlas", "k")).toBe("atlas");
    expect(resolveLayer("satellite", null)).toBe("satellite");
  });
  it("adds the key only to CARTO tile requests, URL-encoded", () => {
    expect(tileSource("atlas", "a b&c").url).toBe("https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=a%20b%26c");
    expect(tileSource("streets", "k").url).not.toContain("key=");
  });
});
