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
  get askHistorianURL() { return this.supabaseUrl ? `${this.supabaseUrl}/functions/v1/ask-historian` : null; },
  get isAIConfigured() { return !!(this.supabaseUrl && this.supabaseAnonKey); },
};
