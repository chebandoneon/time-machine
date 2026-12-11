/**
 * Build-time configuration (set in .env.local or your host's environment variables).
 * No secret belongs here: the Supabase anon key is publishable (row-level security protects data),
 * and the AI provider key lives only in the Supabase Edge Function's secrets.
 */
const env = import.meta.env;
const clean = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().replace(/\/+$/, "") : null);

export const config = {
  /** e.g. https://abcd.supabase.co */
  supabaseUrl: clean(env.VITE_SUPABASE_URL),
  supabaseAnonKey: clean(env.VITE_SUPABASE_ANON_KEY),
  /** CARTO basemaps key for the "Atlas" map. Sent with every tile request, so it is public by design:
   *  restrict it to your site's address in the CARTO dashboard. Optional: without it, Atlas is hidden. */
  cartoApiKey: clean(env.VITE_CARTO_API_KEY),
  /** Where "Report a problem" opens a prefilled report, e.g. https://github.com/OWNER/REPO/issues/new.
   *  Optional: without it the report is copied for the user to send. */
  reportIssueURL: (() => { const u = clean(env.VITE_REPORT_ISSUE_URL); try { return u && /^https:\/\//.test(u) ? new URL(u).toString() : null; } catch { return null; } })(),
  get askHistorianURL() { return this.supabaseUrl ? `${this.supabaseUrl}/functions/v1/ask-historian` : null; },
  get isAIConfigured() { return !!(this.supabaseUrl && this.supabaseAnonKey); },
};
