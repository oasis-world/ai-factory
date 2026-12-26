import { useCallback, useEffect, useRef, useState } from 'react'
import { extractImages, stopPrompt } from './comfyClient'
import { cacheImages } from './imageCache'
import {
  buildTextToImageGraph,
} from './comfyTextToImage'
import { runComfyJob, storyClientId } from './comfyJob'
import type { ComfyApiGraph } from './comfyTypes'
import { readGraphSeed } from './comfyWorkflowLibrary'
import { validateCheckpoint } from './comfyValidate'
import {
  coverStyleOf, STORY_COVER_DESKTOP_RESOLUTION, STORY_COVER_MOBILE_RESOLUTION,
  type StoryCoverImage,
} from './storyCoverPrompt'
import type { ComfyWorkflows } from './useComfyWorkflows'
import type { StoryProgress } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** 图文版 step 02: one prompt → mobile + desktop resolution covers with the same seed. */
export function useStoryCover(
  t2i: ComfyWorkflows,
  epoch: number,
  initial?: StoryCoverImage | null,
) {
  const [cover, setCover] = useState<StoryCoverImage | null>(() => initial ?? null)
  const [candidates, setCandidates] = useState<StoryCoverImage[]>([])
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'mobile' | 'desktop'>('idle')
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
    const runGraph = (graph: ComfyApiGraph) => runComfyJob({
      graph,
      clientId: clientId.current,
      signal: abort.signal,
      extract: extractImages,
      timeoutMs: 15 * 60 * 1000,
      timeoutMessage: '等待 ComfyUI 生成封面超时（15 分钟）。',
      onSubmitted: (promptId) => { activePromptId.current = promptId },
      onProgress: (step, max) => setProgress((prev) => prev
        ? { ...prev, step, stepMax: max } : prev),
    })
    setError('')
    setBusy(true)
    setProgress({ done: 0, total: 2 })
    try {
      setPhase('mobile')
      const mobileGraph = await buildTextToImageGraph(
        path, request.prompt, STORY_COVER_MOBILE_RESOLUTION,
      )
      if (abort.signal.aborted || epochRef.current !== startEpoch) return
      await validateCheckpoint(mobileGraph, abort.signal)
      const mobile = await runGraph(mobileGraph)
      if (abort.signal.aborted || epochRef.current !== startEpoch || !mobile[0]) return
      const style = coverStyleOf(request.styleId)
      let item: StoryCoverImage = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        image: mobile[0],
        styleId: style.id,
        styleLabel: style.label,
        prompt: request.prompt,
        idea: request.idea,
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      }
      setCandidates((prev) => [item, ...prev].slice(0, 6))
      setCover(item)
      void cacheImages([item.image])
      setProgress({ done: 1, total: 2 })

      setPhase('desktop')
      try {
        const seed = readGraphSeed(mobileGraph)
        const desktopGraph = await buildTextToImageGraph(
          path, request.prompt, STORY_COVER_DESKTOP_RESOLUTION, seed,
        )
        if (abort.signal.aborted || epochRef.current !== startEpoch) return
        await validateCheckpoint(desktopGraph, abort.signal)
        const desktop = await runGraph(desktopGraph)
        if (desktop[0]) {
          item = { ...item, desktopImage: desktop[0] }
          setCandidates((prev) => prev.map((entry) => entry.id === item.id ? item : entry))
          setCover(item)
          void cacheImages([desktop[0]])
        }
      } catch (cause) {
        if (!abort.signal.aborted) {
          setError(`电脑版封面生成失败，已先用手机版：${toMessage(cause)}`)
        }
      }
      setProgress({ done: 2, total: 2 })
    } catch (cause) {
      if (!abort.signal.aborted) setError(toMessage(cause))
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activePromptId.current = ''
        setBusy(false)
        setPhase('idle')
        setProgress(null)
      }
    }
  }, [busy, t2i])

  return { cover, candidates, busy, phase, progress, error, generate, stop, select, setError }
}

export type StoryCoverState = ReturnType<typeof useStoryCover>
