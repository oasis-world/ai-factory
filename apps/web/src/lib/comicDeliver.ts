import { imageUrl } from './comfyClient'
import type {
  ComicComposedPage, ComicPage, ComicProject, ComicRenderImage,
} from './comicStore'

/** Long side of one panel cell; the page grows from the grid, never cropped. */
export const EXPORT_CELL = 1200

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

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('分页图片加载失败，请确认本机 ComfyUI 仍在运行。'))
    image.src = url
  })
}

/** Fit the whole image inside its cell with white letterboxing — never crop. */
function drawContain(
  context: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, width: number, height: number,
): { x: number; y: number; width: number; height: number } {
  const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight)
  const drawWidth = image.naturalWidth * scale
  const drawHeight = image.naturalHeight * scale
  const left = x + (width - drawWidth) / 2
  const top = y + (height - drawHeight) / 2
  context.drawImage(image, left, top, drawWidth, drawHeight)
  return { x: left, y: top, width: drawWidth, height: drawHeight }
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
 * Draw one page from its approved panel images. Cells are uniform and sized to
 * the largest source image, so square panels produce a big square page of four
 * complete square panels separated by white gutters.
 */
export async function composePage(
  project: ComicProject, page: ComicPage, cellSize: number,
): Promise<ComposedImage> {
  const sources: HTMLImageElement[] = []
  for (const panel of page.panels) {
    const image = project.images.find((item) =>
      item.panelId === panel.id && item.status === 'approved' && item.images[0])
    if (!image) throw new Error(`第 ${page.index} 页第 ${sources.length + 1} 格缺少已通过的 S4 图片。`)
    sources.push(await loadImage(imageUrl(image.images[0])))
  }
  const { cols, rows } = pageGrid(page.layout, sources.length)
  const maxWidth = Math.max(1, ...sources.map((image) => image.naturalWidth))
  const maxHeight = Math.max(1, ...sources.map((image) => image.naturalHeight))
  const scale = cellSize / Math.max(maxWidth, maxHeight)
  const cellWidth = Math.max(1, Math.round(maxWidth * scale))
  const cellHeight = Math.max(1, Math.round(maxHeight * scale))
  const gutter = Math.max(2, Math.round(cellSize * 0.015))
  const width = cols * cellWidth + (cols + 1) * gutter
  const height = rows * cellHeight + (rows + 1) * gutter

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('当前浏览器不支持 Canvas，无法合成漫画页。')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, width, height)
  context.strokeStyle = '#d8d8d8'
  context.lineWidth = Math.max(1, Math.round(cellSize * 0.0012))
  sources.forEach((source, index) => {
    const x = gutter + (index % cols) * (cellWidth + gutter)
    const y = gutter + Math.floor(index / cols) * (cellHeight + gutter)
    const drawn = drawContain(context, source, x, y, cellWidth, cellHeight)
    context.strokeRect(drawn.x, drawn.y, drawn.width, drawn.height)
  })
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92)
  const pngDataUrl = canvas.toDataURL('image/png')
  return { dataUrl, jpeg: toBytes(dataUrl), png: toBytes(pngDataUrl), width, height }
}
