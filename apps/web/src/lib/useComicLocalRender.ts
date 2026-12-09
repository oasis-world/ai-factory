import { useCallback, useRef, useState } from 'react'
import { ANIMA_NEGATIVE, findPreset } from '@prompt-engine'
import {
  extractImages, findHistoryError, getHistory, loadWorkflow,
  stopPrompt, submitPrompt, watchProgress,
} from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { pickNegativeSlot, pickPositiveSlot } from './comfyWorkflowLibrary'
import { forceAnimaTurbo, forceImageSize, randomizeSeeds, wait, PAGE_RENDER_SIZE } from './comfyRender'
import { cacheImages } from './imageCache'
import { patchJob } from './comicJobs'
import type { ComfyApiGraph } from './comfyTypes'
import {
  newId, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import { useComfyWorkflows } from './useComfyWorkflows'
import { convertWorkflow } from './workflowConvert'
import { pagePromptOf } from './comicPagePrompt'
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

  const render = useCallback(async (project: ComicProject) => {
    stopRequested.current = false
    if (!comfy.status) {
      base.setError('连接不到本机 ComfyUI，请先启动它并点击「刷新连接」。', 'images')
      return
    }
    const pagePrompt = pagePromptOf(base, project)
    if (!pagePrompt) return
    const page = project.pages.find((item) => item.status === 'approved')
    if (!page) return
    const preset = project.style ? findPreset(project.style) : undefined
    let workflowPath = comfy.selectedPath
    let workflowFile = workflowPath.split('/').pop() || workflowPath
    if (!workflowPath) {
      const styleFile = preset?.workflow
      if (!styleFile) {
        // TEMP: style selector hidden, fixed to the default preset above.
        base.setError('默认画面风格缺少可用的出图工作流，请在设置里指定工作流。', 'images')
        return
      }
      const target = styleFile.toLowerCase()
      const ref = comfy.workflows.find((item) => {
        const path = item.path.toLowerCase()
        return path === target || path.endsWith(`/${target}`)
      })
      if (!ref) {
        base.setError(`找不到风格「${preset?.label}」对应的工作流 ${styleFile}，请点击刷新连接。`, 'images')
        return
      }
      workflowPath = ref.path
      workflowFile = styleFile
    } else if (!comfy.workflows.some((item) => item.path === workflowPath)) {
      base.setError('所选工作流已不在列表中，请刷新连接或重新选择。', 'images')
      return
    }
    let converted: ReturnType<typeof convertWorkflow>
    try {
      converted = convertWorkflow(await loadWorkflow(workflowPath))
    } catch (cause) {
      base.setError(cause instanceof Error ? cause.message : String(cause), 'images')
      return
    }
    const positiveSlot = pickPositiveSlot(converted.slots, converted.graph)
    const negativeSlot = pickNegativeSlot(converted.slots, positiveSlot, converted.graph)
    if (!positiveSlot) {
      base.setError('工作流里没有找到可写入的正向提示词输入。', 'images')
      return
    }
    const previous = project.images.find((image) =>
      image.scope === 'page' && image.panelId === page.id)
    const operation: ComicLogEntry['operation'] = previous ? 's4-regenerate' : 's4-render'
    if (!clientId.current) {
      clientId.current = `ai-factory-${Date.now()}-${Math.random().toString(36).slice(2)}`
    }
    const signal = base.beginRun(
      operation, 'comfyui',
      previous ? '正在重新生成整页漫画…' : '正在生成整页漫画…', 'images',
      {
        projectId: project.id, kind: 'comfy', imageScope: 'page',
        detail: JSON.stringify({ pageId: page.id }),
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
      const graph = structuredClone(converted.graph) as ComfyApiGraph
      graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = pagePrompt
      // Exclude black frames / empty margins so the page fills the canvas.
      if (negativeSlot) graph[negativeSlot.nodeId].inputs[negativeSlot.inputName] = ANIMA_NEGATIVE
      // A whole page at panel resolution would blur each panel, so render at 2x.
      forceImageSize(graph, PAGE_RENDER_SIZE)
      // TEMP: keep image_anima_base_v1's turbo switch on; seed stays random.
      randomizeSeeds(graph)
      if (workflowFile.toLowerCase().includes('anima')) forceAnimaTurbo(graph)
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
        workflowName: workflowFile, prompt: pagePrompt, negativePrompt: ANIMA_NEGATIVE,
        images, status: 'review', version: (previous?.version ?? 0) + 1,
        createdAt: Date.now(), durationMs: Date.now() - startedAt,
      }
      // One whole-page render per page: a new generation replaces the old one.
      base.update(base.projects.map((item) => item.id === project.id
        ? {
            ...item,
            images: [
              ...item.images.filter((image) =>
                !(image.scope === 'page' && image.panelId === page.id)),
              created,
            ],
          }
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
      ? {
          ...project,
          images: project.images.map((image) =>
            image.id === imageId ? { ...image, status: 'approved' as const } : image),
        }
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
