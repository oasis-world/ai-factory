/**
 * Cloudflare Pages Function counterpart of workers/opencode-proxy.js.
 *
 * Forwards same-origin `/api/opencode/*` to the Supabase Edge Function
 * `opencode-llm`, which holds OPENCODE_API_KEY as a server secret.
 * Only `/api/opencode/*` requests invoke this Function; static assets and
 * SPA routes are served directly by Cloudflare Pages.
 */
const OPENCODE_FN_PATH = '/functions/v1/opencode-llm'
const DEFAULT_SUPABASE_URL = 'https://taphfeomonjclepseerx.supabase.co'

export async function onRequest({ request, env }) {
  const url = new URL(request.url)
  const base = String(env?.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, '')
  const suffix = url.pathname.slice('/api/opencode'.length)
  const target = `${base}${OPENCODE_FN_PATH}${suffix}${url.search}`
  const headers = new Headers(request.headers)
  headers.delete('host')

  try {
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
    return await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.arrayBuffer() : undefined,
    })
  } catch (cause) {
    return Response.json(
      { error: cause instanceof Error ? cause.message : String(cause) },
      { status: 502 },
    )
  }
}
