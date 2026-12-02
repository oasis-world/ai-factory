import { imageUrl } from './comfyClient'
import type { ComfyOutputImage } from './comfyTypes'

const KEY = 'ai-factory-comic-image-cache-v1'
const MAX_ENTRIES = 40
const MAX_EDGE = 720

type Cache = Record<string, string>

let memory: Cache | null = null

function read(): Cache {
  if (memory) return memory
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(KEY) || '{}')
    memory = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Cache : {}
  } catch {
    memory = {}
  }
  return memory
}

function write(cache: Cache): void {
  memory = cache
  try { localStorage.setItem(KEY, JSON.stringify(cache)) } catch { /* quota exceeded */ }
}

/** Stable identity for one ComfyUI output file. */
function keyOf(image: ComfyOutputImage): string {
  return `${image.type || 'output'}/${image.subfolder || ''}/${image.filename}`
}

export function getCachedImage(image: ComfyOutputImage): string | undefined {
  return read()[keyOf(image)]
}

/** Downscale to a JPEG data URL so dozens of images fit in localStorage. */
async function toDataUrl(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error('图片不可读取')
  const bitmap = await createImageBitmap(await response.blob())
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建画布')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.72)
}

/** Cache finished images; failures are ignored so rendering never blocks. */
export async function cacheImages(images: ComfyOutputImage[]): Promise<void> {
  if (!images.length) return
  const cache = { ...read() }
  for (const image of images) {
    try { cache[keyOf(image)] = await toDataUrl(imageUrl(image)) } catch { /* skip this image */ }
  }
  const keys = Object.keys(cache)
  if (keys.length > MAX_ENTRIES) {
    for (const key of keys.slice(0, keys.length - MAX_ENTRIES)) delete cache[key]
  }
  write(cache)
}
