import { useCallback, useRef, useState } from 'react'
import {
  extractImages, findHistoryError, getHistory, loadWorkflow,
  stopPrompt, submitPrompt, watchProgress,
} from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { pickNegativeSlot, pickPositiveSlot, randomizeSeeds } from './comfyWorkflowLibrary'
import { wait } from './comfyRender'
import { cacheImages } from './imageCache'
import { patchJob } from './comicJobs'
import type { ComfyApiGraph } from './comfyTypes'
import {
  appendPageCandidate, approvePageImage, latestPageRender, newId,
  type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import { useComfyWorkflows } from './useComfyWorkflows'
import { convertWorkflow } from './workflowConvert'
import { pageNegativeOf, pagePromptOf } from './comicPagePrompt'
import { applyResolutionToGraph, RESOLUTION_UNSUPPORTED_MESSAGE } from './comfyResolution'
import type { OutputResolution } from './outputResolution'
import type { RenderProgress, S4Base } from './comicRenderTypes'

/** Local ComfyUI render path for the 05 card. */
export function useComicLocalRender(base: S4Base) {
  const comfy = useComfyWorkflows()
  const [progress, setProgress] = useState<RenderProgress | null>(null)
  const [rendering, setRendering] = useState(false)
  const clientId = useRef('')
  const activePromptId = useRef('')
  // Set when the user stops before the submitted prompt id is known.
  const stopRequested = useRef(false)

  const render = useCallback(async (project: ComicProject, resolution: OutputResolution) => {
    stopRequested.current = false
    if (!comfy.status) {
      base.setError('连接不到本机 ComfyUI，请先启动它并点击「刷新连接」。', 'images')
      return
    }
    const pagePrompt = pagePromptOf(base, project)
    if (!pagePrompt) return
    const pageNegative = pageNegativeOf(project)
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) return
    // The workflow is exactly the one picked in card 05; no style preset
    // ever chooses or substitutes one.
    const workflowPath = comfy.selectedPath
    if (!workflowPath) {
      base.setError('请先在上方选择出图工作流，再生成整页漫画。', 'images')
      return
    }
    if (!comfy.workflows.some((item) => item.path === workflowPath)) {
      base.setError('所选工作流已不在列表中，请刷新连接或重新选择。', 'images')
      return
    }
    const workflowFile = workflowPath.split('/').pop() || workflowPath
    let converted: ReturnType<typeof convertWorkflow>
    try {
      converted = convertWorkflow(await loadWorkflow(workflowPath))
    } catch (cause) {
      base.setError(cause instanceof Error ? cause.message : String(cause), 'images')
      return
    }
    const positiveSlot = pickPositiveSlot(converted.slots, converted.graph)
    if (!positiveSlot) {
      base.setError('工作流里没有找到可写入的正向提示词输入。', 'images')
      return
    }
    const previous = latestPageRender(project, page)
    // Build the graph before flipping `busy` so an unsupported workflow (no
    // size inputs) reports a clear error without flashing a progress bar.
    const graph = structuredClone(converted.graph) as ComfyApiGraph
    // Positive and negative prompt texts are written into their slots;
    // the selected output size overwrites the workflow's own resolution.
    graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = pagePrompt
    // First render keeps the workflow's saved seed; a regenerate uses a
    // random one so clicking the button again yields a different image.
    if (previous) randomizeSeeds(graph)
    const negativeSlot = pickNegativeSlot(converted.slots, positiveSlot, converted.graph)
    if (negativeSlot && pageNegative) {
      graph[negativeSlot.nodeId].inputs[negativeSlot.inputName] = pageNegative
    }
    if (!applyResolutionToGraph(graph, resolution).applied) {
      base.setError(RESOLUTION_UNSUPPORTED_MESSAGE, 'images')
      return
    }
    const operation: ComicLogEntry['operation'] = previous ? 's4-regenerate' : 's4-render'
    if (!clientId.current) {
      clientId.current = `ai-factory-${Date.now()}-${Math.random().toString(36).slice(2)}`
    }
    const signal = base.beginRun(
      operation, 'comfyui',
      '生成中…', 'images',
      {
        projectId: project.id, kind: 'comfy', imageScope: 'page',
        detail: JSON.stringify({
          pageId: page.id, width: resolution.width, height: resolution.height,
        }),
        workflowName: workflowFile, promptText: pagePrompt,
      },
    )
    const closeWatch = watchProgress(clientId.current, (event) => {
      if (event.promptId !== activePromptId.current) return
      setProgress((prev) => prev ? {
        ...prev, step: event.value, stepMax: event.max, stepNode: event.node,
      } : prev)
    })
    let failure = ''
    const startedAt = Date.now()
    setProgress({ done: 0, total: 1 })
    setRendering(true)
    try {
      await validateCheckpoint(converted.graph, signal)
      const promptId = await submitPrompt(graph, clientId.current, signal)
      activePromptId.current = promptId
      // Stop clicked while submitting: cancel it now that its id is known.
      if (stopRequested.current) {
        await stopPrompt(promptId)
        return
      }
      if (base.activeJobId.current) {
        patchJob(base.activeJobId.current, {
          promptId, panelId: page.id, promptText: pagePrompt,
        })
      }
      let images: ComicRenderImageRef[] = []
      const deadline = Date.now() + 10 * 60 * 1000
      while (Date.now() < deadline && !signal.aborted) {
        await wait(800, signal)
        const history = await getHistory(promptId, signal)
        const error = findHistoryError(history)
        if (error) { failure = error; break }
        images = extractImages(history)
        if (images.length) break
      }
      if (signal.aborted) return
      if (failure) throw new Error(failure)
      if (!images.length) throw new Error('等待 ComfyUI 出图超时（10 分钟）')
      void cacheImages(images)
      const created: ComicRenderImage = {
        id: newId(), panelId: page.id, scope: 'page', promptId,
        workflowName: workflowFile, prompt: pagePrompt,
        negativePrompt: negativeSlot ? pageNegative : '',
        images, status: 'review', version: (previous?.version ?? 0) + 1,
        createdAt: Date.now(), durationMs: Date.now() - startedAt,
      }
      // The new candidate is appended in review; the previously approved
      // render stays the formal page until this one is approved, so a
      // regenerate (or a reload before approving) never un-finishes the page.
      base.update(base.projects.map((item) => item.id === project.id
        ? appendPageCandidate(item, created)
        : item))
      setProgress((prev) => prev ? { ...prev, done: 1 } : prev)
    } catch (cause) {
      if (!signal.aborted) {
        failure = cause instanceof Error ? cause.message : String(cause)
        base.setError(failure, 'images')
      }
    } finally {
      closeWatch()
      base.addLog({
        operation, provider: 'comfyui', model: workflowFile,
        durationMs: Date.now() - startedAt, inputChars: pagePrompt.length,
        outputChars: failure ? 0 : 1, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setProgress(null)
      setRendering(false)
    }
  }, [base, comfy])

  const approveImage = useCallback((projectId: string, imageId: string) => {
    base.update(base.projects.map((project) => project.id === projectId
      ? approvePageImage(project, imageId)
      : project))
  }, [base])

  /** Abort locally, then really stop the running prompt inside ComfyUI. */
  const stopRender = useCallback(() => {
    stopRequested.current = true
    const promptId = activePromptId.current
    activePromptId.current = ''
    if (promptId) void stopPrompt(promptId).catch(() => { /* best effort */ })
    base.stop()
  }, [base])

  return { comfy, progress, rendering, render, approveImage, stopRender }
}
