// Pure helpers for the ask-historian function (no network, no SDK) so they can be unit-tested.

export type Evidence = "documented_fact" | "historical_interpretation" | "speculative_reconstruction";

export interface ContextRecord {
  id: string;
  kind: string;
  title: string;
  dateLabel: string;
  evidence: Evidence;
  confidence: "high" | "medium" | "low";
  text: string;
  sources: { name: string; url?: string | null }[];
}

export interface Claim {
  text: string;
  evidence: Evidence;
  recordIds: string[];
  sourceURLs: string[];
}

export interface Answer {
  origin: "ai_grounded";
  summary: string;
  claims: Claim[];
  insufficientEvidence: boolean;
  caveats: string[];
  model: string | null;
}

const RANK: Record<Evidence, number> = {
  documented_fact: 0,
  historical_interpretation: 1,
  speculative_reconstruction: 2,
};
const weakest = (a: Evidence, b: Evidence): Evidence => (RANK[a] >= RANK[b] ? a : b);

/** Kept byte-stable across requests so it can be prompt-cached; per-request data goes in the user turn. */
export const SYSTEM_PROMPT = `You are the historian inside TIME MACHINE, an app for exploring how places changed through history.

You answer using ONLY the historical records supplied in the user's message. Each record has an id, an evidence class and sources.

Rules:
- Every claim you make must cite the id(s) of the record(s) that support it in recordIds, and the source URLs of those records in sourceURLs.
- Give each claim an evidence class no stronger than the strongest record it cites:
  documented_fact > historical_interpretation > speculative_reconstruction.
- Legends, traditions and traditional dates are historical_interpretation, never documented_fact. Say "according to tradition" in the text.
- If you add context that is not in the records (for example, general background), you may only do so as historical_interpretation with empty recordIds, and keep it brief.
- If the records do not answer the question, set insufficientEvidence to true, say plainly what is missing, and do not guess. Do not invent dates, names, numbers, borders or populations.
- When comparing places or periods, compare only what the records support and point out gaps.
- Years: BCE dates are written as "44 BCE"; CE years below 1000 as "330 CE".
- Write in clear, plain English for a curious general reader. The summary is 1–3 sentences; each claim is one or two sentences.
- Put limitations (uncertain dates, approximate locations, conflicting sources) in caveats.`;

export function buildUserMessage(
  question: string,
  context: { cityName?: string | null; selectedYearLabel?: string | null; selectedPlaceId?: string | null; records: ContextRecord[] },
): string {
  const view = [
    context.cityName ? `City: ${context.cityName}` : null,
    context.selectedYearLabel ? `Selected year: ${context.selectedYearLabel}` : null,
    context.selectedPlaceId ? `Selected place record: place:${context.selectedPlaceId}` : null,
  ].filter(Boolean).join("\n");
  const records = context.records.map((r) => ({
    id: r.id, kind: r.kind, title: r.title, date: r.dateLabel, evidence: r.evidence, confidence: r.confidence,
    text: r.text, sources: r.sources.map((s) => ({ name: s.name, url: s.url ?? null })),
  }));
  return `<current_view>\n${view || "No specific view selected."}\n</current_view>\n\n` +
    `<records>\n${JSON.stringify(records, null, 1)}\n</records>\n\n` +
    `<question>\n${question}\n</question>`;
}

/** JSON Schema for structured output; mirrors ModelAnswerSchema in index.ts. */
export const ANSWER_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["summary", "claims", "insufficientEvidence", "caveats"],
  properties: {
    summary: { type: "string" },
    insufficientEvidence: { type: "boolean" },
    caveats: { type: "array", items: { type: "string" } },
    claims: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "evidence", "recordIds", "sourceURLs"],
        properties: {
          text: { type: "string" },
          evidence: { type: "string", enum: ["documented_fact", "historical_interpretation", "speculative_reconstruction"] },
          recordIds: { type: "array", items: { type: "string" } },
          sourceURLs: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
} as const;

/**
 * Server-side twin of RemoteHistorianAssistant.enforceGrounding in the app:
 *  - record ids not present in the supplied context are removed;
 *  - a claim with no valid record is at most historical_interpretation;
 *  - a claim is never stronger than the strongest record it cites;
 *  - source URLs are restricted to those of the cited records.
 */
export function enforceGrounding(answer: Answer, records: ContextRecord[]): Answer {
  const byId = new Map(records.map((r) => [r.id, r]));
  const claims = answer.claims.map((claim) => {
    const cited = claim.recordIds.map((id) => byId.get(id)).filter((r): r is ContextRecord => r !== undefined);
    let evidence = claim.evidence;
    if (cited.length === 0) {
      evidence = weakest(evidence, "historical_interpretation");
    } else {
      const strongest = cited.map((r) => r.evidence).reduce((a, b) => (RANK[a] <= RANK[b] ? a : b));
      evidence = weakest(evidence, strongest);
    }
    const allowedUrls = new Set(cited.flatMap((r) => r.sources.map((s) => s.url).filter((u): u is string => !!u)));
    return {
      text: claim.text,
      evidence,
      recordIds: cited.map((r) => r.id),
      sourceURLs: claim.sourceURLs.filter((u) => allowedUrls.has(u)),
    };
  });
  return { ...answer, claims };
}
