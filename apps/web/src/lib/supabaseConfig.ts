/**
 * Supabase connection settings shared with the sibling `one-hour` repo:
 * both apps point at the SAME Supabase project (one auth pool, one
 * Postgres), so the values here are copied from one-hour's `.env.local`.
 * Vite inlines VITE_* env at build time. The publishable key is a public
 * browser value guarded by RLS; the service-role key must never appear here.
 *
 * Unset values keep the app purely local: no network call is attempted.
 */
export const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL ?? '').trim()

export const SUPABASE_ANON_KEY = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim()

export function isSupabaseConfigured(): boolean {
  return SUPABASE_URL !== '' && SUPABASE_ANON_KEY !== ''
}
