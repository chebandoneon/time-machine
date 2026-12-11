import { contains, HRange, parseRange } from "./dates";

// ─── Classifications ─────────────────────────────────────────────────────────────────────────────

export const PLACE_CATEGORIES = [
  "ancient_civilization", "roman_empire", "medieval_settlement", "religious_monument", "fortification",
  "archaeological_site", "historical_building", "battle_or_event", "trade_route", "lost_city", "infrastructure",
] as const;
export type PlaceCategory = (typeof PLACE_CATEGORIES)[number];

export const CATEGORY_NAMES: Record<PlaceCategory, string> = {
  ancient_civilization: "Ancient civilizations",
  roman_empire: "Roman Empire",
  medieval_settlement: "Medieval settlements",
  religious_monument: "Churches & religious monuments",
  fortification: "Castles & fortifications",
  archaeological_site: "Archaeological sites",
  historical_building: "Historical buildings",
  battle_or_event: "Battles & events",
  trade_route: "Ancient trade routes",
  lost_city: "Lost cities & buildings",
  infrastructure: "Historical infrastructure",
};

/** The three evidence classes every claim carries (A, B, C in the product specification). */
export const EVIDENCE_CLASSES = ["documented_fact", "historical_interpretation", "speculative_reconstruction"] as const;
export type Evidence = (typeof EVIDENCE_CLASSES)[number];

export const EVIDENCE_NAMES: Record<Evidence, string> = {
  documented_fact: "Documented fact",
  historical_interpretation: "Historical interpretation",
  speculative_reconstruction: "Speculative reconstruction",
};
export const EVIDENCE_SHORT: Record<Evidence, string> = {
  documented_fact: "Documented",
  historical_interpretation: "Interpretation",
  speculative_reconstruction: "Speculative",
};
const EVIDENCE_RANK: Record<Evidence, number> = {
  documented_fact: 0,
  historical_interpretation: 1,
  speculative_reconstruction: 2,
};
/** Lower = stronger evidence. */
export const evidenceRank = (e: Evidence) => EVIDENCE_RANK[e];
/** The weaker of two classes: combining evidence can only downgrade it. */
export const weakestEvidence = (a: Evidence, b: Evidence): Evidence => (EVIDENCE_RANK[a] >= EVIDENCE_RANK[b] ? a : b);
export const strongestEvidence = (a: Evidence, b: Evidence): Evidence => (EVIDENCE_RANK[a] <= EVIDENCE_RANK[b] ? a : b);

export type Confidence = "high" | "medium" | "low";
const CONFIDENCE_RANK: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };
export const confidenceRank = (c: Confidence) => CONFIDENCE_RANK[c];

export type LocationPrecision = "verified" | "approximate" | "area" | "representative" | "uncertain";
export const UNCERTAINTY_RADIUS: Record<LocationPrecision, number> = {
  verified: 0, approximate: 150, area: 400, representative: 600, uncertain: 1000,
};
export const LOCATION_EXPLANATION: Record<LocationPrecision, string> = {
  verified: "Position verified against an authoritative coordinate source.",
  approximate: "Approximate position (about ±150 m); not yet verified against an authoritative source.",
  area: "This record describes an area. The marker shows its approximate centre.",
  representative: "A linear or extensive feature. The marker is a representative point, not its full course.",
  uncertain: "The exact location is uncertain or disputed. The circle shows the likely vicinity.",
};

export type SourceType =
  | "primary" | "academic" | "heritageRegister" | "archaeologicalReport" | "museumCollection"
  | "encyclopedia" | "structuredData" | "aiGenerated" | "userContributed";
export const SOURCE_TYPE_NAMES: Record<SourceType, string> = {
  primary: "Primary source", academic: "Scholarly source", heritageRegister: "Heritage register",
  archaeologicalReport: "Archaeological report", museumCollection: "Museum collection", encyclopedia: "Encyclopedia",
  structuredData: "Structured dataset", aiGenerated: "AI-generated", userContributed: "User contribution",
};

export type Verification = "unverified" | "verified" | "disputed";
export type Provenance = "curated_seed" | "live_external" | "backend" | "mock";
export const PROVENANCE_NAMES: Record<Provenance, string> = {
  curated_seed: "Curated seed data",
  live_external: "Live external data",
  backend: "TIME MACHINE database",
  mock: "Demo placeholder",
};

// ─── Records ─────────────────────────────────────────────────────────────────────────────────────

export interface Coordinate { latitude: number; longitude: number }
export const isValidCoordinate = (c: Coordinate) =>
  Number.isFinite(c.latitude) && Number.isFinite(c.longitude) && Math.abs(c.latitude) <= 90 && Math.abs(c.longitude) <= 180;

export interface Source {
  name: string;
  url: string | null;
  type: SourceType;
  licence: string | null;
  attribution: string | null;
  publishedOn: string | null;
  accessedOn: string | null;
  verification: Verification;
}

export interface Phase {
  title: string;
  kind: string;
  range: HRange;
  summary: string;
  evidence: Evidence;
}

export interface Person { name: string; role: string; evidence: Evidence }
export interface WikipediaRef { language: string; title: string }

export interface Place {
  id: string;
  name: string;
  alternateNames: string[];
  cityId: string | null;
  category: PlaceCategory;
  secondaryCategories: PlaceCategory[];
  coordinate: Coordinate;
  locationPrecision: LocationPrecision;
  existence: HRange;
  summary: string;
  significance: string;
  architecture: string | null;
  phases: Phase[];
  people: Person[];
  evidence: Evidence;
  confidence: Confidence;
  sources: Source[];
  wikipedia: WikipediaRef | null;
  wikidataId: string | null;
  isLost: boolean;
  provenance: Provenance;
  tags: string[];
}

export const allCategories = (p: Place): PlaceCategory[] => [p.category, ...p.secondaryCategories];

export type EventCategory =
  | "political" | "military" | "religious" | "cultural" | "disaster" | "construction" | "founding" | "technological";

export interface HistoricalEvent {
  id: string;
  title: string;
  summary: string;
  date: HRange;
  cityId: string | null;
  placeId: string | null;
  coordinate: Coordinate | null;
  locationPrecision: LocationPrecision;
  category: EventCategory;
  evidence: Evidence;
  confidence: Confidence;
  sources: Source[];
  provenance: Provenance;
}

export interface Period { id: string; name: string; range: HRange; region: string; summary: string }

export type Region = "europe" | "west_asia" | "south_asia" | "east_asia" | "southeast_asia" | "africa" | "americas" | "central_asia";
export const REGIONS: Region[] = ["europe", "west_asia", "central_asia", "south_asia", "east_asia", "southeast_asia", "africa", "americas"];
export const REGION_NAMES: Record<Region, string> = {
  europe: "Europe", west_asia: "West Asia", south_asia: "South Asia", east_asia: "East Asia",
  southeast_asia: "Southeast Asia", africa: "Africa", americas: "Americas", central_asia: "Central Asia",
};

/** A civilisation with no invented borders: a text extent and, when known, a capital point. */
export interface Civilization {
  id: string;
  name: string;
  range: HRange;
  regions: Region[];
  summary: string;
  geographicalExtent: string;
  capitalName: string | null;
  capital: Coordinate | null;
  evidence: Evidence;
  sources: Source[];
}

export interface PoliticalControl {
  polity: string;
  civilizationId: string | null;
  range: HRange;
  note: string | null;
  evidence: Evidence;
}

export interface City {
  id: string;
  name: string;
  country: string;
  coordinate: Coordinate;
  viewSpanMeters: number;
  summary: string;
  historicalNames: { name: string; range: HRange }[];
  politicalControl: PoliticalControl[];
  sources: Source[];
}

export interface CollectionItem { kind: "place" | "event"; id: string; note: string | null }
export interface EditorialCollection { id: string; title: string; subtitle: string; theme: string; items: CollectionItem[] }

export interface DatasetMetadata { datasetVersion: string; provenance: Provenance; description: string; curationNotes: string[] }

export interface Dataset {
  metadata: DatasetMetadata;
  cities: City[];
  places: Place[];
  events: HistoricalEvent[];
  periods: Period[];
  civilizations: Civilization[];
  collections: EditorialCollection[];
}

/** AI imagery is never allowed to pose as authentic: this exact text leads every caption. */
export const AI_IMAGE_DISCLAIMER = "AI-generated historical interpretation – not an authentic historical image.";

// ─── Decoding (JSON seed → typed records, with the same defaults as the backend) ─────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
type Raw = any;

const source = (s: Raw): Source => ({
  name: s.name,
  url: s.url ?? null,
  type: s.type,
  licence: s.licence ?? null,
  attribution: s.attribution ?? null,
  publishedOn: s.publishedOn ?? null,
  accessedOn: s.accessedOn ?? null,
  verification: s.verification ?? "unverified",
});

export function decodePlace(p: Raw): Place {
  return {
    id: p.id, name: p.name, alternateNames: p.alternateNames ?? [], cityId: p.cityId ?? null,
    category: p.category, secondaryCategories: p.secondaryCategories ?? [], coordinate: p.coordinate,
    locationPrecision: p.locationPrecision, existence: parseRange(p.existence), summary: p.summary,
    significance: p.significance, architecture: p.architecture ?? null,
    phases: (p.phases ?? []).map((ph: Raw) => ({ title: ph.title, kind: ph.kind, range: parseRange(ph.range), summary: ph.summary, evidence: ph.evidence })),
    people: p.people ?? [], evidence: p.evidence, confidence: p.confidence, sources: (p.sources ?? []).map(source),
    wikipedia: p.wikipedia ?? null, wikidataId: p.wikidataId ?? null, isLost: p.isLost ?? false,
    provenance: p.provenance ?? "curated_seed", tags: p.tags ?? [],
  };
}

export function decodeEvent(e: Raw): HistoricalEvent {
  return {
    id: e.id, title: e.title, summary: e.summary, date: parseRange(e.date), cityId: e.cityId ?? null,
    placeId: e.placeId ?? null, coordinate: e.coordinate ?? null, locationPrecision: e.locationPrecision ?? "area",
    category: e.category, evidence: e.evidence, confidence: e.confidence, sources: (e.sources ?? []).map(source),
    provenance: e.provenance ?? "curated_seed",
  };
}

export function decodeDataset(raw: Raw): Dataset {
  return {
    metadata: raw.metadata,
    cities: (raw.cities ?? []).map((c: Raw): City => ({
      id: c.id, name: c.name, country: c.country, coordinate: c.coordinate, viewSpanMeters: c.viewSpanMeters,
      summary: c.summary,
      historicalNames: (c.historicalNames ?? []).map((n: Raw) => ({ name: n.name, range: parseRange(n.range) })),
      politicalControl: (c.politicalControl ?? []).map((pc: Raw) => ({
        polity: pc.polity, civilizationId: pc.civilizationId ?? null, range: parseRange(pc.range), note: pc.note ?? null, evidence: pc.evidence,
      })),
      sources: (c.sources ?? []).map(source),
    })),
    places: (raw.places ?? []).map(decodePlace),
    events: (raw.events ?? []).map(decodeEvent),
    periods: (raw.periods ?? []).map((p: Raw): Period => ({ id: p.id, name: p.name, range: parseRange(p.range), region: p.region, summary: p.summary })),
    civilizations: (raw.civilizations ?? []).map((c: Raw): Civilization => ({
      id: c.id, name: c.name, range: parseRange(c.range), regions: c.regions ?? [], summary: c.summary,
      geographicalExtent: c.geographicalExtent, capitalName: c.capitalName ?? null, capital: c.capital ?? null,
      evidence: c.evidence, sources: (c.sources ?? []).map(source),
    })),
    collections: (raw.collections ?? []).map((c: Raw): EditorialCollection => ({
      id: c.id, title: c.title, subtitle: c.subtitle, theme: c.theme,
      items: (c.items ?? []).map((i: Raw) => ({ kind: i.kind, id: i.id, note: i.note ?? null })),
    })),
  };
}

/** One dataset from several files (a global file plus one per city). */
export function mergeDatasets(parts: Dataset[]): Dataset {
  if (parts.length === 0) {
    return { metadata: { datasetVersion: "empty", provenance: "curated_seed", description: "", curationNotes: [] },
      cities: [], places: [], events: [], periods: [], civilizations: [], collections: [] };
  }
  return {
    metadata: parts[0].metadata,
    cities: parts.flatMap((p) => p.cities),
    places: parts.flatMap((p) => p.places),
    events: parts.flatMap((p) => p.events),
    periods: parts.flatMap((p) => p.periods),
    civilizations: parts.flatMap((p) => p.civilizations),
    collections: parts.flatMap((p) => p.collections),
  };
}

// ─── City helpers ────────────────────────────────────────────────────────────────────────────────

/** The name in use in a given year, if recorded. */
export const cityNameInYear = (c: City, y: number) => c.historicalNames.find((n) => contains(n.range, y))?.name ?? c.name;
/** Who governed the city in a year (several may overlap, e.g. a city within an empire). */
export const cityControlInYear = (c: City, y: number) => c.politicalControl.filter((pc) => contains(pc.range, y));

export function wikipediaArticleURL(ref: WikipediaRef): string {
  return `https://${ref.language}.wikipedia.org/wiki/${encodeURIComponent(ref.title.replace(/ /g, "_")).replace(/%2C/g, ",")}`;
}
