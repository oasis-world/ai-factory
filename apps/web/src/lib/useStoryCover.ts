import { useCallback, useEffect, useRef, useState } from 'react'
import { extractImages, stopPrompt } from './comfyClient'
import { buildTextToImageGraph } from './comfyTextToImage'
import { runComfyJob, storyClientId } from './comfyJob'
import { validateCheckpoint } from './comfyValidate'
import { coverStyleOf, type StoryCoverImage } from './storyCoverPrompt'
import type { ComfyWorkflows } from './useComfyWorkflows'
import type { StoryProgress } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** 图文版 step 02: generate one hero cover from the AI-drafted scene prompt. */
export function useStoryCover(
  t2i: ComfyWorkflows,
  epoch: number,
  initial?: StoryCoverImage | null,
) {
  const [cover, setCover] = useState<StoryCoverImage | null>(() => initial ?? null)
  const [candidates, setCandidates] = useState<StoryCoverImage[]>([])
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<StoryProgress | null>(null)
  const [error, setError] = useState('')
  const [seenEpoch, setSeenEpoch] = useState(epoch)
  const clientId = useRef('')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const epochRef = useRef(epoch)

  useEffect(() => { epochRef.current = epoch }, [epoch])

  if (seenEpoch !== epoch) {
    setSeenEpoch(epoch)
    setCover(null)
    setCandidates([])
    setError('')
  }

  const stop = useCallback(() => {
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
  }, [])

  const select = useCallback((item: StoryCoverImage) => setCover(item), [])

  const generate = useCallback(async (request: {
    prompt: string
    styleId: string
    idea: string
    workflowPath?: string
  }) => {
    if (busy) return
    if (!t2i.status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    const path = request.workflowPath || t2i.selectedPath
    if (!path || !t2i.workflows.some((item) => item.path === path)) {
      setError('请选择一个文生图工作流（带提示词输入、无 LoadImage 节点）。')
      return
    }
    if (!clientId.current) clientId.current = storyClientId('cover')
    const abort = new AbortController()
    abortRef.current = abort
    const startEpoch = epochRef.current
    const startedAt = Date.now()
    setError('')
    setBusy(true)
    setProgress({ done: 0, total: 1 })
    try {
      const graph = await buildTextToImageGraph(path, request.prompt)
      await validateCheckpoint(graph, abort.signal)
      const images = await runComfyJob({
        graph,
        clientId: clientId.current,
        signal: abort.signal,
        extract: extractImages,
        timeoutMs: 15 * 60 * 1000,
        timeoutMessage: '等待 ComfyUI 生成封面超时（15 分钟）。',
        onSubmitted: (promptId) => { activePromptId.current = promptId },
        onProgress: (step, max) => setProgress({ done: 0, total: 1, step, stepMax: max }),
      })
      if (abort.signal.aborted || epochRef.current !== startEpoch || !images[0]) return
      const style = coverStyleOf(request.styleId)
      const item: StoryCoverImage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        image: images[0],
        styleId: style.id,
        styleLabel: style.label,
        prompt: request.prompt,
        idea: request.idea,
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      }
      setCandidates((prev) => [item, ...prev].slice(0, 6))
      setCover(item)
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) setError(toMessage(cause))
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusy(false)
        setProgress(null)
      }
    }
  }, [busy, t2i])

  return { cover, candidates, busy, progress, error, generate, stop, select, setError }
}

export type StoryCoverState = ReturnType<typeof useStoryCover>
