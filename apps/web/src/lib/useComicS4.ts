import { useCallback, useRef, useState } from 'react'
import { findPreset } from '@prompt-engine'
import {
  extractImages, findHistoryError, getHistory, loadWorkflow,
  submitPrompt, watchProgress,
} from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { forceImageSize, randomizeSeeds, wait } from './comfyRender'
import { cacheImages } from './imageCache'
import { patchJob } from './comicJobs'
import type { ComfyApiGraph } from './comfyTypes'
import {
  newId, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope, RunMeta } from './useComicRun'
import { useComfyWorkflows } from './useComfyWorkflows'
import { pickPositiveSlot } from './comfyWorkflowLibrary'
import { convertWorkflow } from './workflowConvert'

interface S4Base {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
  beginRun: (
    operation: ComicLogEntry['operation'], providerId: string,
    label: string, scope: ComicScope,
    meta?: RunMeta,
  ) => AbortSignal
  activeJobId: { current: string | null }
  setBusy: (value: boolean) => void
  setError: (message: string, scope: ComicScope) => void
  addLog: (entry: Omit<ComicLogEntry, 'id' | 'at'>) => void
}

export interface RenderProgress {
  done: number
  total: number
  panelId?: string
  step?: number
  stepMax?: number
  stepNode?: string
}

/** S4 orchestration: submit each panel's approved prompt to ComfyUI. */
export function useComicS4(base: S4Base) {
  const comfy = useComfyWorkflows()
  const [progress, setProgress] = useState<RenderProgress | null>(null)
  const [renderingId, setRenderingId] = useState<string | null>(null)
  const [errorPanelId, setErrorPanelId] = useState<string | null>(null)
  const clientId = useRef('')
  const activePromptId = useRef('')

  const render = useCallback(async (
    project: ComicProject, options: { panelId?: string; force?: boolean } = {},
  ) => {
    setErrorPanelId(options.panelId ?? null)
    if (!comfy.status) { base.setError('连接不到本机 ComfyUI，请先启动它并点击「刷新连接」。', 'images'); return }
    const preset = project.style ? findPreset(project.style) : undefined
    let workflowPath = comfy.selectedPath
    let workflowFile = workflowPath.split('/').pop() || workflowPath
    if (!workflowPath) {
      const styleFile = preset?.workflow
      if (!styleFile) {
        base.setError('请先在 S3 选择画面风格并生成提示词。', 'images'); return
      }
      const target = styleFile.toLowerCase()
      const ref = comfy.workflows.find((item) => {
        const path = item.path.toLowerCase()
        return path === target || path.endsWith(`/${target}`)
      })
      if (!ref) {
        base.setError(`找不到风格「${preset?.label}」对应的工作流 ${styleFile}，请点击刷新连接。`, 'images'); return
      }
      workflowPath = ref.path
      workflowFile = styleFile
    } else if (!comfy.workflows.some((item) => item.path === workflowPath)) {
      base.setError('所选工作流已不在列表中，请刷新连接或重新选择。', 'images'); return
    }
    let converted: ReturnType<typeof convertWorkflow>
    try {
      converted = convertWorkflow(await loadWorkflow(workflowPath))
    } catch (cause) {
      base.setError(cause instanceof Error ? cause.message : String(cause), 'images'); return
    }
    const positiveSlot = pickPositiveSlot(converted.slots, converted.graph)
    if (!positiveSlot) { base.setError('工作流里没有找到可写入的正向提示词输入。', 'images'); return }
    const candidates = project.prompts.filter((prompt) => prompt.status === 'approved')
    const targets = options.panelId
      ? candidates.filter((prompt) => prompt.panelId === options.panelId)
      : candidates.filter((prompt) => options.force
        || !project.images.some((image) => image.panelId === prompt.panelId))
    if (!targets.length) {
      base.setError(options.panelId
        ? '该分格没有已通过的提示词，请先在 S3 审核通过。'
        : '没有可出图的已通过提示词（或每格都已有图片）。', 'images')
      return
    }
    const operation: ComicLogEntry['operation'] = options.panelId ? 's4-regenerate' : 's4-render'
    if (!clientId.current) {
      clientId.current = `ai-factory-${Date.now()}-${Math.random().toString(36).slice(2)}`
    }
    const signal = base.beginRun(
      operation, 'comfyui',
      options.panelId ? '正在重新生成该格图片…' : '正在逐格出图…', 'images',
      {
        projectId: project.id, kind: 'comfy',
        detail: JSON.stringify({ panelId: options.panelId ?? '' }),
        workflowName: workflowFile,
      },
    )
    const closeWatch = watchProgress(clientId.current, (event) => {
      if (event.promptId !== activePromptId.current) return
      setProgress((prev) => prev ? {
        ...prev, step: event.value, stepMax: event.max, stepNode: event.node,
      } : prev)
    })
    const created: ComicRenderImage[] = []
    const visibleImages = (done: ComicRenderImage[]): ComicRenderImage[] => [
      ...(options.force ? [] : project.images.filter(
        (image) => !done.some((fresh) => fresh.panelId === image.panelId))),
      ...done,
    ]
    let failure = ''
    let activePanelId = ''
    const startedAt = Date.now()
    setProgress({ done: 0, total: targets.length, panelId: targets[0].panelId })
    setRenderingId(targets[0].panelId)
    try {
      await validateCheckpoint(converted.graph, signal)
      for (let index = 0; index < targets.length; index += 1) {
        if (signal.aborted) break
        const prompt = targets[index]
        activePanelId = prompt.panelId
        setProgress({ done: index, total: targets.length, panelId: prompt.panelId })
        setRenderingId(prompt.panelId)
        const graph = structuredClone(converted.graph) as ComfyApiGraph
        graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = prompt.englishPrompt
        forceImageSize(graph)
        randomizeSeeds(graph)
        const panelStarted = Date.now()
        const promptId = await submitPrompt(graph, clientId.current, signal)
        activePromptId.current = promptId
        // Persist the id before polling: a reload mid-render can then pick the
        // finished image up from ComfyUI history instead of re-generating it.
        if (base.activeJobId.current) {
          patchJob(base.activeJobId.current, {
            promptId, panelId: prompt.panelId, promptText: prompt.englishPrompt,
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
        if (signal.aborted) break
        if (failure) throw new Error(failure)
        if (!images.length) throw new Error('等待 ComfyUI 出图超时（10 分钟）')
        void cacheImages(images)
        created.push({
          id: newId(), panelId: prompt.panelId, promptId,
          workflowName: workflowFile,
          prompt: prompt.englishPrompt, negativePrompt: '',
          images, status: 'review',
          version: (project.images.find((item) => item.panelId === prompt.panelId)?.version ?? 0) + 1,
          createdAt: Date.now(), durationMs: Date.now() - panelStarted,
        })
        // Show each finished panel immediately instead of waiting for the batch.
        base.update(base.projects.map((item) => item.id === project.id
          ? { ...item, images: visibleImages(created) }
          : item))
        setProgress((prev) => prev ? { ...prev, done: index + 1 } : prev)
      }
    } catch (cause) {
      if (!signal.aborted) {
        failure = cause instanceof Error ? cause.message : String(cause)
        base.setError(failure, 'images')
        setErrorPanelId(activePanelId || options.panelId || null)
      }
    } finally {
      closeWatch()
      base.addLog({
        operation, provider: 'comfyui', model: workflowFile,
        durationMs: Date.now() - startedAt,
        inputChars: targets.reduce((sum, item) => sum + item.englishPrompt.length, 0),
        outputChars: created.length, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setProgress(null)
      setRenderingId(null)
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

  return {
    comfy, renderProgress: progress, renderingId, errorPanelId,
    renderAll: (project: ComicProject, force = false) => void render(project, { force }),
    renderPanel: (project: ComicProject, panelId: string) => void render(project, { panelId }),
    approveImage,
  }
}
