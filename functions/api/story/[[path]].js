/**
 * Cloudflare Pages Function counterpart of the Worker's `/api/story/*`
 * routes. Reads a public web page or proxies one image server-side.
 */
import { handleStoryImage, handleStoryPage } from '../../../workers/story-page.js'

export async function onRequest({ request }) {
  const url = new URL(request.url)
  if (url.pathname === '/api/story/page') {
    return handleStoryPage(url.searchParams.get('url'))
  }
  if (url.pathname === '/api/story/image') {
    return handleStoryImage(url.searchParams.get('url'))
  }
  return Response.json({ error: 'Not found' }, { status: 404 })
}
