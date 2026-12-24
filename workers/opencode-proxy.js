/**
 * Cloudflare Worker for the static Vite app + production proxies.
 *
 * Static files are served by the ASSETS binding (with SPA fallback);
 * `/api/opencode/*` is forwarded to the Supabase Edge Function
 * `opencode-llm`, which holds OPENCODE_API_KEY as a server secret.
 * `/api/story/page` and `/api/story/image` fetch and parse web pages /
 * images server-side for the Story Studio tab.
 */
import { handleStoryImage, handleStoryPage } from './story-page.js'

const OPENCODE_FN_PATH = '/functions/v1/opencode-llm'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/story/page') {
      return handleStoryPage(url.searchParams.get('url'))
    }
    if (url.pathname === '/api/story/image') {
      return handleStoryImage(url.searchParams.get('url'))
    }
    if (!url.pathname.startsWith('/api/opencode')) {
      return env.ASSETS.fetch(request)
    }

    const base = String(env.SUPABASE_URL ?? '').replace(/\/$/, '')
    if (!base) {
      return Response.json({ error: 'Worker 未配置 SUPABASE_URL。' }, { status: 500 })
    }

    const suffix = url.pathname.slice('/api/opencode'.length)
    const target = `${base}${OPENCODE_FN_PATH}${suffix}${url.search}`
    const headers = new Headers(request.headers)
    headers.delete('host')

    try {
      const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
      const upstream = await fetch(target, {
        method: request.method,
        headers,
        body: hasBody ? await request.arrayBuffer() : undefined,
      })
      return upstream
    } catch (cause) {
      return Response.json(
        { error: cause instanceof Error ? cause.message : String(cause) },
        { status: 502 },
      )
    }
  },
}
