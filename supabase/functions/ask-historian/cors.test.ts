import { assertEquals } from "jsr:@std/assert@1";
import { corsHeaders } from "./cors.ts";

Deno.test("any origin allowed by default", () => {
  assertEquals(corsHeaders("https://a.example", undefined)["Access-Control-Allow-Origin"], "*");
  assertEquals(corsHeaders(null, "*")["Access-Control-Allow-Origin"], "*");
});

Deno.test("listed origin echoed, others refused", () => {
  const allowed = "https://tm.example.org, http://localhost:5173/";
  assertEquals(corsHeaders("https://tm.example.org", allowed)["Access-Control-Allow-Origin"], "https://tm.example.org");
  assertEquals(corsHeaders("http://localhost:5173", allowed)["Access-Control-Allow-Origin"], "http://localhost:5173");
  assertEquals(corsHeaders("https://evil.example", allowed)["Access-Control-Allow-Origin"], undefined);
  assertEquals(corsHeaders(null, allowed)["Access-Control-Allow-Origin"], undefined);
});
