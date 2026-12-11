// Run with:  deno test supabase/functions/ask-historian/grounding.test.ts
import { assertEquals, assert } from "jsr:@std/assert@1";
import { enforceGrounding, buildUserMessage, SYSTEM_PROMPT, type ContextRecord, type Answer } from "./grounding.ts";

const records: ContextRecord[] = [
  { id: "place:rome-colosseum", kind: "place", title: "Colosseum", dateLabel: "c. 72 CE – present", evidence: "documented_fact",
    confidence: "high", text: "…", sources: [{ name: "Wikipedia", url: "https://en.wikipedia.org/wiki/Colosseum" }] },
  { id: "event:ev-rome-753bce", kind: "event", title: "Traditional founding of Rome", dateLabel: "753 BCE",
    evidence: "historical_interpretation", confidence: "low", text: "…",
    sources: [{ name: "Wikipedia", url: "https://en.wikipedia.org/wiki/Founding_of_Rome" }] },
];

const base: Answer = { origin: "ai_grounded", summary: "s", insufficientEvidence: false, caveats: [], model: "m", claims: [] };

Deno.test("claims citing unknown records lose those ids and are capped at interpretation", () => {
  const out = enforceGrounding({ ...base, claims: [
    { text: "x", evidence: "documented_fact", recordIds: ["place:invented"], sourceURLs: ["https://evil.example"] },
  ] }, records);
  assertEquals(out.claims[0].recordIds, []);
  assertEquals(out.claims[0].evidence, "historical_interpretation");
  assertEquals(out.claims[0].sourceURLs, []);
});

Deno.test("a claim cannot be stronger than the record it cites", () => {
  const out = enforceGrounding({ ...base, claims: [
    { text: "Rome was founded in 753 BCE", evidence: "documented_fact", recordIds: ["event:ev-rome-753bce"],
      sourceURLs: ["https://en.wikipedia.org/wiki/Founding_of_Rome"] },
  ] }, records);
  assertEquals(out.claims[0].evidence, "historical_interpretation");
  assertEquals(out.claims[0].sourceURLs, ["https://en.wikipedia.org/wiki/Founding_of_Rome"]);
});

Deno.test("well-grounded claims are kept", () => {
  const out = enforceGrounding({ ...base, claims: [
    { text: "c", evidence: "documented_fact", recordIds: ["place:rome-colosseum"], sourceURLs: ["https://en.wikipedia.org/wiki/Colosseum"] },
  ] }, records);
  assertEquals(out.claims[0].evidence, "documented_fact");
});

Deno.test("user message carries the view and the records, system prompt stays static", () => {
  const msg = buildUserMessage("Why?", { cityName: "Rome", selectedYearLabel: "80 CE", records });
  assert(msg.includes("Selected year: 80 CE"));
  assert(msg.includes("place:rome-colosseum"));
  assert(!SYSTEM_PROMPT.includes("Rome"));
});
