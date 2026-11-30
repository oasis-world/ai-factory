import { useCallback, useRef, useState } from 'react'
import type { LLMProvider } from '@llm'
import {
  extractImages, findHistoryError, getHistory, submitPrompt, watchProgress,
} from './comfyClient'
import { injectLoras, qwenLoras, validateLoras } from './comfyLora'
import { randomizeSeeds, wait } from './comfyRender'
import type { ComfyApiGraph } from './comfyTypes'
import {
  newId, type ComicProject, type ComicRenderImage, type ComicRenderImageRef,
} from './comicStore'
import type { ComicLogEntry } from './useComicLog'
import type { ComicScope } from './useComicRun'
import { slotKey, useComfyWorkflows } from './useComfyWorkflows'
import { useS4Enhancer } from './useS4Enhancer'

interface S4Base {
  projects: ComicProject[]
  update: (next: ComicProject[]) => void
  getProvider: () => LLMProvider
  model: string
  providerKind: 'local' | 'cloud'
  beginRun: (
    operation: ComicLogEntry['operation'], providerId: string,
    label: string, scope: ComicScope,
  ) => AbortSignal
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
  const enhance = useS4Enhancer({
    getProvider: base.getProvider, model: base.model,
    providerKind: base.providerKind, addLog: base.addLog,
  })
  const [progress, setProgress] = useState<RenderProgress | null>(null)
  const [renderingId, setRenderingId] = useState<string | null>(null)
  const [errorPanelId, setErrorPanelId] = useState<string | null>(null)
  const clientId = useRef('')
  const activePromptId = useRef('')

  const render = useCallback(async (
    project: ComicProject, options: { panelId?: string; force?: boolean } = {},
  ) => {
    const positiveSlot = comfy.graph?.slots.find((slot) => slotKey(slot) === comfy.promptSlot)
    setErrorPanelId(options.panelId ?? null)
    if (!comfy.status) { base.setError('连接不到本机 ComfyUI，请先启动它并点击「刷新连接」。', 'images'); return }
    if (!comfy.graph || !positiveSlot) { base.setError('请先选择一个工作流，并确认正向提示词输入已映射。', 'images'); return }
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
    )
    const negativeSlot = comfy.graph.slots.find((slot) => slotKey(slot) === comfy.negativeSlot)
    const closeWatch = watchProgress(clientId.current, (event) => {
      if (event.promptId !== activePromptId.current) return
      setProgress((prev) => prev ? {
        ...prev, step: event.value, stepMax: event.max, stepNode: event.node,
      } : prev)
    })
    const created: ComicRenderImage[] = []
    let failure = ''
    let activePanelId = ''
    const startedAt = Date.now()
    setProgress({ done: 0, total: targets.length, panelId: targets[0].panelId })
    setRenderingId(targets[0].panelId)
    try {
      if (comfy.route === 'qwen') {
        await validateLoras([comfy.fontLora, comfy.mangaLora], signal)
      }
      for (let index = 0; index < targets.length; index += 1) {
        if (signal.aborted) break
        const prompt = targets[index]
        activePanelId = prompt.panelId
        setProgress({ done: index, total: targets.length, panelId: prompt.panelId })
        setRenderingId(prompt.panelId)
        const effectivePrompt = comfy.route === 'qwen'
          ? await enhance(prompt.englishPrompt, signal)
          : prompt.englishPrompt
        const graph = structuredClone(comfy.graph.graph) as ComfyApiGraph
        graph[positiveSlot.nodeId].inputs[positiveSlot.inputName] = effectivePrompt
        if (negativeSlot && prompt.negativePrompt) {
          graph[negativeSlot.nodeId].inputs[negativeSlot.inputName] = prompt.negativePrompt
        }
        if (comfy.route === 'qwen') {
          injectLoras(graph, qwenLoras(comfy.fontLora, comfy.mangaLora))
        }
        randomizeSeeds(graph)
        const panelStarted = Date.now()
        const promptId = await submitPrompt(graph, clientId.current, signal)
        activePromptId.current = promptId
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
        created.push({
          id: newId(), panelId: prompt.panelId, promptId,
          workflowName: comfy.selectedPath.split('/').pop() ?? '工作流',
          prompt: effectivePrompt, negativePrompt: prompt.negativePrompt,
          images, status: 'review',
          version: (project.images.find((item) => item.panelId === prompt.panelId)?.version ?? 0) + 1,
          createdAt: Date.now(), durationMs: Date.now() - panelStarted,
        })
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
      if (created.length) {
        base.update(base.projects.map((item) => item.id === project.id
          ? {
              ...item,
              // A full regeneration replaces the entire batch. Only replacing
              // the panels generated this time leaves stale images behind for
              // panels whose prompts are no longer approved.
              images: [
                ...(options.force ? [] : item.images.filter(
                  (image) => !created.some((fresh) => fresh.panelId === image.panelId))),
                ...created,
              ],
            }
          : item))
      }
      base.addLog({
        operation, provider: 'comfyui', model: comfy.selectedPath.split('/').pop() ?? 'comfyui',
        durationMs: Date.now() - startedAt,
        inputChars: targets.reduce((sum, item) => sum + item.englishPrompt.length, 0),
        outputChars: created.length, status: failure ? 'error' : 'ok',
        error: failure || undefined,
      })
      base.setBusy(false)
      setProgress(null)
      setRenderingId(null)
    }
  }, [base, comfy, enhance])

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
    comfy, progress, renderingId, errorPanelId,
    renderAll: (project: ComicProject, force = false) => void render(project, { force }),
    renderPanel: (project: ComicProject, panelId: string) => void render(project, { panelId }),
    approveImage,
  }
}
