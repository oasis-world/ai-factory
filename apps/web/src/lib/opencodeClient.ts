import { SUPABASE_ANON_KEY } from './supabaseConfig'

/**
 * Browser entry point for the server-side OpenCode proxy. The OpenCode Go
 * API key never appears here: `/api/opencode/*` is backed by the Vite dev
 * middleware locally and, in production, by the Supabase Edge Function
 * (`supabase/functions/opencode-llm`) holding the key as a server secret.
 * In production, Vercel (`vercel.json` rewrites), Cloudflare Workers
 * (`workers/opencode-proxy.js`) and Cloudflare Pages
 * (`functions/api/opencode/[[path]].js`) all forward `/api/opencode/*` to
 * that Edge Function.
 */
export const OPENCODE_PROXY_BASE = '/api/opencode'

/**
 * Headers for the proxy base. The public Supabase publishable key rides
 * along as `apikey` so the Edge Function gateway accepts the call; it is
 * not a secret (RLS-guarded) and the dev middleware simply ignores it.
 */
export function opencodeProxyHeaders(): Record<string, string> {
  return SUPABASE_ANON_KEY ? { apikey: SUPABASE_ANON_KEY } : {}
}

/**
 * Whether the server proxy has an OpenCode key configured. Any failure —
 * including a static host serving index.html for the unknown path — reads
 * as "not configured", so the UI falls back to local Ollama / a typed key.
 */
export async function probeOpencodeServer(): Promise<boolean> {
  try {
    const response = await fetch(`${OPENCODE_PROXY_BASE}/config`, {
      headers: opencodeProxyHeaders(),
    })
    if (!response.ok) return false
    const data = await response.json() as { configured?: unknown }
    return data.configured === true
  } catch {
    return false
  }
}
