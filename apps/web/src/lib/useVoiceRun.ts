import { useCallback, useRef, useState } from 'react'
import {
  findHistoryError, getHistory, stopPrompt, submitPrompt, watchProgress,
} from './comfyClient'
import { validateCheckpoint } from './comfyValidate'
import { wait } from './comfyRender'
import { useComfyTtsWorkflows } from './useComfyTtsWorkflows'
import type { ComfyApiGraph } from './comfyTypes'
import type { RenderProgress, S4Base } from './comicRenderTypes'

export type VoiceBusyKind = 'voice' | 'mux' | null

/** Shared card-07 run state: TTS workflow list, progress, submit + poll. */
export function useVoiceRun(base: S4Base) {
  const ttsWorkflows = useComfyTtsWorkflows()
  const [progress, setProgress] = useState<RenderProgress | null>(null)
  const [busyKind, setBusyKind] = useState<VoiceBusyKind>(null)
  const clientId = useRef('')
  const activePromptId = useRef('')
  const stopRequested = useRef(false)

  const fail = useCallback((message: string) => base.setError(message, 'voice'), [base])

  /** Submit a graph, watch its progress, poll history until `extract` hits. */
  const submitAndPoll = useCallback(async <T, >(
    graph: ComfyApiGraph, signal: AbortSignal,
    extract: (entry: Awaited<ReturnType<typeof getHistory>>) => T[],
    timeoutMessage: string, onSubmitted: (promptId: string) => void,
  ): Promise<T[]> => {
    if (!clientId.current) {
      clientId.current = `ai-factory-voice-${Date.now()}-${Math.random().toString(36).slice(2)}`
    }
    const closeWatch = watchProgress(clientId.current, (event) => {
      if (event.promptId !== activePromptId.current) return
      setProgress((prev) => prev ? {
        ...prev, step: event.value, stepMax: event.max, stepNode: event.node,
      } : prev)
    })
    setProgress({ done: 0, total: 1 })
    try {
      await validateCheckpoint(graph, signal)
      const promptId = await submitPrompt(graph, clientId.current, signal)
      activePromptId.current = promptId
      // Stop clicked while submitting: cancel it now that its id is known.
      if (stopRequested.current) { await stopPrompt(promptId); return [] }
      onSubmitted(promptId)
      const deadline = Date.now() + 10 * 60 * 1000
      while (Date.now() < deadline && !signal.aborted) {
        await wait(1200, signal)
        const history = await getHistory(promptId, signal)
        const error = findHistoryError(history)
        if (error) throw new Error(error)
        const found = extract(history)
        if (found.length) return found
      }
      if (signal.aborted) return []
      throw new Error(timeoutMessage)
    } finally {
      closeWatch()
    }
  }, [])

  /** Abort locally, then really stop the running prompt inside ComfyUI. */
  const stopVoice = useCallback(() => {
    stopRequested.current = true
    const promptId = activePromptId.current
    activePromptId.current = ''
    if (promptId) void stopPrompt(promptId).catch(() => { /* best effort */ })
    base.stop()
  }, [base])

  return {
    ttsWorkflows,
    voiceProgress: progress,
    setVoiceProgress: setProgress,
    voiceRendering: busyKind !== null,
    voiceBusyKind: busyKind,
    setVoiceBusyKind: setBusyKind,
    activePromptId,
    stopRequestedRef: stopRequested,
    submitAndPoll,
    fail,
    stopVoice,
  }
}

export type VoiceRun = ReturnType<typeof useVoiceRun>
