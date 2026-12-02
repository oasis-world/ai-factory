import { useCallback, useState } from 'react'
import { downloadBlob, makePdf, makeZip } from './comicArchive'
import {
  composePage, isComposedFresh, readyPages, EXPORT_CELL, type ComposedImage,
} from './comicDeliver'
import { newId, type ComicComposedPage, type ComicProject } from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope } from './useComicRun'

export type ExportFormat = 'pdf' | 'cbz' | 'png'

interface DeliverBase {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
  setError: (message: string, scope: ComicScope) => void
  addLog: (entry: Omit<ComicLogEntry, 'id' | 'at'>) => void
}

/** S5 orchestration: assemble approved S4 images into pages, then export the book. */
export function useComicDeliver(base: DeliverBase) {
  const [working, setWorking] = useState<'' | 'compose' | 'export'>('')

  const compose = useCallback(async (project: ComicProject, pageId?: string) => {
    const targets = readyPages(project)
      .filter((item) => item.ready && (!pageId || item.page.id === pageId))
    if (!targets.length) {
      base.setError(pageId
        ? '该页尚未集齐已通过的出图，请先在 S4 审核通过每一格。'
        : '没有可合成的页面：每格都需要一张已通过的 S4 图片。', 'deliver')
      return
    }
    base.setError('', 'deliver')
    setWorking('compose')
    const startedAt = Date.now()
    const created: ComicComposedPage[] = targets.map((item) => {
      const previous = project.composed.find((entry) => entry.pageId === item.page.id)
      return {
        id: previous?.id ?? newId(),
        pageId: item.page.id,
        index: item.page.index,
        imageIds: item.approved.map((image) => image.id),
        status: 'review',
        version: (previous?.version ?? 0) + 1,
        createdAt: Date.now(),
      }
    })
    try {
      base.update(base.projects.map((candidate) => candidate.id === project.id
        ? {
            ...candidate,
            composed: [
              ...candidate.composed.filter((entry) =>
                !created.some((fresh) => fresh.pageId === entry.pageId)),
              ...created,
            ],
          }
        : candidate))
      base.addLog({
        operation: 's5-compose', provider: 'comfyui', model: 'canvas',
        durationMs: Date.now() - startedAt, inputChars: created.length,
        outputChars: created.length, status: 'ok',
      })
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      base.setError(message, 'deliver')
      base.addLog({
        operation: 's5-compose', provider: 'comfyui', model: 'canvas',
        durationMs: Date.now() - startedAt, inputChars: 0, outputChars: 0,
        status: 'error', error: message,
      })
    } finally {
      setWorking('')
    }
  }, [base])

  const approve = useCallback((projectId: string, composedId: string) => {
    base.update(base.projects.map((project) => project.id === projectId
      ? {
          ...project,
          composed: project.composed.map((entry) =>
            entry.id === composedId ? { ...entry, status: 'approved' as const } : entry),
        }
      : project))
  }, [base])

  const exportBook = useCallback(async (project: ComicProject, format: ExportFormat) => {
    const pages = project.composed
      .filter((entry) => entry.status === 'approved' && isComposedFresh(project, entry))
      .slice().sort((a, b) => a.index - b.index)
    if (!pages.length) {
      base.setError('请先合成并通过至少一页；若图片在 S4 重新生成过，请重新合成。', 'deliver')
      return
    }
    base.setError('', 'deliver')
    setWorking('export')
    const startedAt = Date.now()
    try {
      const rendered: ComposedImage[] = []
      for (const item of pages) {
        const page = project.pages.find((candidate) => candidate.id === item.pageId)
        if (!page) continue
        rendered.push(await composePage(project, page, EXPORT_CELL))
      }
      if (!rendered.length) throw new Error('导出失败：没有可用的漫画页。')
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
      base.setError(message, 'deliver')
      base.addLog({
        operation: 's5-export', provider: 'local', model: format,
        durationMs: Date.now() - startedAt, inputChars: 0, outputChars: 0,
        status: 'error', error: message,
      })
    } finally {
      setWorking('')
    }
  }, [base])

  return { working, compose, approve, exportBook }
}
