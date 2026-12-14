import { composePage, loadPageImage, COMPOSE_SIZE } from './comicDeliver'
import { imageUrl } from './comfyClient'
import { getCachedImage } from './imageCache'
import type { PlazaPage } from './comicPlaza'
import { getSupabaseClient } from './supabaseClient'

/** Dedicated bucket for comic pages (see the note in cloudComic.ts). */
export const COMIC_BUCKET = 'comic-pages'

/** The 720px JPEG thumbnail used by plaza shelves, from full-page bytes. */
async function makeThumb(jpeg: Uint8Array): Promise<Blob> {
  const bitmap = await createImageBitmap(new Blob([jpeg.buffer as ArrayBuffer], { type: 'image/jpeg' }))
  const scale = Math.min(1, 720 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('无法创建缩略图')
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('缩略图生成失败'))), 'image/jpeg', 0.72))
}

/** Full-page bytes for one finished plaza page (model render or legacy compose). */
async function pageImageOf(entry: PlazaPage) {
  if (entry.image) {
    try {
      return await loadPageImage(imageUrl(entry.image))
    } catch (cause) {
      // Router renders exist only as cached copies (no file in ComfyUI), and
      // a ComfyUI file can be gone — fall back to the local cache instead of
      // failing the whole publish.
      const cached = getCachedImage(entry.image)
      if (!cached) throw cause
      return loadPageImage(cached)
    }
  }
  if (entry.legacy) return composePage({ images: entry.legacy.images }, entry.legacy.page, COMPOSE_SIZE)
  return null
}

/**
 * Upload one finished page (full image + thumbnail) under `pathBase`
 * (`{owner}/{project}/{index}` for publishing, `{author}/contributions/…`
 * for community submissions). Returns null when the page has no image bytes;
 * storage errors throw.
 */
export async function uploadPlazaPage(
  entry: PlazaPage, pathBase: string,
): Promise<{ imagePath: string; thumbPath: string } | null> {
  const rendered = await pageImageOf(entry)
  if (!rendered) return null
  const client = await getSupabaseClient()
  const imagePath = `${pathBase}.jpg`
  const thumbPath = `${pathBase}-thumb.jpg`
  const full = new Blob([rendered.jpeg.buffer as ArrayBuffer], { type: 'image/jpeg' })
  for (const [path, blob] of [[imagePath, full], [thumbPath, await makeThumb(rendered.jpeg)]] as const) {
    const { error } = await client.storage.from(COMIC_BUCKET).upload(path, blob, {
      contentType: 'image/jpeg', upsert: true,
    })
    if (error) throw error
  }
  return { imagePath, thumbPath }
}
