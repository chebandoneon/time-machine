import { HDate, hdate, nowYear } from "./dates";
import { Coordinate, isValidCoordinate, WikipediaRef } from "./model";
import { HttpClient, Throttle } from "./http";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface WikipediaSummary {
  title: string;
  extract: string;
  articleURL: string | null;
  thumbnailURL: string | null;
  originalImageURL: string | null;
  leadImageFileName: string | null;
  wikidataId: string | null;
  coordinate: Coordinate | null;
  provenance: "live_external";
  licence: "CC BY-SA 4.0";
}

export interface CommonsImage {
  fileName: string;
  imageURL: string;
  thumbnailURL: string | null;
  descriptionPageURL: string | null;
  artist: string | null;
  credit: string | null;
  licenceShortName: string | null;
  licenceURL: string | null;
  attributionRequired: boolean;
  dateTimeOriginal: string | null;
  objectName: string | null;
}

export interface NearbyItem {
  id: string;
  label: string;
  coordinate: Coordinate;
  inception: HDate | null;
  articleURL: string | null;
}

// ─── Parsing (pure, unit-tested with fixtures) ───────────────────────────────────────────────────

/** Upload URL → file name: ".../commons/a/ab/File.jpg" or ".../commons/thumb/a/ab/File.jpg/320px-File.jpg". */
export function fileNameFromUploadURL(url: string): string | null {
  let parts: string[];
  try { parts = new URL(url).pathname.split("/").filter(Boolean); } catch { return null; }
  const i = parts.findIndex((p) => p === "commons" || p === "en" || p === "de");
  if (i === -1) return null;
  let rest = parts.slice(i + 1);
  if (rest[0] === "thumb") rest = rest.slice(1);
  if (rest.length < 3) return null;
  try { return decodeURIComponent(rest[2]); } catch { return rest[2]; }
}

export function parseSummary(raw: any): WikipediaSummary {
  const original = raw.originalimage?.source ?? null;
  return {
    title: raw.title,
    extract: raw.extract ?? "",
    articleURL: raw.content_urls?.desktop?.page ?? null,
    thumbnailURL: raw.thumbnail?.source ?? null,
    originalImageURL: original,
    leadImageFileName: original ? fileNameFromUploadURL(original) : null,
    wikidataId: raw.wikibase_item ?? null,
    coordinate: raw.coordinates ? { latitude: raw.coordinates.lat, longitude: raw.coordinates.lon } : null,
    provenance: "live_external",
    licence: "CC BY-SA 4.0",
  };
}

/** Commons metadata contains HTML; only plain text is displayed. */
export function stripHTML(s: string): string {
  return s.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, " ").trim();
}

export function parseImageInfoList(raw: any): CommonsImage[] {
  const pages: any[] = raw?.query?.pages ?? [];
  const out: CommonsImage[] = [];
  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (page.missing === true || !info) continue;
    const meta = info.extmetadata ?? {};
    const value = (key: string): string | null => {
      const v = meta[key]?.value;
      if (v === undefined || v === null) return null;
      const text = stripHTML(String(v));
      return text ? text : null;
    };
    out.push({
      fileName: String(page.title).replace(/^File:/, ""),
      imageURL: info.url,
      thumbnailURL: info.thumburl ?? null,
      descriptionPageURL: info.descriptionurl ?? null,
      artist: value("Artist"),
      credit: value("Credit"),
      licenceShortName: value("LicenseShortName"),
      licenceURL: value("LicenseUrl"),
      attributionRequired: (value("AttributionRequired") ?? "true").toLowerCase() !== "false",
      dateTimeOriginal: value("DateTimeOriginal"),
      objectName: value("ObjectName"),
    });
  }
  return out;
}

export const parseImageInfo = (raw: any): CommonsImage | null => parseImageInfoList(raw)[0] ?? null;

/** Only free licences may be shown: public domain, CC0, CC BY, CC BY-SA. NC/ND/fair use are rejected. */
export function isFreelyLicensed(img: CommonsImage): boolean {
  const licence = img.licenceShortName?.toLowerCase();
  if (!licence) return false;
  const allowed = ["public domain", "pd", "cc0", "cc by", "cc-by", "cc by-sa", "cc-by-sa"];
  const forbidden = ["nc", "nd", "fair use", "non-free"];
  return allowed.some((a) => licence.startsWith(a)) && !forbidden.some((f) => licence.includes(f));
}

export function attributionLine(img: CommonsImage): string {
  return `${img.artist ?? img.credit ?? "Unknown author"} · ${img.licenceShortName ?? "licence unknown"} · via Wikimedia Commons`;
}

/** Best-effort year from the free-text Commons date. Approximate unless it is a plain ISO date. */
export function imageYear(img: CommonsImage): HDate | null {
  const raw = img.dateTimeOriginal;
  if (!raw) return null;
  const group = raw.split(/\D+/).find((g) => g.length === 4);
  if (!group) return null;
  const year = Number(group);
  if (year < 1000 || year > nowYear()) return null;
  const plainISO = /^\d{4}(-\d{2}(-\d{2})?)?/.test(raw) && !raw.toLowerCase().includes("c");
  return hdate(year, "year", !plainISO);
}

/** "Point(8.544 47.37)" → coordinate (WKT is longitude first). */
export function parseWKTPoint(wkt: string): Coordinate | null {
  const m = /\(([^)]*)\)/.exec(wkt);
  if (!m) return null;
  const nums = m[1].trim().split(/\s+/).map(Number);
  if (nums.length !== 2 || nums.some((n) => !Number.isFinite(n))) return null;
  const c = { latitude: nums[1], longitude: nums[0] };
  return isValidCoordinate(c) ? c : null;
}

/**
 * WDQS xsd:dateTime → astronomical year. SPARQL output follows XSD 1.1, where year 0 = 1 BCE
 * ("-0014" = 15 BCE), i.e. astronomical numbering. Not for Wikidata entity JSON, which differs.
 */
export function parseWikidataTime(s: string): HDate | null {
  const m = /^([+-]?)(\d+)-/.exec(s);
  if (!m) return null;
  return hdate((m[1] === "-" ? -1 : 1) * Number(m[2]));
}

export function nearbyQuery(p: Coordinate, radiusKm: number, limit: number): string {
  return `SELECT ?item ?itemLabel ?coord ?inception ?article WHERE {
  SERVICE wikibase:around {
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:center "Point(${p.longitude} ${p.latitude})"^^geo:wktLiteral .
    bd:serviceParam wikibase:radius "${radiusKm}" .
  }
  ?item wdt:P571 ?inception .
  OPTIONAL { ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en" . }
} LIMIT ${Math.max(1, Math.min(limit, 200))}`;
}

export function parseNearby(raw: any): NearbyItem[] {
  const seen = new Set<string>();
  const out: NearbyItem[] = [];
  for (const b of raw?.results?.bindings ?? []) {
    const id = String(b.item?.value ?? "").split("/").pop();
    const coordinate = b.coord ? parseWKTPoint(b.coord.value) : null;
    if (!id || seen.has(id) || !coordinate) continue;
    seen.add(id);
    out.push({
      id, coordinate, label: b.itemLabel?.value ?? id,
      inception: b.inception ? parseWikidataTime(b.inception.value) : null,
      articleURL: b.article?.value ?? null,
    });
  }
  return out;
}

// ─── Live service ────────────────────────────────────────────────────────────────────────────────

/**
 * Wikipedia, Commons and Wikidata: free, keyless, CORS-enabled APIs. Browsers identify themselves
 * through their own User-Agent; requests are throttled to stay well inside Wikimedia's etiquette.
 */
export class WikimediaService {
  constructor(private http = new HttpClient(undefined, { throttle: new Throttle(5) })) {}

  async summary(ref: WikipediaRef, signal?: AbortSignal): Promise<WikipediaSummary> {
    const title = encodeURIComponent(ref.title.replace(/ /g, "_"));
    return parseSummary(await this.http.json(`https://${ref.language}.wikipedia.org/api/rest_v1/page/summary/${title}`, { signal }));
  }

  private commonsURL(params: Record<string, string>): string {
    // origin=* enables anonymous CORS on the Action API.
    const q = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*", ...params });
    return `https://commons.wikimedia.org/w/api.php?${q}`;
  }

  async imageInfo(fileName: string, width = 1024, signal?: AbortSignal): Promise<CommonsImage | null> {
    const url = this.commonsURL({ prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: String(width), titles: `File:${fileName}` });
    return parseImageInfo(await this.http.json(url, { signal }));
  }

  /** Freely licensed Commons images matching a query (for Compare). */
  async searchImages(query: string, limit = 24, width = 1024, signal?: AbortSignal): Promise<CommonsImage[]> {
    const url = this.commonsURL({
      generator: "search", gsrnamespace: "6", gsrsearch: `${query} filetype:bitmap`, gsrlimit: String(Math.max(1, Math.min(limit, 50))),
      prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: String(width),
    });
    return parseImageInfoList(await this.http.json(url, { signal })).filter(isFreelyLicensed);
  }

  async nearby(point: Coordinate, radiusKm: number, limit = 40, signal?: AbortSignal): Promise<NearbyItem[]> {
    const q = new URLSearchParams({ query: nearbyQuery(point, radiusKm, limit), format: "json" });
    return parseNearby(await this.http.json(`https://query.wikidata.org/sparql?${q}`, { signal, headers: { Accept: "application/sparql-results+json" } }));
  }
}
