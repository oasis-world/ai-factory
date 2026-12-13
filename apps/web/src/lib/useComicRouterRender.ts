import { useCallback, useRef, useState } from 'react'
import { newId, type ComicRenderImage, type ComicProject } from './comicStore'
import { cacheRemoteImage } from './imageCache'
import { wait } from './comfyRender'
import { patchJob } from './comicJobs'
import {
  RouterError, routerCancel, routerResult, routerStatus, routerSubmit,
} from './comfyRouterClient'
import {
  DEFAULT_ROUTER_IMAGE_MODEL, extractKlingImageUrls, klingPageBody,
} from './imageProviders'
import type { S4Base } from './comicRenderTypes'

const DEADLINE_MS = 10 * 60 * 1000

/** TEMP: Comfy Router generation for the 05 card. Same output shape as local S4. */
export function useComicRouterRender(base: S4Base) {
  const [rendering, setRendering] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const requestRef = useRef<{ model: string; id: string }>({ model: '', id: '' })

  const render = useCallback(async (project: ComicProject, prompt: string, negativePrompt = '') => {
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) {
      base.setError('请先审核通过本页故事以生成分页。', 'images')
      return
    }
    const model = DEFAULT_ROUTER_IMAGE_MODEL
    let failure = ''
    const started = Date.now()
    const signal = base.beginRun('s4-render', 'comfy-router', '生成中…', 'images', {
      projectId: project.id, kind: 'router', imageScope: 'page',
      detail: JSON.stringify({ pageId: page.id, model }),
    })
    setRendering(true)
    setProgress({ done: 0, total: 1 })
    base.setBusy(true)
    try {
      const submitted = await routerSubmit(model, klingPageBody(prompt))
      requestRef.current = { model, id: submitted.request_id }
      if (base.activeJobId.current) {
        patchJob(base.activeJobId.current, {
          promptId: submitted.request_id, panelId: page.id,
          promptText: prompt, workflowName: model,
        })
      }
      // Router reports status + queue position, never a percentage.
      while (Date.now() - started < DEADLINE_MS && !signal.aborted) {
        const { status, retryAfter } = await routerStatus(model, submitted.request_id)
        if (status.status === 'COMPLETED') {
          if (status.error_type) throw new RouterError(`云端生成失败：${status.error_type}`, 200, status.error_type)
          const result = await routerResult(model, submitted.request_id)
          const url = extractKlingImageUrls(result.data)[0]
          if (!url) throw new Error('云端没有返回图片结果。')
          const ref = {
            filename: `router-${submitted.request_id.slice(0, 8)}.png`,
            subfolder: 'router', type: 'output',
          }
          await cacheRemoteImage(ref, url)
          const previous = project.images.find((item) =>
            item.scope === 'page' && item.panelId === page.id)
          const created: ComicRenderImage = {
            id: newId(), panelId: page.id, scope: 'page',
            promptId: submitted.request_id, workflowName: model, prompt,
            // The router body has no negative field yet; keep the intended
            // negative on the record so provenance stays complete.
            negativePrompt, images: [ref], status: 'review',
            version: (previous?.version ?? 0) + 1,
            createdAt: Date.now(), durationMs: Date.now() - started,
          }
          base.update(base.projects.map((item) => item.id === project.id ? {
            ...item,
            images: [
              ...item.images.filter((image) =>
                !(image.scope === 'page' && image.panelId === page.id)),
              created,
            ],
          } : item))
          setProgress({ done: 1, total: 1 })
          break
        }
        await wait(Math.max(800, retryAfter * 1000), signal)
      }
      if (signal.aborted) return
    } catch (cause) {
      if (!signal.aborted) {
        failure = cause instanceof Error ? cause.message : String(cause)
        base.setError(failure, 'images')
      }
    } finally {
      requestRef.current = { model: '', id: '' }
      base.addLog({
        operation: 's4-render', provider: 'comfy-router', model,
        durationMs: Date.now() - started, inputChars: prompt.length,
        outputChars: failure ? 0 : 1, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setRendering(false)
      setProgress(null)
    }
  }, [base])

  const stop = useCallback(() => {
    const { model, id } = requestRef.current
    if (model && id) void routerCancel(model, id).catch(() => { /* best effort */ })
    base.stop()
  }, [base])

  return { routerRendering: rendering, routerProgress: progress, renderPageCloud: render, stopRouter: stop }
}
