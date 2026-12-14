/**
 * Production counterpart of vite/opencodeProxy.ts: holds OPENCODE_API_KEY as
 * a Supabase secret (Vault-encrypted, `supabase secrets set OPENCODE_API_KEY=…`)
 * — never in a table column or frontend variable — and exposes
 * /opencode-llm/{config,models,chat/completions} for the OpenCode Go API.
 *
 * The browser calls same-origin /api/opencode/*; vercel.json rewrites those
 * paths to this function. Deploy with:
 *   supabase secrets set OPENCODE_API_KEY=oc_sk_…
 *   supabase functions deploy opencode-llm --no-verify-jwt
 * Optional secrets: OPENCODE_MODEL (default hy4-flash),
 * OPENCODE_BASE_URL (default https://opencode.ai/inference/go/openai/v1).
 */
const BASE = (Deno.env.get('OPENCODE_BASE_URL') ?? 'https://opencode.ai/inference/go/openai/v1')
  .replace(/\/$/, '')
const KEY = Deno.env.get('OPENCODE_API_KEY') ?? ''
const MODEL_RE = /^[a-zA-Z0-9._-]+$/
const FALLBACK_MODEL = MODEL_RE.test(Deno.env.get('OPENCODE_MODEL') ?? '') ? Deno.env.get('OPENCODE_MODEL')! : 'hy4-flash'
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-opencode-session',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
})

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  const url = new URL(req.url)
  const path = url.pathname.replace(/^\/opencode-llm\/?/, '/')

  if (path === '/config') return json({ configured: !!KEY, model: FALLBACK_MODEL })
  if (!KEY) return json({ error: '服务端未配置 OPENCODE_API_KEY' }, 503)

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${KEY}`,
    // Go asks clients to identify themselves rather than send a generic
    // HTTP-library User-Agent; the proxy sends ours on the browser's behalf.
    'User-Agent': 'ai-factory/1.0',
    'x-opencode-session': req.headers.get('x-opencode-session') ?? `ses_${crypto.randomUUID()}`,
  }

  try {
    if (path === '/models' && req.method === 'GET') {
      const upstream = await fetch(`${BASE}/models`, { headers })
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: { ...CORS, 'Content-Type': upstream.headers.get('content-type') ?? 'application/json' },
      })
    }
    if (path === '/chat/completions' && req.method === 'POST') {
      const payload = await req.json() as { model?: unknown }
      if (typeof payload.model !== 'string' || !MODEL_RE.test(payload.model)) {
        payload.model = FALLBACK_MODEL
      }
      const upstream = await fetch(`${BASE}/chat/completions`, {
        method: 'POST', headers, body: JSON.stringify(payload),
      })
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: { ...CORS, 'Content-Type': upstream.headers.get('content-type') ?? 'application/json' },
      })
    }
    return json({ error: '未知路由' }, 404)
  } catch (cause) {
    return json({ error: cause instanceof Error ? cause.message : String(cause) }, 502)
  }
})
