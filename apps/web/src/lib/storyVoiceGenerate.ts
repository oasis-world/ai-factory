import type { LLMProvider } from '@llm'
import { extractAudios } from './comfyAudio'
import { runComfyJob } from './comfyJob'
import { readGraphSeed } from './comfyWorkflowLibrary'
import { compactAudioRef } from './storyAudioCompact'
import { concatAudioRefs, splitNarrationChunks } from './storyVoiceChunks'
import { buildStoryVoiceGraph } from './storyVoiceGraph'
import {
  saveVoiceJob, updateVoiceJobPrompt, type StoryVoiceJobRecord,
} from './storyVoiceJob'
import type { StoryVoiceSource } from './storyVoiceSource'
import { translateNarration } from './storyTranslate'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { StoryProgress } from './storyTypes'
import type { VoiceLanguage } from './voiceLanguages'

export interface StoryVoiceGenerateInput {
  pageUrl: string
  clientId: string
  workflowPath: string
  text: string
  source: StoryVoiceSource
  language?: VoiceLanguage
  compact?: boolean
  translate?: { getProvider: () => LLMProvider; model: string }
  signal: AbortSignal
  startedAt: number
  onPhase: (phase: 'translating' | 'tts') => void
  onProgress: (progress: StoryProgress) => void
  onPromptId: (promptId: string) => void
}

export interface StoryVoiceGenerateResult {
  ref: ComicAudioRef
  text: string
  originalText?: string
  voiceLabel: string
  workflowFile: string
  audioFormat?: string
}

/** Translate (when needed), submit one ComfyUI TTS job and compact its audio. */
export async function generateStoryVoice(
  input: StoryVoiceGenerateInput,
): Promise<StoryVoiceGenerateResult | null> {
  const original = input.text.trim()
  let narration = original
  if (input.language && input.language !== 'mandarin' && input.translate) {
    input.onPhase('translating')
    narration = await translateNarration(
      original, input.language, input.translate.getProvider(), input.translate.model, input.signal,
    )
    if (input.signal.aborted) return null
  }
  input.onPhase('tts')
  const chunks = splitNarrationChunks(narration)
  const chunkRefs: ComicAudioRef[] = []
  let voiceLabel = ''
  let workflowFile = ''
  let seedOverride: number | undefined
  for (let index = 0; index < chunks.length; index += 1) {
    const built = await buildStoryVoiceGraph({
      workflowPath: input.workflowPath,
      text: chunks[index],
      source: input.source,
      seedOverride,
    }, input.signal)
    if (index === 0) {
      voiceLabel = built.voiceLabel
      workflowFile = built.workflowFile
      seedOverride = readGraphSeed(built.graph)
    }
    const job: StoryVoiceJobRecord = {
      pageUrl: input.pageUrl,
      clientId: input.clientId,
      promptId: '',
      workflowName: workflowFile,
      text: narration,
      voiceLabel,
      language: input.language,
      originalText: narration === original ? '' : original,
      compact: !!input.compact,
      startedAt: input.startedAt,
    }
    saveVoiceJob(job)
    const audios = await runComfyJob({
      graph: built.graph,
      clientId: input.clientId,
      signal: input.signal,
      extract: extractAudios,
      timeoutMs: 10 * 60 * 1000,
      timeoutMessage: '等待 ComfyUI 生成配音超时（10 分钟）。',
      onSubmitted: (promptId) => {
        input.onPromptId(promptId)
        updateVoiceJobPrompt(job.clientId, promptId)
      },
      onProgress: (step, max) => input.onProgress({
        done: index, total: chunks.length, step, stepMax: max,
      }),
    })
    if (input.signal.aborted || !audios[0]) return null
    chunkRefs.push(audios[0])
  }
  let ref = await concatAudioRefs(chunkRefs, input.signal)
  if (!ref) return null
  input.onProgress({ done: chunks.length, total: chunks.length })
  let audioFormat: string | undefined
  if (input.compact) {
    try {
      const compacted = await compactAudioRef(ref, input.signal)
      if (compacted) { ref = compacted.ref; audioFormat = compacted.codec }
    } catch { /* keep the original ComfyUI audio if transcoding is unavailable */ }
  }
  return {
    ref,
    text: narration,
    originalText: narration === original ? undefined : original,
    voiceLabel,
    workflowFile,
    audioFormat,
  }
}
