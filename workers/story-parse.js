/** HTML parsing helpers for the Story Studio page reader (Workers/Node). */
const MAX_IMAGES = 36
const MAX_TEXT = 16000

/** Accepts bare domains; only allows public http(s) hosts (no SSRF). */
export function normalizePageUrl(raw) {
  let text = String(raw ?? '').trim()
  if (!text) throw new Error('请输入网页链接')
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`
  let url
  try {
    url = new URL(text)
  } catch {
    throw new Error('链接格式不正确')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('只支持 http/https 网页链接')
  }
  const host = url.hostname.toLowerCase()
  const blocked =
    host === 'localhost' || host === '::1' || host === '[::1]' || host === '0.0.0.0'
    || host.endsWith('.local')
    || /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)
    || /^169\.254\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  if (blocked) throw new Error('不支持抓取本机或内网地址')
  return url
}

function parseAttrs(tag) {
  const attrs = {}
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g
  let match
  while ((match = re.exec(tag))) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? ''
  }
  return attrs
}

export function collectMeta(html) {
  const meta = {}
  const re = /<meta\b[^>]*>/gi
  let match
  while ((match = re.exec(html))) {
    const attrs = parseAttrs(match[0])
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase()
    if (key && attrs.content !== undefined && !(key in meta)) meta[key] = attrs.content
  }
  return meta
}

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–',
  hellip: '…', middot: '·',
}

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, code) => {
    if (code[0] === '#') {
      const value = code[1].toLowerCase() === 'x'
        ? Number.parseInt(code.slice(2), 16)
        : Number.parseInt(code.slice(1), 10)
      try {
        return String.fromCodePoint(value)
      } catch {
        return all
      }
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? all
  })
}

export function plainText(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function cleanAccountName(raw) {
  return plainText(String(raw || '').replace(/\\(['"\\])/g, '$1'))
    .replace(/^(?:公众号|微信公众平台)[：:\s]*/, '')
    .trim()
}

const ACCOUNT_PLACEHOLDER = /^(?:data-[a-z-]+|微信公众平台|微信|Weixin Official Accounts Platform|undefined|null|true|false)$/i

/** WeChat mp articles embed the official account name in JS or #js_name. */
export function extractWechatAccount(html) {
  // Order matters: WeChat's bundled scripts contain `nickname: "data-miniprogram-nickname"`
  // attribute maps, which must never win over the real account metadata.
  const patterns = [
    /\b(?:var\s+|window\.)?nickname\s*=\s*(?:htmlDecode\s*\(\s*)?(['"])([\s\S]*?)\1/,
    /<[^>]*id=["']js_name["'][^>]*>([\s\S]*?)<\//i,
    /\bnick_name\s*:\s*(['"])([\s\S]*?)\1/,
    /\bnickname\s*:\s*(['"])([\s\S]*?)\1/,
    /<meta\b[^>]*name=["']author["'][^>]*content=["']([^"']+)["']/i,
    /<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']author["']/i,
  ]
  for (const re of patterns) {
    const global = new RegExp(re.source, `${re.flags}g`)
    for (const match of html.matchAll(global)) {
      const name = cleanAccountName(match[2] ?? match[1])
      if (name && name.length <= 80 && !ACCOUNT_PLACEHOLDER.test(name)
        && !/miniprogram/i.test(name)) return name
    }
  }
  return ''
}

export function extractText(html) {
  const article = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)
  const pick = article && plainText(article[1]).length > 120
    ? article[1]
    : main && plainText(main[1]).length > 80
      ? main[1]
      : body ? body[1] : html
  const cleaned = pick
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(
      /<(script|style|noscript|svg|template|iframe|nav|header|footer|aside|form|button|select|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi,
      ' ',
    )
    .replace(/<\/?(p|div|section|article|li|ul|ol|h[1-6]|blockquote|pre|tr|br|hr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
  const lines = decodeEntities(cleaned)
    .split(/\n+/)
    .map((line) => line.replace(/[ \t\r\f\v]+/g, ' ').trim())
    .filter(Boolean)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').slice(0, MAX_TEXT)
}

function firstSrcsetUrl(value) {
  if (!value) return ''
  return (value.split(',')[0]?.trim() ?? '').split(/\s+/)[0] ?? ''
}

export function extractImages(html, baseUrl, meta) {
  const raw = []
  for (const key of ['og:image', 'og:image:secure_url', 'og:image:url', 'twitter:image', 'twitter:image:src']) {
    if (meta[key]) raw.push({ src: meta[key], alt: key === 'og:image' ? '封面图' : '' })
  }
  const imgRe = /<img\b[^>]*>/gi
  let match
  while ((match = imgRe.exec(html))) {
    const attrs = parseAttrs(match[0])
    const width = Number.parseInt(attrs.width || '', 10)
    const height = Number.parseInt(attrs.height || '', 10)
    if ((width && width < 40) || (height && height < 40)) continue
    const lazy = attrs['data-src'] || attrs['data-original'] || attrs['data-lazy-src']
      || attrs['data-actualsrc'] || attrs['data-url'] || ''
    const src = lazy || attrs.src || ''
    const srcset = attrs['data-srcset'] || attrs.srcset || ''
    const candidate = !src || /^data:/i.test(src) ? firstSrcsetUrl(srcset) : src
    if (candidate) raw.push({ src: candidate, alt: attrs.alt || attrs.title || '' })
  }
  const images = []
  const seen = new Set()
  for (const item of raw) {
    const value = String(item.src || '').trim()
    if (!value || /^data:/i.test(value) || /\.svg(\?|#|$)/i.test(value)) continue
    let resolved
    try {
      resolved = new URL(decodeEntities(value), baseUrl)
    } catch {
      continue
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue
    if (/favicon|sprite|spacer|pixel\.gif|1x1/i.test(resolved.pathname)) continue
    const href = resolved.href
    if (seen.has(href)) continue
    seen.add(href)
    images.push({ src: href, alt: plainText(item.alt || '').slice(0, 160) })
    if (images.length >= MAX_IMAGES) break
  }
  return images
}
