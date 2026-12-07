import { useCallback, useState } from 'react'
import { downloadBlob, makePdf, makeZip } from './comicArchive'
import {
  composePage, isComposedFresh, loadPageImage, pageReadiness, COMPOSE_SIZE,
  type ComposedImage,
} from './comicDeliver'
import { imageUrl } from './comfyClient'
import { getCachedImage } from './imageCache'
import { approvedPageRender, newId, type ComicPage, type ComicProject } from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope } from './useComicRun'

export type ExportFormat = 'pdf' | 'cbz' | 'png'

interface ExportBase {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
  setError: (message: string, scope: ComicScope) => void
  addLog: (entry: Omit<ComicLogEntry, 'id' | 'at'>) => void
}

/** Prefer the approved whole-page render; fall back to a fresh canvas page. */
async function renderPageForExport(
  project: ComicProject, page: ComicPage,
): Promise<ComposedImage | null> {
  const pageRender = approvedPageRender(project, page)
  if (pageRender?.images[0]) {
    const ref = pageRender.images[0]
    // Always export the full-resolution ComfyUI file: the local cache is
    // downscaled to 720px for thumbnails and must only be an offline fallback.
    try {
      return await loadPageImage(imageUrl(ref))
    } catch (cause) {
      const cached = getCachedImage(ref)
      if (!cached) throw cause
      return loadPageImage(cached)
    }
  }
  const composed = (project.composed ?? []).find((entry) =>
    entry.pageId === page.id && entry.status === 'approved' && isComposedFresh(project, entry))
  // Legacy pages may have every panel approved without a composed record.
  if (composed || pageReadiness(project, page).ready) {
    return composePage(project, page, COMPOSE_SIZE)
  }
  return null
}

/** S5 export merged into S4's card: approved whole pages → PDF / CBZ / PNG. */
export function useComicExport(base: ExportBase) {
  const [working, setWorking] = useState(false)

  const exportBook = useCallback(async (project: ComicProject, format: ExportFormat) => {
    const startedAt = Date.now()
    base.setError('', 'export')
    setWorking(true)
    try {
      const pages = project.pages.slice().sort((a, b) => a.index - b.index)
      const rendered: ComposedImage[] = []
      for (const page of pages) {
        const image = await renderPageForExport(project, page)
        if (image) rendered.push(image)
      }
      if (!rendered.length) {
        throw new Error('没有可导出的漫画页：请先生成并审核通过整页图片。')
      }
      const safeTitle = project.title.replace(/[\\/:*?"<>|]/g, '_') || '漫画'
      let size: number
      if (format === 'png') {
        size = 0
        rendered.forEach((page, index) => {
          const blob = new Blob([page.png.buffer as ArrayBuffer], { type: 'image/png' })
          size += blob.size
          const name = rendered.length === 1
            ? `${safeTitle}-本页漫画.png`
            : `${safeTitle}-第${index + 1}页.png`
          downloadBlob(blob, name)
        })
      } else {
        const blob = format === 'pdf'
          ? makePdf(rendered.map(({ jpeg, width, height }) => ({ jpeg, width, height })))
          : makeZip(rendered.map((item, index) => ({
              name: `page-${String(index + 1).padStart(3, '0')}.jpg`, bytes: item.jpeg,
            })))
        size = blob.size
        downloadBlob(blob, `${safeTitle}-本页漫画.${format}`)
      }
      base.update(base.projects.map((candidate) => candidate.id === project.id
        ? {
            ...candidate,
            exports: [{
              id: newId(), format, pages: rendered.length, size, createdAt: Date.now(),
            }, ...candidate.exports],
          }
        : candidate))
      base.addLog({
        operation: 's5-export', provider: 'local', model: format,
        durationMs: Date.now() - startedAt, inputChars: rendered.length,
        outputChars: size, status: 'ok',
      })
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      base.setError(message, 'export')
      base.addLog({
        operation: 's5-export', provider: 'local', model: format,
        durationMs: Date.now() - startedAt, inputChars: 0, outputChars: 0,
        status: 'error', error: message,
      })
    } finally {
      setWorking(false)
    }
  }, [base])

  return { working, exportBook }
}
