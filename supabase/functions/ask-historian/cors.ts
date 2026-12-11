/**
 * CORS for the browser app. ALLOWED_ORIGINS is a comma-separated list of origins (for example
 * "https://time-machine.example.org,http://localhost:5173"); unset or "*" allows any origin.
 * The anon key the browser sends is publishable, so CORS limits which sites can embed the
 * assistant, not who can call it: use rate limits / Supabase policies for abuse protection.
 */
export function corsHeaders(requestOrigin: string | null, allowedOrigins: string | undefined): Record<string, string> {
  const base = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "86400",
  };
  const list = (allowedOrigins ?? "*").split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean);
  if (list.length === 0 || list.includes("*")) return { ...base, "Access-Control-Allow-Origin": "*" };
  if (requestOrigin && list.includes(requestOrigin)) return { ...base, "Access-Control-Allow-Origin": requestOrigin, Vary: "Origin" };
  return { ...base, Vary: "Origin" }; // no Allow-Origin: the browser blocks the response
}
