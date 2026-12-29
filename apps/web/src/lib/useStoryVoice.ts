import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LLMProvider } from '@llm'
import { stopPrompt } from './comfyClient'
import { storyClientId } from './comfyJob'
import { clearVoiceJob } from './storyVoiceJob'
import { generateStoryVoice } from './storyVoiceGenerate'
import { generateLongFormStoryAudio } from './storyLongFormRender'
import { resumeVoiceJobOnLoad } from './storyVoiceResume'
import { useVoiceStudioRun } from './useVoiceStudioRun'
import type { StudioVoice } from './voiceStudio'
import type { StoryVoiceSource } from './storyVoiceSource'
import type { VoiceLanguage } from './voiceLanguages'
import type { StoryAudioClip, StoryProgress } from './storyTypes'

export type { StoryVoiceSource }

const LONG_FORM_MIN = 180

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function newClipId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export interface StoryVoiceGenerateRequest {
  workflowPath: string
  text: string
  source: StoryVoiceSource
  language?: VoiceLanguage
  compact?: boolean
  expressive?: boolean
  llm?: { getProvider: () => LLMProvider; model: string }
  translate?: { getProvider: () => LLMProvider; model: string }
  /** Saved timbre used as the fixed Voice Identity in long-form engineering mode. */
  studioVoice?: StudioVoice
  /** One of Qwen3 Base / VoxCPM2 clone workflows for long narration. */
  longFormWorkflowPath?: string
  chunkTarget?: number
}

/** Story Studio step 4: short text uses browser TTS; long text uses the local engineering engine. */
export function useStoryVoice(
  initial?: { clips: StoryAudioClip[]; activeId: string },
  context?: { pageUrl: string; narration: string },
) {
  const studio = useVoiceStudioRun()
  const [clips, setClips] = useState<StoryAudioClip[]>(() => initial?.clips ?? [])
  const [activeId, setActiveId] = useState(() => initial?.activeId ?? '')
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<'idle' | 'translating' | 'cues' | 'tts'>('idle')
  const [progress, setProgress] = useState<StoryProgress | null>(null)
  const [error, setError] = useState('')
  const clientId = useRef('')
  const activePromptId = useRef('')
  const abortRef = useRef<AbortController | null>(null)
  const longAbortRef = useRef<AbortController | null>(null)
  const narrationRef = useRef(context?.narration ?? '')
  const resumedRef = useRef('')
  const disposedRef = useRef(false)
  const pageUrl = context?.pageUrl ?? ''

  useEffect(() => () => {
    disposedRef.current = true
    // Only abort the browser fast TTS path on unmount; long-form jobs keep
    // running on the local server even when switching Story tabs.
    abortRef.current?.abort()
  }, [])

  useEffect(() => { narrationRef.current = context?.narration ?? '' }, [context?.narration])

  const activeClip = useMemo(
    () => clips.find((item) => item.id === activeId) ?? null,
    [clips, activeId],
  )

  const removeClip = useCallback((id: string) => {
    setClips((prev) => prev.filter((item) => item.id !== id))
    setActiveId((current) => current !== id ? current : (clips.find((item) => item.id !== id)?.id ?? ''))
  }, [clips])

  const stop = useCallback(() => {
    abortRef.current?.abort()
    longAbortRef.current?.abort()
    if (activePromptId.current) {
      void stopPrompt(activePromptId.current).catch(() => { /* best effort */ })
      activePromptId.current = ''
    }
    clearVoiceJob(clientId.current || undefined)
  }, [])

  useEffect(() => {
    if (!pageUrl) return
    const abort = new AbortController()
    abortRef.current = abort
    const timer = window.setTimeout(() => {
      void resumeVoiceJobOnLoad({
        pageUrl, narration: narrationRef.current, signal: abort.signal,
        clientIdRef: clientId, activePromptIdRef: activePromptId, resumedRef,
        onBusy: setBusy, onPhase: setPhase, onProgress: setProgress,
        onClip: (clip) => { setClips((prev) => [clip, ...prev]); setActiveId(clip.id) },
        onError: setError,
      }).finally(() => { if (abortRef.current === abort) abortRef.current = null })
    }, 0)
    return () => { clearTimeout(timer); abort.abort() }
  }, [pageUrl])

  const generate = useCallback(async (request: StoryVoiceGenerateRequest) => {
    if (busy) return
    setError('')
    if (!request.text.trim()) { setError('请先输入要朗读的文字。'); return }
    if (!studio.status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    const longForm = request.text.trim().length >= LONG_FORM_MIN
    if (!longForm && !request.workflowPath) { setError('请先选择文字转语音（TTS）工作流。'); return }
    const abort = new AbortController()
    if (longForm) longAbortRef.current = abort
    else abortRef.current = abort
    setBusy(true)
    setProgress({ done: 0, total: 1 })
    const startedAt = Date.now()
    try {
      let result: {
        ref: StoryAudioClip['ref']; text: string; originalText?: string
        voiceLabel: string; workflowFile: string; audioFormat?: string
      } | null = null
      if (longForm) {
        if (!request.studioVoice) {
          throw new Error('长文工程模式需要先在「创作音色」里创建并通过一个音色，再在这里选择它。')
        }
        const workflow = studio.workflows.find((w) => w.path === request.longFormWorkflowPath)
        if (!workflow) throw new Error('请选择长文工程引擎（Qwen3 Base / VoxCPM2）。')
        const rendered = await generateLongFormStoryAudio({
          text: request.text, studioVoice: request.studioVoice, workflow,
          language: request.language, llm: request.llm, translate: request.translate,
          chunkTarget: request.chunkTarget,
          signal: abort.signal, onPhase: setPhase, onProgress: setProgress,
        })
        if (rendered) result = { ...rendered, workflowFile: rendered.workflowName }
      } else {
        if (!clientId.current) clientId.current = storyClientId('voice')
        result = await generateStoryVoice({
          pageUrl, clientId: clientId.current, workflowPath: request.workflowPath,
          text: request.text, source: request.source, language: request.language,
          compact: request.compact, expressive: request.expressive,
          llm: request.llm, translate: request.translate, signal: abort.signal,
          startedAt, onPhase: setPhase, onProgress: setProgress,
          onPromptId: (id) => { activePromptId.current = id },
        })
      }
      if (!result || abort.signal.aborted) return
      const id = newClipId()
      setClips((prev) => [{
        id, ref: result!.ref, text: result!.text, originalText: result!.originalText,
        voiceLabel: result!.voiceLabel, workflowName: result!.workflowFile,
        language: request.language, audioFormat: result!.audioFormat,
        createdAt: Date.now(), durationMs: Date.now() - startedAt,
      }, ...prev])
      setActiveId(id)
      setProgress({ done: 1, total: 1 })
    } catch (cause) {
      if (!abort.signal.aborted) setError(toMessage(cause))
    } finally {
      if (abortRef.current === abort || longAbortRef.current === abort) {
        if (!(disposedRef.current && abort.signal.aborted)) clearVoiceJob(clientId.current)
        abortRef.current = null
        longAbortRef.current = null
        activePromptId.current = ''
        clientId.current = ''
        setBusy(false)
        setPhase('idle')
        setProgress(null)
      }
    }
  }, [busy, pageUrl, studio.status, studio.workflows])

  return {
    status: studio.status, workflows: studio.workflows,
    loadingWorkflows: studio.loadingWorkflows, connectError: studio.connectError,
    refresh: studio.refresh,
    clips, activeClip, activeId, selectClip: setActiveId, removeClip,
    generate, stop, busy, phase, progress, error,
  }
}

export type StoryVoiceState = ReturnType<typeof useStoryVoice>
