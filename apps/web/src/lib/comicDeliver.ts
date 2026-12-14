import { imageUrl } from './comfyClient'
import type {
  ComicComposedPage, ComicPage, ComicProject, ComicRenderImage,
} from './comicStore'

/** Every composed page is this fixed square, so exports are always uniform. */
export const COMPOSE_SIZE = 1236

interface Grid { cols: number; rows: number }

/** Panel grid follows the S2 layout; a mismatch falls back to a square-ish grid. */
function pageGrid(layout: string, count: number): Grid {
  if (count === 1) return { cols: 1, rows: 1 }
  if (layout === 'grid4' && count === 4) return { cols: 2, rows: 2 }
  if (layout === 'stack2' && count === 2) return { cols: 1, rows: 2 }
  if (layout === 'stack3' && count === 3) return { cols: 1, rows: 3 }
  const cols = Math.ceil(Math.sqrt(count))
  return { cols, rows: Math.ceil(count / cols) }
}

export interface PageReadiness {
  page: ComicPage
  approved: ComicRenderImage[]
  missing: number
  ready: boolean
}

/** A page is ready only when every panel has an approved S4 image. */
export function pageReadiness(project: ComicProject, page: ComicPage): PageReadiness {
  const approved = page.panels
    .map((panel) => project.images.find((image) =>
      image.panelId === panel.id && image.status === 'approved'))
    .filter((image): image is ComicRenderImage => Boolean(image))
  const missing = page.panels.length - approved.length
  return { page, approved, missing, ready: page.panels.length > 0 && missing === 0 }
}

export function readyPages(project: ComicProject): PageReadiness[] {
  return project.pages.slice().sort((a, b) => a.index - b.index)
    .map((page) => pageReadiness(project, page))
}

/** A composed page is stale if its images were regenerated or unapproved. */
export function isComposedFresh(project: ComicProject, item: ComicComposedPage): boolean {
  const page = project.pages.find((candidate) => candidate.id === item.pageId)
  if (!page || item.imageIds.length !== page.panels.length) return false
  return item.imageIds.every((id) => {
    const image = project.images.find((candidate) => candidate.id === id)
    return Boolean(image && image.status === 'approved'
      && page.panels.some((panel) => panel.id === image.panelId))
  })
}

/**
 * A page can be exported from an approved whole-page render, a fresh composed
 * page, or (legacy pages) every panel having an approved image.
 */
export function pageExportable(project: ComicProject, page: ComicPage): boolean {
  if (page.status === 'approved' && project.images.some((image) => image.scope === 'page'
    && image.panelId === page.id && image.status === 'approved' && image.images[0])) return true
  if ((project.composed ?? []).some((entry) =>
    entry.pageId === page.id && entry.status === 'approved' && isComposedFresh(project, entry))) {
    return true
  }
  return pageReadiness(project, page).ready
}

/**
 * Decode via fetch + createImageBitmap instead of an <img> element: page
 * images come from three origins (same-origin /comfy proxy, data URLs, and
 * cross-origin plaza copies restored from the cloud). Drawing a cross-origin
 * <img> without CORS taints the canvas and makes toDataURL throw, while a
 * bitmap decoded from fetched bytes can always be exported.
 */
async function loadImage(url: string): Promise<ImageBitmap> {
  let response: Response
  try {
    response = await fetch(url)
  } catch {
    throw new Error('分页图片加载失败，请确认本机 ComfyUI 仍在运行，且云端图片可访问。')
  }
  if (!response.ok) {
    throw new Error('分页图片加载失败，请确认本机 ComfyUI 仍在运行，且云端图片可访问。')
  }
  try {
    return await createImageBitmap(await response.blob())
  } catch {
    throw new Error('分页图片加载失败：图片数据无法解码。')
  }
}

/** Fill the whole cell with the image, centre-cropping the overflow. */
function drawCover(
  context: CanvasRenderingContext2D, image: ImageBitmap,
  x: number, y: number, width: number, height: number,
): void {
  const scale = Math.max(width / image.width, height / image.height)
  const drawWidth = image.width * scale
  const drawHeight = image.height * scale
  context.save()
  context.beginPath()
  context.rect(x, y, width, height)
  context.clip()
  context.drawImage(
    image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight,
  )
  context.restore()
}

function toBytes(dataUrl: string): Uint8Array {
  const binary = atob(dataUrl.split(',')[1] ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export interface ComposedImage {
  dataUrl: string
  jpeg: Uint8Array
  png: Uint8Array
  width: number
  height: number
}

/**
 * Draw one page from its approved panel images on a fixed square canvas.
 * The S2 layout decides the grid; every panel gets a black comic frame with a
 * white gutter. Square cells (1 panel, 2×2) show the whole image, while the
 * wide cells of 2 / 3 stacked panels are filled by centre-cropping the art.
 */
export async function composePage(
  project: Pick<ComicProject, 'images'>, page: ComicPage, size = COMPOSE_SIZE,
): Promise<ComposedImage> {
  const sources: ImageBitmap[] = []
  for (const panel of page.panels) {
    const image = project.images.find((item) =>
      item.panelId === panel.id && item.status === 'approved' && item.images[0])
    if (!image) throw new Error(`第 ${page.index} 页第 ${sources.length + 1} 格缺少已通过的 S4 图片。`)
    sources.push(await loadImage(imageUrl(image.images[0])))
  }
  const { cols, rows } = pageGrid(page.layout, sources.length)
  const margin = Math.round(size * 0.025)
  const gutter = Math.max(2, Math.round(size * 0.014))
  const border = Math.max(2, Math.round(size * 0.005))
  const inner = size - margin * 2
  const cellWidth = (inner - gutter * (cols - 1)) / cols
  const cellHeight = (inner - gutter * (rows - 1)) / rows

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持 Canvas，无法合成漫画页。')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, size, size)
  sources.forEach((source, index) => {
    const x = margin + (index % cols) * (cellWidth + gutter)
    const y = margin + Math.floor(index / cols) * (cellHeight + gutter)
    drawCover(context, source, x, y, cellWidth, cellHeight)
    context.strokeStyle = '#111111'
    context.lineWidth = border
    context.strokeRect(x + border / 2, y + border / 2, cellWidth - border, cellHeight - border)
  })
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
  const pngDataUrl = canvas.toDataURL('image/png')
  sources.forEach((source) => source.close())
  return { dataUrl, jpeg: toBytes(dataUrl), png: toBytes(pngDataUrl), width: size, height: size }
}

/** Wrap a whole-page model render into the byte bundle used by the exporters. */
export async function loadPageImage(url: string): Promise<ComposedImage> {
  const image = await loadImage(url)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, image.width)
  canvas.height = Math.max(1, image.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持 Canvas，无法导出漫画页。')
  context.drawImage(image, 0, 0)
  image.close()
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
  const pngDataUrl = canvas.toDataURL('image/png')
  return {
    dataUrl, jpeg: toBytes(dataUrl), png: toBytes(pngDataUrl),
    width: canvas.width, height: canvas.height,
  }
}
