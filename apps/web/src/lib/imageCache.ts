import { imageUrl } from './comfyClient'
import type { ComfyOutputImage } from './comfyTypes'
import { readJson, storage, STORAGE_KEYS, writeJson } from './storage'

const MAX_ENTRIES = 40
const MAX_EDGE = 720

type Cache = Record<string, string>

let memory: Cache | null = null

function read(): Cache {
  if (memory) return memory
  const parsed = readJson<unknown>(STORAGE_KEYS.imageCache, {})
  memory = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Cache : {}
  return memory
}

function write(cache: Cache): void {
  memory = cache
  writeJson(STORAGE_KEYS.imageCache, cache)
}

/** Evict regenerable image data URLs to free localStorage for saved articles. */
export function clearImageCache(): void {
  memory = {}
  storage.remove(STORAGE_KEYS.imageCache)
}

/** Stable identity for one ComfyUI output file. */
function keyOf(image: ComfyOutputImage): string {
  return `${image.type || 'output'}/${image.subfolder || ''}/${image.filename}`
}

export function getCachedImage(image: ComfyOutputImage): string | undefined {
  return read()[keyOf(image)]
}

/** Cache a cloud-generated image under a Comfy-style ref so the UI can show it. */
export async function cacheRemoteImage(image: ComfyOutputImage, url: string): Promise<void> {
  const dataUrl = await toDataUrl(url)
  write({ ...read(), [keyOf(image)]: dataUrl })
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

/** Evict cached copies of the given image refs (discarded candidates). */
export function forgetCachedImages(images: ComfyOutputImage[]): void {
  if (!images.length) return
  const cache = { ...read() }
  let changed = false
  for (const image of images) {
    const key = keyOf(image)
    if (key in cache) { delete cache[key]; changed = true }
  }
  if (changed) write(cache)
}

/** Cache finished images; failures are ignored so rendering never blocks. */
export async function cacheImages(images: ComfyOutputImage[]): Promise<void> {
  if (!images.length) return
  const cache = { ...read() }
  for (const image of images) {
    // Uploaded images already live in the project as data URLs; caching a
    // downscaled copy would only double their localStorage footprint.
    if (image.dataUrl) continue
    try { cache[keyOf(image)] = await toDataUrl(imageUrl(image)) } catch { /* skip this image */ }
  }
  const keys = Object.keys(cache)
  if (keys.length > MAX_ENTRIES) {
    for (const key of keys.slice(0, keys.length - MAX_ENTRIES)) delete cache[key]
  }
  write(cache)
}
