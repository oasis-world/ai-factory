/** Story Studio long-form engine: fixed Voice Identity → segments → ffmpeg master. */

import type { LLMProvider } from '@llm'
import { createStudioJob, getStudioJob, studioAudioUrl } from './audioStudioApi'
import type { AudioStudioJob } from './audioStudioTypes'
import { identityFromStudioVoice } from './storyVoiceIdentity'
import { translateNarration } from './storyTranslate'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { StudioVoice, StudioWorkflow } from './voiceStudio'
import type { VoiceLanguage } from './voiceLanguages'
import type { StoryProgress } from './storyTypes'

export interface LongFormRenderInput {
  text: string
  studioVoice: StudioVoice
  workflow: StudioWorkflow
  language?: VoiceLanguage
  llm?: { getProvider: () => LLMProvider; model: string }
  translate?: { getProvider: () => LLMProvider; model: string }
  chunkTarget?: number
  targetPace?: number
  pauseStyle?: 'natural' | 'calm' | 'brisk'
  signal: AbortSignal
  onPhase: (phase: 'translating' | 'tts') => void
  onProgress: (progress: StoryProgress) => void
  onJobCreated?: (job: AudioStudioJob) => void
}

export interface LongFormRenderResult {
  ref: ComicAudioRef
  text: string
  originalText?: string
  voiceLabel: string
  workflowName: string
  audioFormat: string
  /** Effective listening pace in spoken characters per second. */
  pace?: number
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error('已取消'))
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = () => { clearTimeout(timer); reject(new Error('已取消')) }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

export async function watchLongFormStudioJob(
  jobId: string,
  signal: AbortSignal,
  onProgress: (progress: StoryProgress) => void,
): Promise<AudioStudioJob> {
  while (true) {
    await wait(2000, signal)
    const current = await getStudioJob(jobId)
    onProgress({
      done: current.progress.done,
      total: Math.max(1, current.progress.total),
      step: current.progress.done,
      stepMax: current.progress.total,
      stage: current.stage,
    })
    if (current.status === 'done') return current
    if (current.status === 'error' || current.status === 'cancelled') {
      throw new Error(current.error || '长音频合成失败')
    }
  }
}

export function longFormResultFromJob(
  current: AudioStudioJob,
  meta: { originalText?: string; workflowName: string },
): LongFormRenderResult {
  if (!current.audioFile) throw new Error('长音频合成完成但没有生成音频文件。')
  // Prefer the server-measured pace of the final master; old jobs fall back to
  // the weighted raw segment pace scaled by the atempo multiplier.
  const measured = current.segments.filter((s) => (s.durationSec ?? 0) > 0)
  const rawPace = measured.length
    ? measured.reduce((sum, s) => sum + (s.pace ?? 0), 0) / measured.length
    : 0
  const fallback = rawPace > 0 ? rawPace * (current.speed || 1) : 0
  const listenPace = typeof current.listenPace === 'number' && current.listenPace > 0
    ? current.listenPace : fallback
  const pace = listenPace > 0 ? Number(listenPace.toFixed(2)) : undefined
  return {
    ref: {
      filename: current.audioFile, subfolder: '', type: 'output',
      dataUrl: studioAudioUrl(current),
    },
    text: current.text,
    originalText: meta.originalText || undefined,
    voiceLabel: `${current.identity.title} · ${current.identity.engineLabel}${pace ? ` · ${pace.toFixed(1)} 字/秒` : ''}`,
    workflowName: meta.workflowName,
    audioFormat: current.outputFormat,
    pace,
  }
}

/** Render long narration on the local job engine. Polling-only abort keeps the server job alive. */
export async function generateLongFormStoryAudio(
  input: LongFormRenderInput,
): Promise<LongFormRenderResult | null> {
  let narration = input.text.trim()
  let originalText = ''
  if (input.language && input.language !== 'mandarin' && input.translate) {
    input.onPhase('translating')
    narration = await translateNarration(
      narration, input.language, input.translate.getProvider(), input.translate.model, input.signal,
    )
    originalText = input.text.trim()
  }
  input.onPhase('tts')
  input.onProgress({ done: 0, total: 1, stage: '正在锁定声音身份并分析段落…' })
  const identity = await identityFromStudioVoice(input.studioVoice, input.workflow, input.language)
  const job = await createStudioJob({
    identity, text: narration,
    llmModel: input.llm?.model,
    // Qwen3 Base cloning rejects `instruct`; only other engines use director cues.
    outputFormat: 'opus', chunkTarget: input.chunkTarget ?? 180,
    expressive: input.workflow.engine !== 'qwen3',
    targetPace: input.targetPace ?? 4, pauseStyle: input.pauseStyle ?? 'natural',
  })
  input.onJobCreated?.(job)
  const current = await watchLongFormStudioJob(job.id, input.signal, input.onProgress)
  return longFormResultFromJob(current, {
    originalText,
    workflowName: input.workflow.name,
  })
}
