import type { StoryPageData } from './storyTypes'

/** Same-origin image proxy: avoids hotlink / CORS failures in <img> and uploads. */
export function storyImageSrc(src: string): string {
  return `/api/story/image?url=${encodeURIComponent(src)}`
}

export async function fetchStoryPage(rawUrl: string, signal?: AbortSignal): Promise<StoryPageData> {
  const url = rawUrl.trim()
  if (!url) throw new Error('请输入网页链接')
  let response: Response
  try {
    response = await fetch(`/api/story/page?url=${encodeURIComponent(url)}`, { signal })
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new Error('无法连接网页提炼接口，请确认开发服务器正在运行。', { cause })
  }
  const text = await response.text()
  let data: Omit<Partial<StoryPageData>, 'images'> & {
    error?: string
    images?: Array<{ src?: unknown; alt?: unknown }>
  }
  try {
    data = JSON.parse(text) as typeof data
  } catch {
    throw new Error('网页提炼接口不可用（当前环境没有配置 /api/story 代理）。')
  }
  if (!response.ok) throw new Error(data.error || `读取网页失败（${response.status}）`)
  if (!data.url || !data.title) throw new Error('网页内容解析失败，请换一个链接重试。')
  const rawImages = Array.isArray(data.images) ? data.images : []
  const images = rawImages
    .map((image, index) => ({
      id: `img-${index}`,
      src: typeof image.src === 'string' ? image.src : '',
      alt: typeof image.alt === 'string' ? image.alt : '',
      originalIndex: index,
    }))
    .filter((image) => image.src)
  return {
    url: data.url,
    title: data.title,
    description: data.description ?? '',
    text: data.text ?? '',
    images,
    siteName: data.siteName ?? '',
  }
}

export async function fetchStoryImageBlob(src: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(storyImageSrc(src), { signal })
  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    throw new Error(`参考图读取失败（${response.status}）：${detail.slice(0, 120)}`)
  }
  return response.blob()
}

const MIN_IMAGE_EDGE = 48

/** True when a loaded image is a tiny icon, fully transparent or a flat blank block. */
export function isBlankStoryImage(img: HTMLImageElement): boolean {
  if (img.naturalWidth < MIN_IMAGE_EDGE || img.naturalHeight < MIN_IMAGE_EDGE) return true
  try {
    const size = 24
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(img, 0, 0, size, size)
    const data = ctx.getImageData(0, 0, size, size).data
    const total = size * size
    let opaque = 0
    let nearWhite = 0
    let minLum = 255
    let maxLum = 0
    const colors = new Set<number>()
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i]
      const g = data[i + 1]
      const b = data[i + 2]
      if (data[i + 3] < 16) continue
      opaque += 1
      if (r > 244 && g > 244 && b > 244) nearWhite += 1
      const lum = r * 0.299 + g * 0.587 + b * 0.114
      if (lum < minLum) minLum = lum
      if (lum > maxLum) maxLum = lum
      colors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4))
    }
    if (opaque < total * 0.05) return true
    if (nearWhite > opaque * 0.985) return true
    return maxLum - minLum < 12 && colors.size <= 2
  } catch {
    return false
  }
}

function probeStoryImage(src: string, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) { resolve(false); return }
    let settled = false
    const img = new Image()
    const finish = (ok: boolean) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      img.onload = null
      img.onerror = null
      resolve(ok)
    }
    const onAbort = () => finish(false)
    const timer = window.setTimeout(() => finish(false), 15000)
    signal?.addEventListener('abort', onAbort, { once: true })
    img.onload = () => finish(!isBlankStoryImage(img))
    img.onerror = () => finish(false)
    img.src = storyImageSrc(src)
  })
}

/** Probe every image through the same-origin proxy and return ids that failed or are blank. */
export async function findBrokenImageIds(
  images: Array<{ id: string; src: string }>,
  signal?: AbortSignal,
): Promise<Set<string>> {
  const broken = new Set<string>()
  if (!images.length) return broken
  let cursor = 0
  const worker = async () => {
    while (cursor < images.length) {
      if (signal?.aborted) return
      const image = images[cursor++]
      const ok = await probeStoryImage(image.src, signal)
      if (!ok) broken.add(image.id)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, images.length) }, () => worker()))
  return broken
}
