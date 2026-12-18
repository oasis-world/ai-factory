import { randomUUID } from 'node:crypto'
import type { Plugin } from 'vite'

/**
 * Dev-only OpenCode Go proxy, counterpart of supabase/functions/opencode-llm.
 * The Go API key stays in Node (OPENCODE_API_KEY from .env.local) and never
 * reaches browser JS. Production calls the same /api/opencode/* paths,
 * rewritten by vercel.json or/and forwarded by workers/opencode-proxy.js
 * to the Supabase Edge Function holding the secret.
 */
const DEFAULT_BASE = 'https://opencode.ai/inference/go/openai/v1'
const DEFAULT_MODEL = 'hy4-flash'
const MODEL_RE = /^[a-zA-Z0-9._-]+$/

export function opencodeProxy(
  apiKey: string,
  model: string = DEFAULT_MODEL,
  baseUrl: string = DEFAULT_BASE,
): Plugin {
  const base = baseUrl.replace(/\/$/, '')
  const fallbackModel = MODEL_RE.test(model) ? model : DEFAULT_MODEL

  async function readBody(req: import('node:http').IncomingMessage): Promise<string> {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(Buffer.from(chunk))
    return Buffer.concat(chunks).toString('utf8')
  }

  return {
    name: 'opencode-proxy',
    configureServer(server) {
      server.middlewares.use('/api/opencode', async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const json = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(body))
        }
        if (url.pathname === '/config') {
          return json(200, { configured: !!apiKey, model: fallbackModel })
        }
        if (!apiKey) {
          return json(503, { error: '服务端未配置 OPENCODE_API_KEY，请在 .env.local 中设置后重启 dev server。' })
        }

        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
            // Go asks clients to identify themselves; browsers cannot set
            // User-Agent, so the proxy sends our own on their behalf.
            'User-Agent': 'ai-factory/1.0',
            'x-opencode-session': String(req.headers['x-opencode-session'] ?? `ses_${randomUUID()}`),
          }
          let target = ''
          const method = req.method ?? 'GET'
          let body: string | undefined
          if (url.pathname === '/models' && method === 'GET') {
            target = `${base}/models`
          } else if (url.pathname === '/chat/completions' && method === 'POST') {
            const payload = JSON.parse(await readBody(req)) as { model?: unknown }
            if (typeof payload.model !== 'string' || !MODEL_RE.test(payload.model)) {
              payload.model = fallbackModel
            }
            target = `${base}/chat/completions`
            body = JSON.stringify(payload)
          } else {
            return next()
          }
          const upstream = await fetch(target, { method, headers, body })
          const text = await upstream.text()
          res.statusCode = upstream.status
          res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json')
          return res.end(text)
        } catch (cause) {
          return json(502, { error: cause instanceof Error ? cause.message : String(cause) })
        }
      })
    },
  }
}
