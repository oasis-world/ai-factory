/** Story Studio long-form engine: fixed Voice Identity → segments → ffmpeg master. */

import type { LLMProvider } from '@llm'
import { cancelStudioJob, createStudioJob, getStudioJob, studioAudioUrl } from './audioStudioApi'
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
  signal: AbortSignal
  onPhase: (phase: 'translating' | 'cues' | 'tts') => void
  onProgress: (progress: StoryProgress) => void
}

export interface LongFormRenderResult {
  ref: ComicAudioRef
  text: string
  originalText?: string
  voiceLabel: string
  workflowName: string
  audioFormat: string
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error('已取消'))
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve() }, ms)
    const onAbort = () => { clearTimeout(timer); reject(new Error('已取消')) }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** Render long narration on the local job engine, cancelling on abort. */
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
    outputFormat: 'mp3', chunkTarget: input.chunkTarget ?? 180, expressive: true,
  })
  input.signal.addEventListener('abort', () => {
    void cancelStudioJob(job.id).catch(() => { /* best effort */ })
  }, { once: true })
  let current
  while (true) {
    await wait(2000, input.signal)
    current = await getStudioJob(job.id)
    input.onProgress({
      done: current.progress.done,
      total: Math.max(1, current.progress.total),
      step: current.progress.done,
      stepMax: current.progress.total,
      stage: current.stage,
    })
    if (current.status === 'done') break
    if (current.status === 'error' || current.status === 'cancelled') {
      throw new Error(current.error || '长音频合成失败')
    }
  }
  if (!current.audioFile) throw new Error('长音频合成完成但没有生成音频文件。')
  return {
    ref: {
      filename: current.audioFile, subfolder: '', type: 'output',
      dataUrl: studioAudioUrl(current),
    },
    text: narration,
    originalText: originalText || undefined,
    voiceLabel: `${identity.title} · ${input.workflow.engineLabel}`,
    workflowName: input.workflow.name,
    audioFormat: current.outputFormat,
  }
}
