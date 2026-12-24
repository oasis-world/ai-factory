import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { extractAudios } from './comfyAudio'
import { stopPrompt } from './comfyClient'
import { runComfyJob, storyClientId } from './comfyJob'
import { buildStoryVoiceGraph } from './storyVoiceGraph'
import {
  clearVoiceJob, saveVoiceJob, updateVoiceJobPrompt, type StoryVoiceJobRecord,
} from './storyVoiceJob'
import { resumeVoiceJobOnLoad } from './storyVoiceResume'
import { useVoiceStudioRun } from './useVoiceStudioRun'
import type { StudioVoice } from './voiceStudio'
import type { StoryAudioClip, StoryProgress } from './storyTypes'

export type StoryVoiceSource =
  | { kind: 'preset'; speaker: string; instruct: string }
  | { kind: 'design'; description: string }
  | { kind: 'studio'; voice: StudioVoice }

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function newClipId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

/** Story Studio step 4: narration text → audio with existing or crafted voices. */
export function useStoryVoice(
  initial?: { clips: StoryAudioClip[]; activeId: string },
  context?: { pageUrl: string; narration: string },
) {
  const studio = useVoiceStudioRun()
  const [clips, setClips] = useState<StoryAudioClip[]>(() => initial?.clips ?? [])
  const [activeId, setActiveId] = useState(() => initial?.activeId ?? '')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<StoryProgress | null>(null)
  const [error, setError] = useState('')
  const clientId = useRef('')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const narrationRef = useRef(context?.narration ?? '')
  const resumedRef = useRef('')
  const pageUrl = context?.pageUrl ?? ''

  useEffect(() => {
    narrationRef.current = context?.narration ?? ''
  }, [context?.narration])

  const activeClip = useMemo(
    () => clips.find((item) => item.id === activeId) ?? null,
    [clips, activeId],
  )

  const removeClip = useCallback((id: string) => {
    setClips((prev) => prev.filter((item) => item.id !== id))
    setActiveId((current) => {
      if (current !== id) return current
      return clips.find((item) => item.id !== id)?.id ?? ''
    })
  }, [clips])

  const stop = useCallback(() => {
    abortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
    clearVoiceJob(clientId.current || undefined)
  }, [])

  // On refresh/open: resume an in-flight TTS job (saved record or ComfyUI queue).
  useEffect(() => {
    if (!pageUrl) return
    const abort = new AbortController()
    abortRef.current = abort
    const timer = window.setTimeout(() => {
      void resumeVoiceJobOnLoad({
        pageUrl,
        narration: narrationRef.current,
        signal: abort.signal,
        clientIdRef: clientId,
        activePromptIdRef: activePromptId,
        resumedRef,
        onBusy: setBusy,
        onProgress: setProgress,
        onClip: (clip) => {
          setClips((prev) => [clip, ...prev])
          setActiveId(clip.id)
        },
        onError: setError,
      }).finally(() => {
        if (abortRef.current === abort) abortRef.current = null
      })
    }, 0)
    return () => {
      window.clearTimeout(timer)
      abort.abort()
    }
  }, [pageUrl])

  const generate = useCallback(async (request: {
    workflowPath: string
    text: string
    source: StoryVoiceSource
  }) => {
    if (busy) return
    setError('')
    const narration = request.text.trim()
    if (!narration) { setError('请先输入要朗读的文字。'); return }
    if (!studio.status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    const workflowPath = request.workflowPath
    if (!workflowPath || !studio.workflows.some((item) => item.path === workflowPath)) {
      setError('请先选择文字转语音（TTS）工作流。')
      return
    }
    if (!clientId.current) clientId.current = storyClientId('voice')
    const abort = new AbortController()
    abortRef.current = abort
    setBusy(true)
    setProgress({ done: 0, total: 1 })
    const startedAt = Date.now()
    try {
      const { graph, voiceLabel, workflowFile } = await buildStoryVoiceGraph({
        workflowPath,
        text: narration,
        source: request.source,
      }, abort.signal)
      const job: StoryVoiceJobRecord = {
        pageUrl,
        clientId: clientId.current,
        promptId: '',
        workflowName: workflowFile,
        text: narration,
        voiceLabel,
        startedAt,
      }
      saveVoiceJob(job)
      const audios = await runComfyJob({
        graph,
        clientId: clientId.current,
        signal: abort.signal,
        extract: extractAudios,
        timeoutMs: 10 * 60 * 1000,
        timeoutMessage: '等待 ComfyUI 生成配音超时（10 分钟）。',
        onSubmitted: (promptId) => {
          activePromptId.current = promptId
          updateVoiceJobPrompt(job.clientId, promptId)
        },
        onProgress: (step, max) => setProgress({ done: 0, total: 1, step, stepMax: max }),
      })
      if (abort.signal.aborted || !audios[0]) return
      const clip: StoryAudioClip = {
        id: newClipId(),
        ref: audios[0],
        text: narration,
        voiceLabel,
        workflowName: workflowFile,
        createdAt: Date.now(),
        durationMs: Date.now() - startedAt,
      }
      setClips((prev) => [clip, ...prev])
      setActiveId(clip.id)
      setProgress((prev) => (prev ? { ...prev, done: 1 } : prev))
    } catch (cause) {
      if (!abort.signal.aborted) setError(toMessage(cause))
    } finally {
      if (abortRef.current === abort) {
        clearVoiceJob(clientId.current)
        abortRef.current = null
        activePromptId.current = ''
        clientId.current = ''
        setBusy(false)
        setProgress(null)
      }
    }
  }, [busy, pageUrl, studio.status, studio.workflows])

  return {
    status: studio.status,
    workflows: studio.workflows,
    loadingWorkflows: studio.loadingWorkflows,
    connectError: studio.connectError,
    refresh: studio.refresh,
    clips, activeClip, activeId, selectClip: setActiveId, removeClip,
    generate, stop, busy, progress, error,
  }
}

export type StoryVoiceState = ReturnType<typeof useStoryVoice>
