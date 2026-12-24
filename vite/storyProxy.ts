import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { handleStoryImage, handleStoryPage } from '../workers/story-page.js'

async function send(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status
  res.setHeader('Content-Type', response.headers.get('content-type') ?? 'application/json; charset=utf-8')
  const cache = response.headers.get('cache-control')
  if (cache) res.setHeader('Cache-Control', cache)
  res.end(Buffer.from(await response.arrayBuffer()))
}

/**
 * Dev-only counterpart of the Cloudflare `/api/story/*` routes: fetches a
 * public web page or image server-side so the browser never hits CORS.
 */
export function storyProxy(): Plugin {
  return {
    name: 'story-proxy',
    configureServer(server) {
      server.middlewares.use('/api/story', async (req: IncomingMessage, res: ServerResponse) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const target = url.searchParams.get('url')
        if (url.pathname === '/page') {
          return send(res, await handleStoryPage(target))
        }
        if (url.pathname === '/image') {
          return send(res, await handleStoryImage(target))
        }
        res.statusCode = 404
        res.end('Not found')
      })
    },
  }
}
