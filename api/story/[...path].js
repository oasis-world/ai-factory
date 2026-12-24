/**
 * Vercel serverless counterpart of `/api/story/*` (local dev uses the Vite
 * middleware; Cloudflare uses the Worker / Pages Function).
 */
import { handleStoryImage, handleStoryPage } from '../../workers/story-page.js'

export default async function handler(req, res) {
  const rawPath = req.query.path
  const action = Array.isArray(rawPath) ? rawPath.join('/') : String(rawPath ?? '')
  const rawUrl = req.query.url
  const url = Array.isArray(rawUrl) ? rawUrl[0] : rawUrl
  const response = action === 'page'
    ? await handleStoryPage(url)
    : action === 'image'
      ? await handleStoryImage(url)
      : Response.json({ error: 'Not found' }, { status: 404 })
  res.statusCode = response.status
  res.setHeader('Content-Type', response.headers.get('content-type') ?? 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', response.headers.get('cache-control') ?? 'no-store')
  res.end(Buffer.from(await response.arrayBuffer()))
}
