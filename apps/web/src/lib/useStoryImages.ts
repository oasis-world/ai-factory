import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { extractImages, stopPrompt } from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { buildStoryStylePrompt } from './storyStyles'
import { buildImageEditGraph } from './comfyImageEdit'
import { runComfyJob, storyClientId, extFromBlob } from './comfyJob'
import { uploadReferenceImage } from './comfyVideo'
import { fetchStoryImageBlob } from './storyPage'
import type { ImageEditWorkflows } from './useImageEditWorkflows'
import type {
  StoryAnalysis, StoryPageImage, StoryProgress, StoryStyleImage, StoryStylePreset,
} from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Story Studio step 2: restyle each extracted image with a ComfyUI edit workflow. */
export function useStoryImages(
  imageEdit: ImageEditWorkflows,
  analysis: StoryAnalysis | null,
  epoch: number,
  initial?: { results: Record<string, StoryStyleImage[]>; activeId: string },
) {
  const [results, setResults] = useState<Record<string, StoryStyleImage[]>>(
    () => initial?.results ?? {},
  )
  const [activeId, setActiveId] = useState(() => initial?.activeId ?? '')
  const [seenEpoch, setSeenEpoch] = useState(epoch)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [progress, setProgress] = useState<StoryProgress | null>(null)
  const [error, setError] = useState('')
  const clientId = useRef('')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const epochRef = useRef(epoch)

  useEffect(() => {
    epochRef.current = epoch
  }, [epoch])

  // A new page replaces the previous page's generated style images.
  if (seenEpoch !== epoch) {
    setSeenEpoch(epoch)
    setResults({})
    setActiveId('')
    setError('')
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
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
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
    const sourceKey = source.id
    const sourceIndex = source.originalIndex
    const prompt = promptOverride?.trim()
      || buildStoryStylePrompt(style, analysis?.imageCaptions[sourceIndex])
    const startEpoch = epochRef.current
    if (!clientId.current) clientId.current = storyClientId('image')
    const abort = new AbortController()
    abortRef.current = abort
    setError('')
    setBusyKey(sourceKey)
    setProgress({ done: 0, total: 1 })
    const startedAt = Date.now()
    try {
      const blob = await fetchStoryImageBlob(source.src, abort.signal)
      const uploadedName = await uploadReferenceImage(
        blob, `story-ref-${Date.now()}.${extFromBlob(blob, 'png')}`, abort.signal,
      )
      const graph = await buildImageEditGraph(workflowPath, uploadedName, prompt)
      await validateCheckpoint(graph, abort.signal)
      const images = await runComfyJob({
        graph,
        clientId: clientId.current,
        signal: abort.signal,
        extract: extractImages,
        timeoutMs: 15 * 60 * 1000,
        timeoutMessage: '等待 ComfyUI 生成风格图超时（15 分钟）。',
        onSubmitted: (promptId) => { activePromptId.current = promptId },
        onProgress: (step, max) => setProgress({ done: 0, total: 1, step, stepMax: max }),
      })
      if (abort.signal.aborted || epochRef.current !== startEpoch || !images[0]) return
      const result: StoryStyleImage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        sourceKey,
        sourceIndex,
        sourceLabel: source.alt || `图片 ${sourceIndex + 1}`,
        styleId: style.id,
        styleLabel: style.label,
        prompt,
        image: images[0],
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      }
      setResults((prev) => ({ ...prev, [sourceKey]: [result, ...(prev[sourceKey] ?? [])] }))
      setActiveId(result.id)
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) setError(toMessage(cause))
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusyKey(null)
        setProgress(null)
      }
    }
  }, [analysis, busyKey, imageEdit])

  return {
    results, all, active, busyKey, progress, error, generate, stop, select, discard, setError,
  }
}

export type StoryImagesState = ReturnType<typeof useStoryImages>
