import { describe, expect, it } from "vitest";
import { buildContext, enforceGrounding, keywords, recordsOnlyAnswer } from "../src/core/assistant";
import { conventionalYear } from "../src/core/dates";
import { expired, recents, Visit } from "../src/core/history";
import { HttpClient, HttpError, Throttle } from "../src/core/http";
import {
  attributionLine, imageYear, isFreelyLicensed, nearbyQuery, parseImageInfo, parseImageInfoList, parseNearby, parseSummary,
  parseWikidataTime, parseWKTPoint,
} from "../src/core/wikimedia";
import { fixture, seed } from "./helpers";

describe("Wikimedia parsing", () => {
  it("parses a Wikipedia summary", () => {
    const s = parseSummary(fixture("wikipedia_summary"));
    expect(s.title).toBe("Grossmünster");
    expect(s.wikidataId).toBe("Q_FIXTURE");
    expect(s.leadImageFileName).toBe("Fixture_Image.jpg");
    expect(s.coordinate?.latitude).toBe(47.37);
    expect(s.provenance).toBe("live_external");
  });

  it("parses Commons licence metadata", () => {
    const info = parseImageInfo(fixture("commons_imageinfo"))!;
    expect(info.fileName).toBe("Fixture_Image.jpg");
    expect(info.artist).toBe("Example Photographer");
    expect(info.objectName).toBe("Fixture & test");
    expect(info.licenceShortName).toBe("CC BY-SA 4.0");
    expect(info.attributionRequired).toBe(true);
    expect(isFreelyLicensed(info)).toBe(true);
    expect(attributionLine(info)).toContain("Example Photographer");
  });

  it("rejects non-commercial images", () => {
    const info = parseImageInfo(fixture("commons_nc"))!;
    expect(isFreelyLicensed(info)).toBe(false);
    expect(info.attributionRequired).toBe(false);
  });

  it("parses Commons search results and image years", () => {
    const list = parseImageInfoList(fixture("commons_search"));
    expect(list.length).toBe(3);
    expect(list.filter(isFreelyLicensed).map((i) => i.fileName)).toEqual(["Old_view.jpg", "New_view.jpg"]);
    expect(imageYear(list[0])?.y).toBe(1895);
    expect(imageYear(list[0])?.approx).toBe(false);
    expect(imageYear(list[1])?.approx).toBe(true);
    expect(imageYear(list[2])).toBeNull();
  });

  it("handles a missing Commons file", () => expect(parseImageInfo(fixture("commons_missing"))).toBeNull());

  it("parses nearby Wikidata items", () => {
    const items = parseNearby(fixture("wikidata_nearby"));
    expect(items.map((i) => i.id)).toEqual(["Q100001", "Q100002"]);
    expect(items[0].coordinate.longitude).toBe(8.544);
    expect(items[0].inception?.y).toBe(1100);
    expect(conventionalYear(items[1].inception!)).toBe(15);
    expect(items[1].label).toBe("Q100002");
  });

  it("parses WKT and XSD times", () => {
    expect(parseWKTPoint("Point(12.4922 41.8902)")?.latitude).toBe(41.8902);
    expect(parseWKTPoint("Point(200 100)")).toBeNull();
    expect(parseWikidataTime("+0330-05-11T00:00:00Z")?.y).toBe(330);
    expect(parseWikidataTime("not a date")).toBeNull();
    expect(nearbyQuery({ latitude: 47.37, longitude: 8.54 }, 1, 5000).endsWith("LIMIT 200")).toBe(true);
  });
});

function scripted(responses: [number, Record<string, string>, string][]) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    const [status, headers, body] = responses.shift()!;
    return new Response(body, { status, headers });
  };
  return { calls, fetcher };
}

describe("HTTP client", () => {
  it("retries 429 honouring Retry-After", async () => {
    const t = scripted([[429, { "Retry-After": "2" }, ""], [200, {}, "{}"]]);
    const sleeps: number[] = [];
    await new HttpClient(t.fetcher, { sleep: async (ms) => { sleeps.push(ms); } }).json("https://example.org");
    expect(t.calls.length).toBe(2);
    expect(sleeps).toEqual([2000]);
  });

  it("does not retry client errors", async () => {
    const t = scripted([[404, {}, "nope"]]);
    await expect(new HttpClient(t.fetcher, { sleep: async () => {} }).request("https://example.org")).rejects.toMatchObject({ status: 404, body: "nope" });
    expect(t.calls.length).toBe(1);
  });

  it("gives up after max attempts with exponential backoff", async () => {
    const t = scripted(Array.from({ length: 5 }, () => [503, {}, ""] as [number, Record<string, string>, string]));
    const sleeps: number[] = [];
    await expect(new HttpClient(t.fetcher, { retry: { maxAttempts: 3, baseDelayMs: 500, maxDelayMs: 8000 }, sleep: async (ms) => { sleeps.push(ms); } })
      .request("https://example.org")).rejects.toBeInstanceOf(HttpError);
    expect(t.calls.length).toBe(3);
    expect(sleeps).toEqual([500, 1000]);
  });

  it("retries network failures", async () => {
    let n = 0;
    const fetcher = async () => { if (n++ === 0) throw new TypeError("Failed to fetch"); return new Response("{}"); };
    await new HttpClient(fetcher, { sleep: async () => {} }).json("https://example.org");
    expect(n).toBe(2);
  });

  it("throttles requests", () => {
    const th = new Throttle(2);
    expect([th.reserve(1000), th.reserve(1000), th.reserve(1000)]).toEqual([0, 500, 1000]);
  });
});

describe("AI historian", () => {
  const d = seed();

  it("builds context with selection, control and sources", () => {
    const ctx = buildContext(d, "zurich", 1519, "zurich-grossmuenster", "Why was this church important?");
    expect(ctx.records[0].id).toBe("place:zurich-grossmuenster");
    expect(ctx.selectedYearLabel).toBe("1519");
    expect(ctx.records.find((r) => r.id === "city:zurich")!.text).toContain("Old Swiss Confederacy");
    expect(ctx.records.every((r) => r.sources.length > 0)).toBe(true);
    expect(ctx.records.length).toBeLessThanOrEqual(24);
  });

  it("pulls in both cities for comparisons", () => {
    const ctx = buildContext(d, "zurich", 1500, null, "Compare Zurich in 1500 with Sofia in 1500");
    expect(ctx.records.find((r) => r.id === "city:sofia")!.text).toContain("Ottoman");
  });

  it("extracts keywords without stop words or years", () => {
    expect(keywords("What was happening here in 1450?")).toEqual([]);
    expect(keywords("Tell me about the Colosseum")).toEqual(["colosseum"]);
  });

  it("records-only mode never generates prose", () => {
    const ctx = buildContext(d, "rome", 80, null, "Tell me about the Colosseum");
    const a = recordsOnlyAnswer("Tell me about the Colosseum", ctx);
    expect(a.origin).toBe("records_only");
    expect(a.model).toBeNull();
    expect(a.claims[0].text.startsWith("Colosseum")).toBe(true);
    const texts = ctx.records.map((r) => r.text);
    for (const c of a.claims) {
      expect(texts.some((t) => c.text.endsWith(t))).toBe(true);
      expect(c.recordIds.length).toBe(1);
    }
  });

  it("enforces grounding", () => {
    const ctx = buildContext(d, "rome", -752, null, "founding");
    const fixed = enforceGrounding({ origin: "ai_grounded", summary: "s", insufficientEvidence: false, caveats: [], model: "m", claims: [
      { text: "Uncited", evidence: "documented_fact", recordIds: ["place:does-not-exist"], sourceURLs: ["https://evil.example"] },
      { text: "Rome founded 753 BCE", evidence: "documented_fact", recordIds: ["event:ev-rome-753bce"], sourceURLs: [] },
    ] }, ctx);
    expect(fixed.claims[0].evidence).toBe("historical_interpretation");
    expect(fixed.claims[0].recordIds).toEqual([]);
    expect(fixed.claims[0].sourceURLs).toEqual([]);
    if (ctx.records.some((r) => r.id === "event:ev-rome-753bce")) expect(fixed.claims[1].evidence).toBe("historical_interpretation");
  });
});

describe("exploration history", () => {
  it("dedupes and orders recents", () => {
    const t = 1_000_000_000;
    const v: Visit[] = [
      { kind: "place", id: "a", title: "A", year: null, at: t },
      { kind: "place", id: "b", title: "B", year: 1500, at: t + 10_000 },
      { kind: "place", id: "a", title: "A", year: 1200, at: t + 20_000 },
      { kind: "city", id: "a", title: "City A", year: null, at: t + 5_000 },
    ];
    const r = recents(v);
    expect(r.map((x) => x.title)).toEqual(["A", "B", "City A"]);
    expect(r[0].year).toBe(1200);
    expect(recents(v, 1).length).toBe(1);
  });

  it("applies retention", () => {
    const now = 10_000_000_000;
    const old: Visit = { kind: "place", id: "o", title: "o", year: null, at: now - 40 * 86_400_000 };
    const fresh: Visit = { kind: "place", id: "f", title: "f", year: null, at: now - 86_400_000 };
    expect(expired([old, fresh], 30, now).map((x) => x.id)).toEqual(["o"]);
    expect(expired([old], 0, now)).toEqual([]);
  });
});
