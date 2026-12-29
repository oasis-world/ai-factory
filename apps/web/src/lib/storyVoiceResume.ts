import { extractAudios } from './comfyAudio'
import { compactAudioRef } from './storyAudioCompact'
import { resumeExpressiveVoice } from './storyExpressiveResume'
import { findHistoryError, getHistory, watchProgress } from './comfyClient'
import { wait } from './comfyRender'
import {
  clearVoiceJob, loadVoiceJob, saveVoiceJob, updateVoiceJobPrompt,
  type StoryVoiceJobRecord,
} from './storyVoiceJob'
import { fetchQueue, recoverVoiceJobFromQueue } from './storyVoiceQueue'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { StoryAudioClip, StoryProgress } from './storyTypes'

export interface ResumeVoiceJobContext {
  pageUrl: string
  narration: string
  signal: AbortSignal
  clientIdRef: { current: string }
  activePromptIdRef: { current: string }
  resumedRef: { current: string }
  onBusy: (busy: boolean) => void
  onPhase?: (phase: 'translating' | 'cues' | 'tts') => void
  onProgress: (progress: StoryProgress | null) => void
  onClip: (clip: StoryAudioClip) => void
  onError: (message: string) => void
}

/** Resume (or recover from ComfyUI queue) an in-flight 04-card voice job. */
export async function resumeVoiceJobOnLoad(ctx: ResumeVoiceJobContext): Promise<void> {
  const { signal, pageUrl } = ctx
  const saved = loadVoiceJob()
  let job: StoryVoiceJobRecord | null = saved && saved.pageUrl === pageUrl ? saved : null
  if (!job) {
    const recovered = await recoverVoiceJobFromQueue(pageUrl, ctx.narration, signal)
    if (recovered && !signal.aborted) {
      job = recovered
      saveVoiceJob(recovered)
    }
  }
  if (!job || signal.aborted || ctx.resumedRef.current === job.clientId) return
  ctx.resumedRef.current = job.clientId
  ctx.clientIdRef.current = job.clientId
  if (job.promptId) ctx.activePromptIdRef.current = job.promptId
  ctx.onBusy(true)
  if (job.expressive) {
    try {
      await resumeExpressiveVoice(job, ctx, waitForVoiceJob)
    } catch (cause) {
      if (!signal.aborted) {
        clearVoiceJob(job.clientId)
        ctx.onError(cause instanceof Error ? cause.message : String(cause))
      }
    } finally {
      ctx.activePromptIdRef.current = ''
      ctx.clientIdRef.current = ''
      ctx.resumedRef.current = ''
      ctx.onBusy(false)
      ctx.onProgress(null)
    }
    return
  }
  ctx.onProgress({ done: 0, total: 1 })
  try {
    const result = await waitForVoiceJob(job, {
      signal,
      onProgress: ctx.onProgress,
      onPromptId: (id) => {
        ctx.activePromptIdRef.current = id
        updateVoiceJobPrompt(job.clientId, id)
      },
    })
    if (signal.aborted) return
    if (!result) {
      clearVoiceJob(job.clientId)
      ctx.onError('未找到之前的配音任务，它可能已结束或被取消，请重新生成。')
      return
    }
    let ref = result.ref
    let audioFormat: string | undefined
    if (job.compact) {
      try {
        const compacted = await compactAudioRef(result.ref, signal)
        if (compacted) { ref = compacted.ref; audioFormat = compacted.codec }
      } catch { /* keep the original output */ }
    }
    ctx.onClip({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ref,
      text: job.text,
      voiceLabel: job.voiceLabel,
      workflowName: job.workflowName,
      language: job.language,
      originalText: job.originalText || undefined,
      audioFormat,
      createdAt: Date.now(),
      durationMs: Math.max(0, Date.now() - job.startedAt),
    })
    clearVoiceJob(job.clientId)
  } catch (cause) {
    if (!signal.aborted) {
      clearVoiceJob(job.clientId)
      ctx.onError(cause instanceof Error ? cause.message : String(cause))
    }
  } finally {
    ctx.activePromptIdRef.current = ''
    ctx.clientIdRef.current = ''
    ctx.resumedRef.current = ''
    ctx.onBusy(false)
    ctx.onProgress(null)
  }
}

/** Wait for an already-submitted voice job to finish (works after a page refresh). */
export async function waitForVoiceJob(
  job: StoryVoiceJobRecord,
  options: {
    signal: AbortSignal
    onProgress?: (progress: StoryProgress) => void
    onPromptId?: (promptId: string) => void
  },
): Promise<{ ref: ComicAudioRef; promptId: string } | null> {
  const { signal } = options
  let promptId = job.promptId
  let missingSince = 0
  const closeWatch = watchProgress(job.clientId, (event) => {
    if (promptId && event.promptId !== promptId) return
    options.onProgress?.({ done: 0, total: 1, step: event.value, stepMax: event.max })
  })
  try {
    if (!promptId) {
      const entries = await fetchQueue(signal)
      const entry = entries?.find((item) => item.clientId === job.clientId)
      if (entry) {
        promptId = entry.promptId
        options.onPromptId?.(promptId)
      }
    }
    const deadline = Date.now() + 30 * 60 * 1000
    while (Date.now() < deadline && !signal.aborted) {
      if (promptId) {
        const history = await getHistory(promptId, signal).catch(() => null)
        const error = findHistoryError(history)
        if (error) throw new Error(error)
        const audios = extractAudios(history)
        if (audios.length) return { ref: audios[0], promptId }
        const entries = await fetchQueue(signal)
        if (entries) {
          const queued = entries.some((item) => item.promptId === promptId || item.clientId === job.clientId)
          if (!queued) {
            if (!missingSince) missingSince = Date.now()
            if (Date.now() - missingSince > 6000) return null
          } else {
            missingSince = 0
          }
        }
      } else {
        const entries = await fetchQueue(signal)
        const entry = entries?.find((item) => item.clientId === job.clientId)
        if (entry) {
          promptId = entry.promptId
          options.onPromptId?.(promptId)
        }
      }
      await wait(1200, signal)
    }
    if (signal.aborted) return null
    throw new Error('等待 ComfyUI 生成配音超时（30 分钟）。')
  } finally {
    closeWatch()
  }
}
