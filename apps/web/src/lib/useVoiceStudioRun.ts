import { useCallback, useEffect, useRef, useState } from 'react'
import { extractAudios } from './comfyAudio'
import { readGraphSeed } from './comfyWorkflowLibrary'
import {
  checkStatus, findHistoryError, getHistory, stopPrompt, submitPrompt, watchProgress,
} from './comfyClient'
import { wait } from './comfyRender'
import type { ComfySystemStats } from './comfyTypes'
import { buildStudioGraph } from './voiceStudioRun'
import type { StudioRunRequest, StudioRunResult } from './voiceStudioRun'
import { listStudioWorkflows } from './voiceStudio'
import type { StudioWorkflow } from './voiceStudio'

export interface VoiceProgress {
  done: number
  total: number
  step?: number
  stepMax?: number
}

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

/** Local ComfyUI connection, classified TTS workflows, and one synthesis run. */
export function useVoiceStudioRun() {
  const [status, setStatus] = useState<ComfySystemStats | null>(null)
  const [workflows, setWorkflows] = useState<StudioWorkflow[]>([])
  const [loadingWorkflows, setLoadingWorkflows] = useState(true)
  const [connectError, setConnectError] = useState('')
  const [generating, setGenerating] = useState(false)
  const [progress, setProgress] = useState<VoiceProgress | null>(null)
  const [error, setError] = useState('')
  const clientId = useRef('')
  const activePromptId = useRef('')
  const stopRequested = useRef(false)
  const abortRef = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    setLoadingWorkflows(true)
    const stats = await checkStatus()
    setStatus(stats)
    if (!stats) {
      setWorkflows([])
      setConnectError('')
      setLoadingWorkflows(false)
      return
    }
    try {
      const list = await listStudioWorkflows()
      setWorkflows(list)
      setConnectError('')
    } catch (cause) {
      setWorkflows([])
      setConnectError(import.meta.env.DEV ? toMessage(cause) : '')
    } finally {
      setLoadingWorkflows(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => { void refresh() })
  }, [refresh])

  const stop = useCallback(() => {
    stopRequested.current = true
    const promptId = activePromptId.current
    activePromptId.current = ''
    if (promptId) void stopPrompt(promptId).catch(() => { /* best effort */ })
    abortRef.current?.abort()
  }, [])

  const generate = useCallback(async (request: StudioRunRequest): Promise<StudioRunResult | null> => {
    setError('')
    if (!status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击右上角刷新。')
      return null
    }
    if (!request.workflowPath) {
      setError('请先选择要使用的音色工作流。')
      return null
    }
    if (!request.text.trim()) {
      setError('请先输入试听台词。')
      return null
    }
    if (!clientId.current) {
      clientId.current = `ai-factory-voice-studio-${Date.now()}-${Math.random().toString(36).slice(2)}`
    }
    const abort = new AbortController()
    abortRef.current = abort
    stopRequested.current = false
    setGenerating(true)
    setProgress({ done: 0, total: 1 })
    const startedAt = Date.now()
    try {
      const graph = await buildStudioGraph(request)
      const seed = readGraphSeed(graph)
      if (stopRequested.current) return null
      const promptId = await submitPrompt(graph, clientId.current, abort.signal)
      activePromptId.current = promptId
      if (stopRequested.current) {
        await stopPrompt(promptId)
        return null
      }
      const closeWatch = watchProgress(clientId.current, (event) => {
        if (event.promptId !== promptId) return
        setProgress((prev) => prev
          ? { ...prev, step: event.value, stepMax: event.max }
          : prev)
      })
      try {
        const deadline = Date.now() + 10 * 60 * 1000
        while (Date.now() < deadline) {
          if (abort.signal.aborted || stopRequested.current) return null
          await wait(1000, abort.signal)
          const history = await getHistory(promptId, abort.signal)
          const historyError = findHistoryError(history)
          if (historyError) throw new Error(historyError)
          const audios = extractAudios(history)
          if (audios.length) {
            setProgress((prev) => prev ? { ...prev, done: 1 } : prev)
            return {
              audio: audios[0],
              promptId,
              seed,
              durationMs: Date.now() - startedAt,
            }
          }
        }
        throw new Error('等待 ComfyUI 生成声音超时（10 分钟）。')
      } finally {
        closeWatch()
      }
    } catch (cause) {
      if (!abort.signal.aborted && !stopRequested.current) setError(toMessage(cause))
      return null
    } finally {
      activePromptId.current = ''
      abortRef.current = null
      setGenerating(false)
      setProgress(null)
    }
  }, [status])

  return {
    status, workflows, loadingWorkflows, connectError, refresh,
    generating, progress, error, setError, generate, stop,
  }
}

export type VoiceStudioRun = ReturnType<typeof useVoiceStudioRun>
