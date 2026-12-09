/**
 * Production counterpart of vite.config.ts's dev proxy: holds COMFY_API_KEY on
 * the server and exposes /api/comfy-router/{config,submit,status,result,cancel}.
 * Deploy with `supabase functions deploy comfy-router --no-verify-jwt` (or keep
 * JWT verification and pass the user's token from the client).
 */
const BASE = 'https://api.comfy.org/v2/models'
const KEY = Deno.env.get('COMFY_API_KEY') ?? ''
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
})
const modelOf = (value: string | null) =>
  value && /^[a-z0-9-]+\/[a-z0-9.-]+$/.test(value) ? value : ''

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS })
  const url = new URL(req.url)
  const path = url.pathname.replace(/^\/comfy-router\/?/, '/')

  if (path === '/config') return json({ configured: !!KEY })
  if (!KEY) return json({ error: '服务端未配置 COMFY_API_KEY' }, 503)

  const headers: Record<string, string> = { 'X-API-Key': KEY, 'Content-Type': 'application/json' }
  try {
    if (path === '/submit' && req.method === 'POST') {
      const payload = await req.json() as { model?: string; body?: unknown }
      const model = modelOf(payload.model ?? null)
      if (!model) return json({ error: '模型 ID 不合法' }, 400)
      headers['Idempotency-Key'] = crypto.randomUUID()
      const upstream = await fetch(`${BASE}/${model}/requests`, {
        method: 'POST', headers, body: JSON.stringify(payload.body ?? {}),
      })
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: { ...CORS, 'Content-Type': upstream.headers.get('content-type') ?? 'application/json' },
      })
    }

    const model = modelOf(url.searchParams.get('model'))
    const requestId = url.searchParams.get('requestId') ?? ''
    if (!model || !/^[a-zA-Z0-9-]+$/.test(requestId)) return json({ error: '参数不合法' }, 400)
    const route = `${BASE}/${model}/requests/${requestId}`
    const { target, method } = path === '/status'
      ? { target: `${route}/status`, method: 'GET' }
      : path === '/result'
        ? { target: route, method: 'GET' }
        : path === '/cancel'
          ? { target: `${route}/cancel`, method: 'PUT' }
          : { target: '', method: 'GET' }
    if (!target) return json({ error: '未知路由' }, 404)
    const upstream = await fetch(target, { method, headers })
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { ...CORS, 'Content-Type': upstream.headers.get('content-type') ?? 'application/json' },
    })
  } catch (cause) {
    return json({ error: cause instanceof Error ? cause.message : String(cause) }, 502)
  }
})
