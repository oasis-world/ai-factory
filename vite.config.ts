import { randomUUID } from 'node:crypto'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { opencodeProxy } from './vite/opencodeProxy.ts'

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/**
 * TEMP: dev-only Comfy Router proxy. The API key stays in Node (COMFY_API_KEY
 * from .env.local) and never reaches browser JS. Production uses the Supabase
 * Edge Function at supabase/functions/comfy-router with the same routes.
 */
function comfyRouterProxy(apiKey: string): Plugin {
  const base = 'https://api.comfy.org/v2/models'
  const modelOf = (value: string | null) =>
    value && /^[a-z0-9-]+\/[a-z0-9.-]+$/.test(value) ? value : ''

  async function readBody(req: import('node:http').IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = []
    for await (const chunk of req) chunks.push(Buffer.from(chunk))
    if (!chunks.length) return {}
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  }

  return {
    name: 'comfy-router-proxy',
    configureServer(server) {
      server.middlewares.use('/api/comfy-router', async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const json = (status: number, body: unknown) => {
          res.statusCode = status
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.end(JSON.stringify(body))
        }
        if (!apiKey) {
          if (url.pathname === '/config') return json(200, { configured: false })
          return json(503, { error: '服务端未配置 COMFY_API_KEY，请在 .env.local 中设置后重启 dev server。' })
        }

        try {
          if (url.pathname === '/config') return json(200, { configured: true })
          const headers: Record<string, string> = {
            'X-API-Key': apiKey,
            'Content-Type': 'application/json',
          }
          let target = ''
          let method = req.method ?? 'GET'
          if (url.pathname === '/submit' && method === 'POST') {
            const payload = await readBody(req) as { model?: string; body?: unknown }
            const model = modelOf(payload.model ?? null)
            if (!model) return json(400, { error: '模型 ID 不合法' })
            target = `${base}/${model}/requests`
            headers['Idempotency-Key'] = randomUUID()
            method = 'POST'
            const upstream = await fetch(target, {
              method, headers, body: JSON.stringify(payload.body ?? {}),
            })
            const text = await upstream.text()
            res.statusCode = upstream.status
            res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json')
            const retry = upstream.headers.get('retry-after')
            if (retry) res.setHeader('Retry-After', retry)
            return res.end(text)
          }

          const model = modelOf(url.searchParams.get('model'))
          const requestId = url.searchParams.get('requestId') ?? ''
          if (!model || !/^[a-zA-Z0-9-]+$/.test(requestId)) return json(400, { error: '参数不合法' })
          const route = `${base}/${model}/requests/${requestId}`
          if (url.pathname === '/status') target = `${route}/status`
          else if (url.pathname === '/result') target = route
          else if (url.pathname === '/cancel') { target = `${route}/cancel`; method = 'PUT' }
          else return next()

          const upstream = await fetch(target, { method, headers })
          const text = await upstream.text()
          res.statusCode = upstream.status
          res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json')
          const retry = upstream.headers.get('retry-after')
          if (retry) res.setHeader('Retry-After', retry)
          const errorType = upstream.headers.get('x-comfy-error-type')
          if (errorType) res.setHeader('X-Comfy-Error-Type', errorType)
          return res.end(text)
        } catch (cause) {
          return json(502, { error: cause instanceof Error ? cause.message : String(cause) })
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    root: 'apps/web',
    // .env.local lives at the repo root (see .env.local.example); without this
    // Vite only looks under the apps/web root and VITE_* vars never load.
    envDir: fromRoot('.'),
    plugins: [
      react(),
      comfyRouterProxy(env.COMFY_API_KEY ?? ''),
      opencodeProxy(
        env.OPENCODE_API_KEY ?? '',
        env.OPENCODE_MODEL || undefined,
        env.OPENCODE_BASE_URL || undefined,
      ),
    ],
    resolve: {
      alias: {
        '@prompt-engine': fromRoot('./services/prompt-engine'),
        '@prompt-types': fromRoot('./packages/shared/prompt-types'),
        '@llm': fromRoot('./packages/shared/llm'),
        '@comic': fromRoot('./services/comic-factory'),
      },
    },
    server: {
      // The browser talks to Ollama through Vite so we avoid CORS issues in dev.
      // A production deployment replaces this with a server-side provider proxy.
      proxy: {
        '/ollama': {
          target: 'http://127.0.0.1:11434',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/ollama/, ''),
        },
        // Local ComfyUI: REST + websocket go through Vite to avoid CORS.
        // Keep the browser's original Host header: ComfyUI 0.46 rejects requests
        // whose Host and Origin hostnames differ (403 on POST /prompt and /ws).
        '/comfy': {
          target: 'http://127.0.0.1:8188',
          changeOrigin: false,
          ws: true,
          rewrite: (path) => path.replace(/^\/comfy/, ''),
        },
      },
    },
    build: {
      outDir: fromRoot('./dist'),
      emptyOutDir: true,
    },
  }
})
