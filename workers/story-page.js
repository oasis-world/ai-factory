/**
 * Web page / image proxy for the Story Studio tab. Shared by the Vite dev
 * proxy, the Cloudflare Worker and the Pages Function so the browser never
 * hits CORS; HTML parsing lives in story-parse.js.
 */
import {
  collectMeta, extractImages, extractText, extractWechatAccount,
  normalizePageUrl, plainText,
} from './story-parse.js'

export { normalizePageUrl } from './story-parse.js'

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'

function jsonError(status, message) {
  return Response.json({ error: message }, { status })
}

/** GET /api/story/page?url=… → { url, title, description, text, images, siteName } */
export async function handleStoryPage(rawUrl, fetchImpl = fetch) {
  let target
  try {
    target = normalizePageUrl(rawUrl)
  } catch (cause) {
    return jsonError(400, cause instanceof Error ? cause.message : String(cause))
  }
  let upstream
  try {
    upstream = await fetchImpl(target.href, {
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      },
    })
  } catch (cause) {
    return jsonError(502, `无法访问该网页：${cause instanceof Error ? cause.message : String(cause)}`)
  }
  if (!upstream.ok) return jsonError(502, `网页返回 ${upstream.status}，无法读取内容。`)
  const type = upstream.headers.get('content-type') || ''
  if (type && !/html|xml|text\/plain/i.test(type)) {
    return jsonError(415, `这个链接不是网页内容（${type.split(';')[0]}）。`)
  }
  const html = await upstream.text()
  if (!html.trim()) return jsonError(422, '网页内容为空。')
  const meta = collectMeta(html)
  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? ''
  const title = plainText(meta['og:title'] || meta['twitter:title'] || titleTag) || target.hostname
  const description = plainText(
    meta['og:description'] || meta.description || meta['twitter:description'] || '',
  ).slice(0, 600)
  const finalUrl = upstream.url || target.href
  let siteName = /mp\.weixin\.qq\.com$/i.test(new URL(finalUrl).hostname)
    ? extractWechatAccount(html) : ''
  if (!siteName) {
    const metaSite = plainText(meta['og:site_name'] || meta['application-name'] || '')
    if (!/^(?:微信公众平台|Weixin Official Accounts Platform|微信|Weixin)$/i.test(metaSite)) {
      siteName = metaSite
    }
  }
  if (!siteName) {
    try {
      siteName = new URL(finalUrl).hostname.replace(/^www\./, '')
    } catch {
      siteName = ''
    }
  }
  return Response.json({
    url: finalUrl,
    title,
    description,
    text: extractText(html),
    images: extractImages(html, finalUrl, meta),
    siteName,
  })
}

/** GET /api/story/image?url=… → raw image bytes (avoids hotlink/CORS issues). */
export async function handleStoryImage(rawUrl, fetchImpl = fetch) {
  let target
  try {
    target = normalizePageUrl(rawUrl)
  } catch (cause) {
    return jsonError(400, cause instanceof Error ? cause.message : String(cause))
  }
  let upstream
  try {
    upstream = await fetchImpl(target.href, {
      redirect: 'follow',
      headers: {
        'User-Agent': UA,
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        Referer: `${target.origin}/`,
      },
    })
  } catch (cause) {
    return jsonError(502, `图片读取失败：${cause instanceof Error ? cause.message : String(cause)}`)
  }
  if (!upstream.ok) return jsonError(502, `图片返回 ${upstream.status}`)
  const rawType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (rawType && !rawType.startsWith('image/') && rawType !== 'application/octet-stream') {
    return jsonError(415, '上游返回的不是图片。')
  }
  const length = Number(upstream.headers.get('content-length') || 0)
  if (length > 25 * 1024 * 1024) return jsonError(413, '图片太大（超过 25MB）。')
  const bytes = await upstream.arrayBuffer()
  return new Response(bytes, {
    headers: {
      'Content-Type': rawType.startsWith('image/') ? rawType : 'image/jpeg',
      'Cache-Control': 'public, max-age=3600',
    },
  })
}
