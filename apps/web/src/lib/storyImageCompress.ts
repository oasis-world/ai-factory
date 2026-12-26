import { coverUrl } from './storyCoverVariant'
import type { ComfyOutputImage } from './comfyTypes'

export interface CompressedImage {
  dataUrl: string
  blob: Blob
  filename: string
  bytes: number
  originalBytes: number
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('图片读取失败。'))
    reader.readAsDataURL(blob)
  })
}

function loadBitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob)
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片解码失败。')) }
    img.src = url
  })
}

/** Downscale and re-encode a cover to compact JPEG for portable HTML storybooks. */
export async function compressCoverImage(
  image: ComfyOutputImage, signal?: AbortSignal, maxEdge = 1920,
): Promise<CompressedImage> {
  const response = await fetch(coverUrl(image), { signal })
  if (!response.ok) throw new Error('读取封面图片失败，请确认 ComfyUI 仍在运行。')
  const original = await response.blob()
  const source = await loadBitmap(original)
  const width = 'width' in source ? source.width : 0
  const height = 'height' in source ? source.height : 0
  if (!width || !height) throw new Error('无法识别封面图片尺寸。')

  const scale = Math.min(1, maxEdge / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器不支持图片压缩。')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(source, 0, 0, canvas.width, canvas.height)
  if ('close' in source) source.close()

  let quality = 0.78
  let blob: Blob | null = null
  for (let attempt = 0; attempt < 4; attempt += 1) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size <= 180 * 1024) break
    quality -= 0.08
  }
  if (!blob) throw new Error('封面图片压缩失败。')
  const base = image.filename.replace(/\.[^.]+$/, '') || 'cover'
  return {
    blob,
    dataUrl: await readAsDataUrl(blob),
    filename: `${base}.jpg`,
    bytes: blob.size,
    originalBytes: original.size,
  }
}
