import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { extractImages, stopPrompt } from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { buildStoryStylePrompt } from './storyStyles'
import { buildImageEditGraph } from './comfyImageEdit'
import { runComfyJob, storyClientId, extFromBlob } from './comfyJob'
import { uploadReferenceImage } from './comfyVideo'
import { fetchStoryImageBlob } from './storyPage'
import { watchStoryPrompt } from './storyComfyJob'
import {
  clearStageJob, loadStageJob, patchStageJob, saveStageJob,
} from './storyStageJobs'
import type { ComfyOutputImage } from './comfyTypes'
import type { ImageEditWorkflows } from './useImageEditWorkflows'
import type {
  StoryAnalysis, StoryPageImage, StoryProgress, StoryStyleImage, StoryStylePreset,
} from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

interface ImageJobPayload {
  sourceKey: string
  source: StoryPageImage
  sourceIndex: number
  sourceLabel: string
  styleId: string
  styleLabel: string
  prompt: string
  workflowPath: string
}

interface ImageResume {
  promptId?: string
  clientId?: string
  startedAt?: number
}

const IMAGE_TIMEOUT_MS = 15 * 60 * 1000
const IMAGE_TIMEOUT_MESSAGE = '等待 ComfyUI 生成风格图超时（15 分钟）。'

/** Story Studio step 2: restyle each extracted image with a ComfyUI edit workflow. */
export function useStoryImages(
  imageEdit: ImageEditWorkflows,
  analysis: StoryAnalysis | null,
  epoch: number,
  articleId: string,
  initial?: { results: Record<string, StoryStyleImage[]>; activeId: string },
) {
  const [initialJob] = useState(() => loadStageJob(articleId, 'images'))
  const [results, setResults] = useState<Record<string, StoryStyleImage[]>>(
    () => initial?.results ?? {},
  )
  const [activeId, setActiveId] = useState(() => initial?.activeId ?? '')
  const [seenEpoch, setSeenEpoch] = useState(epoch)
  const [busyKey, setBusyKey] = useState<string | null>(() => {
    const payload = initialJob?.payload as ImageJobPayload | undefined
    return initialJob && payload?.sourceKey ? payload.sourceKey : null
  })
  const [progress, setProgress] = useState<StoryProgress | null>(
    () => (initialJob ? (initialJob.progress ?? { done: 0, total: 1 }) : null),
  )
  const [error, setError] = useState('')
  const clientId = useRef(initialJob?.clientId ?? '')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const epochRef = useRef(epoch)
  const previousEpochRef = useRef(epoch)
  const articleRef = useRef(articleId)
  const jobArticleRef = useRef('')

  useEffect(() => { epochRef.current = epoch }, [epoch])
  useEffect(() => { articleRef.current = articleId }, [articleId])
  // Abort polling on unmount, but keep the ComfyUI prompt and cached progress.
  useEffect(() => () => { abortRef.current?.abort(); abortRef.current = null }, [])

  useEffect(() => {
    if (previousEpochRef.current === epoch) return
    previousEpochRef.current = epoch
    const tracked = jobArticleRef.current
    abortRef.current?.abort()
    abortRef.current = null
    if (tracked) clearStageJob(tracked, 'images')
  }, [epoch])

  // A new page replaces the previous page's generated style images.
  if (seenEpoch !== epoch) {
    setSeenEpoch(epoch)
    setResults({})
    setActiveId('')
    setError('')
    setBusyKey(null)
    setProgress(null)
  }

  const all = useMemo(
    () => Object.values(results).flat().sort((a, b) => b.createdAt - a.createdAt),
    [results],
  )
  const active = useMemo(
    () => all.find((item) => item.id === activeId) ?? all[0] ?? null,
    [all, activeId],
  )

  const select = useCallback((image: StoryStyleImage) => setActiveId(image.id), [])

  const discard = useCallback((sourceKey: string) => {
    setResults((prev) => {
      if (!(sourceKey in prev)) return prev
      const next = { ...prev }
      delete next[sourceKey]
      return next
    })
  }, [])

  const stop = useCallback(() => {
    if (jobArticleRef.current) clearStageJob(jobArticleRef.current, 'images')
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
  }, [])

  const runJob = useCallback(async (payload: ImageJobPayload, resume?: ImageResume) => {
    const jobArticle = articleRef.current
    if (!jobArticle) return
    const startEpoch = epochRef.current
    const startedAt = resume?.startedAt ?? Date.now()
    if (resume?.clientId) clientId.current = resume.clientId
    if (!clientId.current) clientId.current = storyClientId('image')
    const abort = new AbortController()
    abortRef.current = abort
    jobArticleRef.current = jobArticle
    setError('')
    setBusyKey(payload.sourceKey)
    if (!resume?.promptId) {
      setProgress({ done: 0, total: 1 })
      saveStageJob({
        id: `images-${startedAt}`, articleId: jobArticle, kind: 'images', startedAt,
        phase: 'generating', label: '生成风格图中',
        progress: { done: 0, total: 1 }, clientId: clientId.current, payload,
      })
    } else {
      patchStageJob(jobArticle, 'images', { phase: 'generating', label: '生成风格图中' })
    }
    const saveProgress = (next: StoryProgress) => {
      setProgress(next)
      patchStageJob(jobArticle, 'images', { progress: next })
    }
    try {
      let images: ComfyOutputImage[]
      if (resume?.promptId) {
        images = await watchStoryPrompt(
          clientId.current, resume.promptId, startedAt, IMAGE_TIMEOUT_MS, IMAGE_TIMEOUT_MESSAGE,
          abort.signal, (step, max) => saveProgress({ done: 0, total: 1, step, stepMax: max }),
          extractImages,
        )
      } else {
        const blob = await fetchStoryImageBlob(payload.source.src, abort.signal)
        const uploadedName = await uploadReferenceImage(
          blob, `story-ref-${Date.now()}.${extFromBlob(blob, 'png')}`, abort.signal,
        )
        const graph = await buildImageEditGraph(payload.workflowPath, uploadedName, payload.prompt)
        await validateCheckpoint(graph, abort.signal)
        images = await runComfyJob({
          graph,
          clientId: clientId.current,
          signal: abort.signal,
          extract: extractImages,
          timeoutMs: IMAGE_TIMEOUT_MS,
          timeoutMessage: IMAGE_TIMEOUT_MESSAGE,
          onSubmitted: (promptId) => {
            activePromptId.current = promptId
            patchStageJob(jobArticle, 'images', { promptId, clientId: clientId.current })
          },
          onProgress: (step, max) => saveProgress({ done: 0, total: 1, step, stepMax: max }),
        })
      }
      if (abort.signal.aborted || epochRef.current !== startEpoch || !images[0]) return
      const result: StoryStyleImage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        sourceKey: payload.sourceKey,
        sourceIndex: payload.sourceIndex,
        sourceLabel: payload.sourceLabel,
        styleId: payload.styleId,
        styleLabel: payload.styleLabel,
        prompt: payload.prompt,
        image: images[0],
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      }
      clearStageJob(jobArticle, 'images')
      setResults((prev) => ({
        ...prev, [payload.sourceKey]: [result, ...(prev[payload.sourceKey] ?? [])],
      }))
      setActiveId(result.id)
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) {
        clearStageJob(jobArticle, 'images')
        setError(toMessage(cause))
      }
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusyKey(null)
        setProgress(null)
      }
    }
  }, [])

  useEffect(() => {
    if (!initialJob) return
    const payload = initialJob.payload as ImageJobPayload | undefined
    if (!payload?.sourceKey || !payload.prompt || !payload.workflowPath) {
      clearStageJob(articleId, 'images')
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runJob(payload, {
      promptId: initialJob.promptId,
      clientId: initialJob.clientId, startedAt: initialJob.startedAt,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const generate = useCallback(async (
    source: StoryPageImage,
    style: StoryStylePreset,
    promptOverride?: string,
  ) => {
    if (busyKey) return
    const workflowPath = imageEdit.selectedPath
    if (!imageEdit.status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    if (!workflowPath || !imageEdit.workflows.some((item) => item.path === workflowPath)) {
      setError('请先选择图生图工作流（带 LoadImage 与图像输出节点）。')
      return
    }
    const article = articleRef.current
    if (!article) {
      setError('文章尚未加载完成，无法生成风格图。')
      return
    }
    const sourceKey = source.id
    const sourceIndex = source.originalIndex
    const prompt = promptOverride?.trim()
      || buildStoryStylePrompt(style, analysis?.imageCaptions[sourceIndex])
    await runJob({
      sourceKey,
      source: { ...source },
      sourceIndex,
      sourceLabel: source.alt || `图片 ${sourceIndex + 1}`,
      styleId: style.id,
      styleLabel: style.label,
      prompt,
      workflowPath,
    })
  }, [analysis, busyKey, imageEdit, runJob])

  return {
    results, all, active, busyKey, progress, error, generate, stop, select, discard, setError,
  }
}

export type StoryImagesState = ReturnType<typeof useStoryImages>
