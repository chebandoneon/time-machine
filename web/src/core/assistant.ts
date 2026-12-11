import { formatDate, formatRange, formatYear, contains } from "./dates";
import {
  cityControlInYear, Confidence, Dataset, Evidence, evidenceRank, EVIDENCE_SHORT, HistoricalEvent, Place, Source, weakestEvidence,
} from "./model";
import { defaultFilter, matchesPlace } from "./query";
import { normalize, SearchIndex } from "./search";
import { HttpClient, HttpError } from "./http";

export interface ContextRecord {
  /** "place:<id>", "event:<id>", "city:<id>" or "civ:<id>". */
  id: string;
  kind: "place" | "event" | "city" | "civilization";
  title: string;
  dateLabel: string;
  evidence: Evidence;
  confidence: Confidence;
  text: string;
  sources: { name: string; url: string | null }[];
}

export interface HistorianContext {
  cityId: string | null;
  cityName: string | null;
  selectedYear: number | null;
  selectedYearLabel: string | null;
  selectedPlaceId: string | null;
  records: ContextRecord[];
}

export interface Claim { text: string; evidence: Evidence; recordIds: string[]; sourceURLs: string[] }

export interface Answer {
  origin: "ai_grounded" | "records_only";
  summary: string;
  claims: Claim[];
  /** The records were not enough to answer: the UI shows this prominently. */
  insufficientEvidence: boolean;
  caveats: string[];
  model: string | null;
}

const sourceRefs = (s: Source[]) => s.map((x) => ({ name: x.name, url: x.url }));

export function placeRecord(p: Place): ContextRecord {
  const phases = p.phases.map((ph) => `${formatRange(ph.range)}: ${ph.title} (${EVIDENCE_SHORT[ph.evidence].toLowerCase()})`);
  return {
    id: `place:${p.id}`, kind: "place", title: p.name, dateLabel: formatRange(p.existence), evidence: p.evidence,
    confidence: p.confidence, sources: sourceRefs(p.sources),
    text: [p.summary, p.significance, ...(phases.length ? [`Phases: ${phases.join("; ")}`] : [])].join(" "),
  };
}

export function eventRecord(e: HistoricalEvent): ContextRecord {
  return {
    id: `event:${e.id}`, kind: "event", title: e.title, dateLabel: formatDate(e.date.start), evidence: e.evidence,
    confidence: e.confidence, text: e.summary, sources: sourceRefs(e.sources),
  };
}

/**
 * Retrieves the records relevant to what the user is looking at: the selected place, the city with
 * who governed it that year, records the question names (so "compare Zurich with Sofia" works),
 * places standing that year, nearby-in-time events and civilisations active then.
 */
export function buildContext(d: Dataset, cityId: string | null, year: number | null, selectedPlaceId: string | null,
  question: string, limit = 24): HistorianContext {
  const records: ContextRecord[] = [];
  const seen = new Set<string>();
  const add = (r: ContextRecord) => { if (!seen.has(r.id)) { seen.add(r.id); records.push(r); } };
  const city = d.cities.find((c) => c.id === cityId) ?? null;

  const selected = selectedPlaceId ? d.places.find((p) => p.id === selectedPlaceId) : undefined;
  if (selected) add(placeRecord(selected));

  if (city) {
    let text = city.summary;
    if (year !== null) {
      const control = cityControlInYear(city, year);
      text += control.length
        ? ` In ${formatYear(year)} the city was under: ${control.map((c) => `${c.polity} (${EVIDENCE_SHORT[c.evidence].toLowerCase()})`).join("; ")}.`
        : ` No political-control record covers ${formatYear(year)}.`;
    }
    add({ id: `city:${city.id}`, kind: "city", title: city.name, dateLabel: "", evidence: "documented_fact", confidence: "high", text, sources: sourceRefs(city.sources) });
  }

  const index = new SearchIndex(d.cities, d.places, d.events);
  for (const token of question.split(" ").filter((t) => [...t].length > 3)) {
    for (const hit of index.search(token, 3)) {
      if (hit.kind === "place") add(placeRecord(hit.place));
      else if (hit.kind === "event") add(eventRecord(hit.event));
      else {
        const c = hit.city;
        add({ id: `city:${c.id}`, kind: "city", title: c.name, dateLabel: "", evidence: "documented_fact", confidence: "high",
          text: c.summary + (year !== null ? ` Control in that year: ${cityControlInYear(c, year).map((x) => x.polity).join("; ")}` : ""),
          sources: sourceRefs(c.sources) });
      }
    }
  }

  const filter = defaultFilter({ year, cityId });
  d.places.filter((p) => (cityId === null || p.cityId === cityId) && matchesPlace(filter, p)).slice(0, 10).forEach((p) => add(placeRecord(p)));
  const ref = year ?? 0;
  d.events.filter((e) => cityId === null || e.cityId === cityId)
    .sort((a, b) => Math.abs(a.date.start.y - ref) - Math.abs(b.date.start.y - ref))
    .slice(0, 6).forEach((e) => add(eventRecord(e)));

  if (year !== null) {
    for (const c of d.civilizations.filter((c) => contains(c.range, year))) {
      add({ id: `civ:${c.id}`, kind: "civilization", title: c.name, dateLabel: formatRange(c.range), evidence: c.evidence,
        confidence: c.evidence === "documented_fact" ? "high" : "medium", text: c.summary, sources: sourceRefs(c.sources) });
    }
  }

  return {
    cityId, cityName: city?.name ?? null, selectedYear: year, selectedYearLabel: year === null ? null : formatYear(year),
    selectedPlaceId, records: records.slice(0, limit),
  };
}

/**
 * Defence in depth (the backend does the same): a claim citing no retrieved record is at most an
 * interpretation, a claim is never stronger than the strongest record it cites, unknown record ids
 * are dropped, and source links must belong to cited records.
 */
export function enforceGrounding(answer: Answer, context: HistorianContext): Answer {
  const known = new Map(context.records.map((r) => [r.id, r]));
  const claims = answer.claims.map((claim) => {
    const cited = claim.recordIds.map((id) => known.get(id)).filter((r): r is ContextRecord => !!r);
    let evidence = claim.evidence;
    if (cited.length === 0) evidence = weakestEvidence(evidence, "historical_interpretation");
    else {
      const strongest = cited.map((r) => r.evidence).reduce((a, b) => (evidenceRank(a) <= evidenceRank(b) ? a : b));
      evidence = weakestEvidence(evidence, strongest);
    }
    const allowedURLs = new Set(cited.flatMap((r) => r.sources.map((s) => s.url).filter(Boolean)));
    return { text: claim.text, evidence, recordIds: cited.map((r) => r.id), sourceURLs: claim.sourceURLs.filter((u) => allowedURLs.has(u)) };
  });
  return { ...answer, origin: "ai_grounded", claims };
}

const STOP_WORDS = new Set([
  "about", "what", "when", "where", "which", "while", "with", "this", "that", "there", "their", "these", "those",
  "tell", "explain", "happening", "happened", "here", "from", "have", "were", "was", "did", "does", "into",
  "between", "other", "similar", "compare", "important", "why", "who", "controlled", "look", "like",
]);

/** Content words of a question, without stop words and years. */
export function keywords(question: string): string[] {
  return normalize(question).split(/[^\p{L}\p{N}]+/u)
    .filter((w) => [...w].length > 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

/**
 * Used when no AI service is configured or it fails. Never writes prose about history: it returns
 * the stored records that match the question, verbatim, and says so.
 */
export function recordsOnlyAnswer(question: string, context: HistorianContext): Answer {
  const terms = keywords(question);
  const scored = context.records.map((r, i) => {
    const title = normalize(r.title), body = normalize(r.text);
    return { r, i, score: terms.reduce((s, t) => s + (title.includes(t) ? 3 : 0) + (body.includes(t) ? 1 : 0), 0) };
  });
  const matched = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).map((x) => x.r);
  const chosen = (matched.length ? matched : context.records).slice(0, 5);
  return {
    origin: "records_only",
    summary: matched.length
      ? "These stored records match your question. No AI answer was generated."
      : "No stored record directly matches your question. These are the records for your current view.",
    claims: chosen.map((r) => ({
      text: `${r.title}${r.dateLabel ? ` (${r.dateLabel})` : ""}: ${r.text}`,
      evidence: r.evidence, recordIds: [r.id], sourceURLs: r.sources.map((s) => s.url).filter((u): u is string => !!u),
    })),
    insufficientEvidence: matched.length === 0,
    caveats: ["Shown without AI interpretation. Read the sources for full context."],
    model: null,
  };
}

/** Calls the ask-historian Supabase Edge Function, which holds the AI key server-side. */
export async function askRemote(endpoint: string, anonKey: string, question: string, context: HistorianContext,
  http = new HttpClient(undefined, { retry: { maxAttempts: 2, baseDelayMs: 1000, maxDelayMs: 4000 }, timeoutMs: 90000 })): Promise<Answer> {
  const res = await http.request(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${anonKey}`, apikey: anonKey },
    body: JSON.stringify({ question, context }),
  });
  const body = await res.json();
  if (!body || !Array.isArray(body.claims)) throw new HttpError(502, "malformed answer");
  return enforceGrounding(body as Answer, context);
}
