/**
 * Cloudflare Pages Advanced Mode worker for the standalone story feed.
 * Injects per-book Open Graph tags on /s/<code> so WeChat shows the real
 * title, description and cover when a share link is pasted into a chat.
 * Supabase URL / publishable key are baked in at build time by Vite.
 */

const SUPABASE_URL = __STORY_SUPABASE_URL__
const SUPABASE_KEY = __STORY_SUPABASE_KEY__

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch])
}

function decodeBookId(code) {
  const padded = code.replace(/-/g, '+').replace(/_/g, '/')
    + '='.repeat((4 - code.length % 4) % 4)
  const binary = atob(padded)
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)))
}

async function bookMeta(code) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return null
  try {
    const id = decodeBookId(code)
    const url = `${SUPABASE_URL}/rest/v1/story_books?id=eq.${encodeURIComponent(id)}&select=title,narration,cover_path`
    const res = await fetch(url, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    })
    if (!res.ok) return null
    const rows = await res.json()
    return Array.isArray(rows) ? rows[0] ?? null : null
  } catch {
    return null
  }
}

function injectMeta(html, meta, pageUrl) {
  const title = meta?.title ? `${meta.title} · 有声故事书` : '刷故事书 · 有声故事书'
  const desc = (meta?.narration || '点开链接即可直接收听这本有声故事书')
    .replace(/\s+/g, ' ').trim().slice(0, 110)
  const image = meta?.cover_path
    ? `${SUPABASE_URL}/storage/v1/object/public/story-books/${meta.cover_path}` : ''
  const tags = [
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta name="description" content="${escapeHtml(desc)}">`,
    `<meta property="og:description" content="${escapeHtml(desc)}">`,
    `<meta property="og:url" content="${escapeHtml(pageUrl)}">`,
    image ? `<meta property="og:image" content="${escapeHtml(image)}">` : '',
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(desc)}">`,
    image ? `<meta name="twitter:card" content="summary_large_image">` : '',
  ].filter(Boolean).join('\n    ')
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace(/<meta (?:name="description"|property="og:[^"]+")[^>]*>/g, '')
    .replace(/<\/head>/, `    ${tags}\n  </head>`)
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const match = /^\/s\/([A-Za-z0-9_-]+)$/.exec(url.pathname)
    if (!match) {
      const res = await env.ASSETS.fetch(request)
      if (res.status !== 404 || !(request.headers.get('accept') || '').includes('text/html')) return res
      return env.ASSETS.fetch(new Request(new URL('/index.html', url)))
    }
    const base = await env.ASSETS.fetch(new Request(new URL('/index.html', url)))
    const html = await base.text()
    const meta = await bookMeta(match[1])
    return new Response(injectMeta(html, meta, url.toString()), {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
    })
  },
}
