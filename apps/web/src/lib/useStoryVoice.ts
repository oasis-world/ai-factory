import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { LLMProvider } from '@llm'
import { cancelStudioJob } from './audioStudioApi'
import {
  generateLongFormStoryAudio, longFormResultFromJob, watchLongFormStudioJob,
  type LongFormRenderResult,
} from './storyLongFormRender'
import {
  clearStageJob, loadStageJob, patchStageJob, saveStageJob,
} from './storyStageJobs'
import { voiceClipFromResult, type VoiceJobPayload } from './storyVoiceJob'
import { longFormWorkflows } from './storyVoiceIdentity'
import { useVoiceStudioRun } from './useVoiceStudioRun'
import type { StudioVoice, StudioWorkflow } from './voiceStudio'
import type { VoiceLanguage } from './voiceLanguages'
import type { StoryAudioClip, StoryNarrationOptions, StoryProgress } from './storyTypes'

function toMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export interface StoryVoiceGenerateRequest {
  text: string
  /** Saved timbre locked as the fixed Voice Identity for long narration. */
  studioVoice: StudioVoice
  /** One of the Qwen3 Base / VoxCPM2 clone workflows. */
  longFormWorkflowPath?: string
  language?: VoiceLanguage
  llm?: { getProvider: () => LLMProvider; model: string }
  translate?: { getProvider: () => LLMProvider; model: string }
  chunkTarget?: number
  /** Target listening pace (spoken chars/second); master tempo-aligns each segment. */
  targetPace?: number
  /** Pause personality used between segments (natural / calm / brisk). */
  pauseStyle?: 'natural' | 'calm' | 'brisk'
  /** Selected long-form controls shown on this take in the playback preview. */
  narrationOptions?: StoryNarrationOptions
}

interface VoiceResumeOptions {
  startedAt: number
  workflow?: StudioWorkflow
  studioJobId?: string
}

/** Story Studio step 04: long-form engineering voice engine with a fixed Voice Identity. */
export function useStoryVoice(
  articleId: string,
  llm?: { getProvider: () => LLMProvider; model: string },
  initial?: { clips: StoryAudioClip[]; activeId: string },
) {
  const studio = useVoiceStudioRun()
  const [initialJob] = useState(() => loadStageJob(articleId, 'voice'))
  const [clips, setClips] = useState<StoryAudioClip[]>(() => initial?.clips ?? [])
  const [activeId, setActiveId] = useState(() => initial?.activeId ?? '')
  const [busy, setBusy] = useState(() => !!initialJob)
  const [phase, setPhase] = useState<'idle' | 'translating' | 'tts'>(
    () => (initialJob ? (initialJob.phase === 'translating' ? 'translating' : 'tts') : 'idle'),
  )
  const [progress, setProgress] = useState<StoryProgress | null>(
    () => (initialJob ? (initialJob.progress ?? { done: 0, total: 1 }) : null),
  )
  const [error, setError] = useState('')
  const abortRef = useRef<AbortController | null>(null)
  const activeStudioJobId = useRef(initialJob?.studioJobId ?? '')
  const articleRef = useRef(articleId)
  const llmRef = useRef(llm)
  const stopRequested = useRef(false)
  const prepStartedRef = useRef(false)

  useEffect(() => { articleRef.current = articleId }, [articleId])
  useEffect(() => { llmRef.current = llm }, [llm])
  // Abort polling on unmount, but keep the server job alive for resume.
  useEffect(() => () => { abortRef.current?.abort(); abortRef.current = null }, [])

  const activeClip = useMemo(
    () => clips.find((item) => item.id === activeId) ?? null,
    [clips, activeId],
  )

  const removeClip = useCallback((id: string) => {
    setClips((prev) => prev.filter((item) => item.id !== id))
    setActiveId((current) => current !== id ? current : (clips.find((item) => item.id !== id)?.id ?? ''))
  }, [clips])

  const stop = useCallback(() => {
    stopRequested.current = true
    prepStartedRef.current = true
    const owner = articleRef.current
    const job = owner ? loadStageJob(owner, 'voice') : null
    const jobId = activeStudioJobId.current || job?.studioJobId
    if (jobId) void cancelStudioJob(jobId).catch(() => { /* best effort */ })
    if (owner) clearStageJob(owner, 'voice')
    if (abortRef.current) abortRef.current.abort()
    else { setBusy(false); setPhase('idle'); setProgress(null) }
  }, [])

  const rateClip = useCallback((id: string, rating: number | undefined) => {
    setClips((prev) => prev.map((item) => item.id === id ? { ...item, rating } : item))
  }, [])

  const runVoice = useCallback(async (payload: VoiceJobPayload, opts: VoiceResumeOptions) => {
    const owner = articleRef.current
    if (!owner) { setError('文章尚未加载完成，无法生成配音。'); return }
    const abort = new AbortController()
    abortRef.current = abort
    stopRequested.current = false
    setBusy(true)
    setError('')
    if (!opts.studioJobId) saveStageJob({
      id: `voice-${opts.startedAt}`, articleId: owner, kind: 'voice', startedAt: opts.startedAt,
      phase: payload.language && payload.language !== 'mandarin' ? 'translating' : 'tts',
      label: payload.language && payload.language !== 'mandarin' ? '翻译旁白中' : '合成配音中',
      progress: { done: 0, total: 1 }, payload,
    })
    const saveProgress = (next: StoryProgress) => {
      setProgress(next)
      patchStageJob(owner, 'voice', {
        progress: next, label: next.stage || '合成配音中',
      })
    }
    try {
      let rendered: LongFormRenderResult | null
      if (opts.studioJobId) {
        setPhase('tts')
        patchStageJob(owner, 'voice', { phase: 'tts' })
        const current = await watchLongFormStudioJob(opts.studioJobId, abort.signal, saveProgress)
        if (abort.signal.aborted) return
        rendered = longFormResultFromJob(current, {
          originalText: payload.language && payload.language !== 'mandarin' ? payload.text : undefined,
          workflowName: payload.workflowName,
        })
      } else {
        if (!opts.workflow) throw new Error('请选择长文工程引擎（Pokka / Qwen3 Base / VoxCPM2）。')
        const ctx = llmRef.current
        rendered = await generateLongFormStoryAudio({
          text: payload.text, studioVoice: payload.studioVoice, workflow: opts.workflow,
          language: payload.language, llm: ctx, translate: ctx,
          chunkTarget: payload.chunkTarget, targetPace: payload.targetPace,
          pauseStyle: payload.pauseStyle, signal: abort.signal,
          onPhase: (next) => {
            setPhase(next)
            patchStageJob(owner, 'voice', {
              phase: next,
              label: next === 'translating' ? '翻译旁白中' : '合成配音中',
            })
          },
          onProgress: saveProgress,
          onJobCreated: (job) => {
            activeStudioJobId.current = job.id
            if (stopRequested.current) {
              void cancelStudioJob(job.id).catch(() => { /* best effort */ })
              return
            }
            patchStageJob(owner, 'voice', { studioJobId: job.id })
          },
        })
      }
      if (!rendered || abort.signal.aborted || stopRequested.current) return
      clearStageJob(owner, 'voice')
      const clip = voiceClipFromResult(rendered, payload, opts.startedAt)
      setClips((prev) => [clip, ...prev])
      setActiveId(clip.id)
      setProgress({ done: 1, total: 1 })
    } catch (cause) {
      if (!abort.signal.aborted) {
        clearStageJob(owner, 'voice')
        setError(toMessage(cause))
      }
    } finally {
      if (abortRef.current === abort) {
        abortRef.current = null
        activeStudioJobId.current = ''
        stopRequested.current = false
        setBusy(false)
        setPhase('idle')
        setProgress(null)
      }
    }
  }, [])

  // Resume a job already running on the local audio engine (switch back / reload).
  useEffect(() => {
    if (!initialJob?.studioJobId) return
    const payload = initialJob.payload as VoiceJobPayload | undefined
    if (!payload?.text || !payload.studioVoice) {
      clearStageJob(articleId, 'voice')
      return
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void runVoice(payload, { startedAt: initialJob.startedAt, studioJobId: initialJob.studioJobId })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Resume a job interrupted before the server job id was assigned.
  useEffect(() => {
    if (!initialJob || initialJob.studioJobId || prepStartedRef.current) return
    const payload = initialJob.payload as VoiceJobPayload | undefined
    if (!payload?.text || !payload.studioVoice) {
      clearStageJob(articleId, 'voice')
      return
    }
    if (studio.loadingWorkflows) return
    if (!studio.status) {
      prepStartedRef.current = true
      clearStageJob(articleId, 'voice')
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBusy(false); setPhase('idle'); setProgress(null)
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    const workflow = longFormWorkflows(studio.workflows)
      .find((item) => item.path === payload.longFormWorkflowPath)
    if (!workflow) {
      prepStartedRef.current = true
      clearStageJob(articleId, 'voice')
      setBusy(false); setPhase('idle'); setProgress(null)
      setError('找不到之前选择的长文工程引擎，请重新生成配音。')
      return
    }
    prepStartedRef.current = true
    void runVoice(payload, { startedAt: initialJob.startedAt, workflow })
  }, [articleId, initialJob, runVoice, studio.loadingWorkflows, studio.status, studio.workflows])

  const generate = useCallback(async (request: StoryVoiceGenerateRequest) => {
    if (busy) return
    setError('')
    if (!request.text.trim()) { setError('请先输入要朗读的文字。'); return }
    if (!studio.status) {
      setError('连接不到本机 ComfyUI，请先启动它并点击刷新连接。')
      return
    }
    if (!request.studioVoice) {
      setError('请先在「创作音色」里创建并通过一个音色，再在这里选择它。')
      return
    }
    const workflow = longFormWorkflows(studio.workflows)
      .find((w) => w.path === request.longFormWorkflowPath)
    if (!workflow) {
      setError('请选择长文工程引擎（Pokka / Qwen3 Base / VoxCPM2）。')
      return
    }
    if (!articleRef.current) { setError('文章尚未加载完成，无法生成配音。'); return }
    const payload: VoiceJobPayload = {
      text: request.text, studioVoice: request.studioVoice,
      longFormWorkflowPath: request.longFormWorkflowPath, language: request.language,
      chunkTarget: request.chunkTarget, targetPace: request.targetPace,
      pauseStyle: request.pauseStyle,
      narrationOptions: request.narrationOptions, workflowName: workflow.name,
    }
    await runVoice(payload, { startedAt: Date.now(), workflow })
  }, [busy, runVoice, studio.status, studio.workflows])

  return {
    status: studio.status, workflows: studio.workflows,
    loadingWorkflows: studio.loadingWorkflows, connectError: studio.connectError,
    refresh: studio.refresh,
    clips, activeClip, activeId, selectClip: setActiveId, removeClip, rateClip,
    generate, stop, busy, phase, progress, error,
  }
}

export type StoryVoiceState = ReturnType<typeof useStoryVoice>
