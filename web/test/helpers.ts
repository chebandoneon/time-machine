import { readFileSync } from "node:fs";
import { join } from "node:path";
import { decodeDataset, mergeDatasets, Dataset, Place, Source, decodePlace } from "../src/core/model";

const root = join(__dirname, "..");
export const DATA_FILES = ["global", "zurich", "sofia", "rome", "istanbul"];

let cached: Dataset | null = null;
export function seed(): Dataset {
  cached ??= mergeDatasets(DATA_FILES.map((f) => decodeDataset(JSON.parse(readFileSync(join(root, "public/data", `${f}.json`), "utf8")))));
  return cached;
}

export const fixture = (name: string) => JSON.parse(readFileSync(join(root, "test/fixtures", `${name}.json`), "utf8"));

export const src = (type: Source["type"], verification: Source["verification"] = "unverified"): Source => ({
  name: "s", url: `https://example.org/${type}`, type, licence: null, attribution: null, publishedOn: null, accessedOn: null, verification,
});

export function place(id: string, start: string, end: string | null, o: Partial<{ category: string; evidence: string; city: string; lost: boolean; lat: number; lon: number; secondary: string[] }> = {}): Place {
  return decodePlace({
    id, name: id, cityId: o.city ?? "x", category: o.category ?? "historical_building", secondaryCategories: o.secondary ?? [],
    coordinate: { latitude: o.lat ?? 47.37, longitude: o.lon ?? 8.54 }, locationPrecision: "approximate",
    existence: { start, end: end ?? "present" }, summary: "s", significance: "s", evidence: o.evidence ?? "documented_fact",
    confidence: "high", sources: [src("academic")], isLost: o.lost ?? false,
  });
}
