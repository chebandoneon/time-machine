// Supabase Edge Function: ask-historian
//
// Answers a historical question using ONLY the records the app retrieved for the user's current
// view (place, city, year). The Anthropic API key is a server-side secret (ANTHROPIC_API_KEY) and
// never reaches the device. The response is structured JSON in which every claim carries an
// evidence class and the ids of the records that support it; the function re-checks that grounding
// before returning, so the model cannot present an unsupported statement as documented fact.
//
// Deploy:  supabase secrets set ANTHROPIC_API_KEY=...   then   supabase functions deploy ask-historian

import Anthropic from "npm:@anthropic-ai/sdk@^1";
import { z } from "npm:zod@^3.23";
import { enforceGrounding, SYSTEM_PROMPT, buildUserMessage, ANSWER_JSON_SCHEMA, type Answer } from "./grounding.ts";
import { corsHeaders } from "./cors.ts";

const MODEL = Deno.env.get("HISTORIAN_MODEL") ?? "claude-opus-5-5";
const MAX_QUESTION_CHARS = 600;
const MAX_RECORDS = 40;

const RecordSchema = z.object({
  id: z.string().max(120),
  kind: z.string().max(20),
  title: z.string().max(300),
  dateLabel: z.string().max(80),
  evidence: z.enum(["documented_fact", "historical_interpretation", "speculative_reconstruction"]),
  confidence: z.enum(["high", "medium", "low"]),
  text: z.string().max(4000),
  sources: z.array(z.object({ name: z.string().max(300), url: z.string().max(500).nullable().optional() })).max(10),
});

const RequestSchema = z.object({
  question: z.string().min(2).max(MAX_QUESTION_CHARS),
  context: z.object({
    cityId: z.string().nullable().optional(),
    cityName: z.string().nullable().optional(),
    selectedYear: z.number().int().nullable().optional(),
    selectedYearLabel: z.string().nullable().optional(),
    selectedPlaceId: z.string().nullable().optional(),
    records: z.array(RecordSchema).max(MAX_RECORDS),
  }),
});

const ClaimSchema = z.object({
  text: z.string(),
  evidence: z.enum(["documented_fact", "historical_interpretation", "speculative_reconstruction"]),
  recordIds: z.array(z.string()),
  sourceURLs: z.array(z.string()),
});
const ModelAnswerSchema = z.object({
  summary: z.string(),
  claims: z.array(ClaimSchema),
  insufficientEvidence: z.boolean(),
  caveats: z.array(z.string()),
});

const client = new Anthropic(); // reads ANTHROPIC_API_KEY from the function's secrets

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("Origin"), Deno.env.get("ALLOWED_ORIGINS"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let parsed;
  try {
    parsed = RequestSchema.safeParse(await req.json());
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  if (!parsed.success) return json({ error: "invalid_request", details: parsed.error.issues.slice(0, 5) }, 400);
  const { question, context } = parsed.data;

  if (context.records.length === 0) {
    const empty: Answer = {
      origin: "ai_grounded", summary: "There are no stored records for this view, so the question cannot be answered reliably.",
      claims: [], insufficientEvidence: true, caveats: ["No historical records were available for grounding."], model: null,
    };
    return json(empty);
  }

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      // Thinking is always on for this model; effort controls depth (its default is medium — set explicitly).
      output_config: { effort: "medium", format: { type: "json_schema", schema: ANSWER_JSON_SCHEMA } },
      // If a safety classifier declines, the API retries on a fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(question, context) }],
    });

    if (response.stop_reason === "refusal") {
      return json({
        origin: "ai_grounded", summary: "The AI assistant declined to answer this question.", claims: [],
        insufficientEvidence: true, caveats: ["The request was declined by the model's safety system."], model: response.model,
      } satisfies Answer);
    }
    if (response.stop_reason === "max_tokens") {
      return json({ error: "answer_truncated" }, 502);
    }

    const text = response.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    const modelAnswer = ModelAnswerSchema.safeParse(JSON.parse(text));
    if (!modelAnswer.success) return json({ error: "malformed_model_output" }, 502);

    return json(enforceGrounding({ ...modelAnswer.data, origin: "ai_grounded", model: response.model }, context.records));
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "rate_limited" }, 429);
    if (error instanceof Anthropic.AuthenticationError) return json({ error: "ai_not_configured" }, 503);
    if (error instanceof Anthropic.APIError) return json({ error: "ai_upstream_error", status: error.status }, 502);
    if (error instanceof SyntaxError) return json({ error: "malformed_model_output" }, 502);
    console.error(error);
    return json({ error: "internal_error" }, 500);
  }
});
