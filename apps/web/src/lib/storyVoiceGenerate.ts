import type { LLMProvider } from '@llm'
import { extractAudios } from './comfyAudio'
import { runComfyJob } from './comfyJob'
import { joinAudioRefs } from './storyAudioJoin'
import { compactAudioRef } from './storyAudioCompact'
import {
  annotateNarrationSegments, heuristicCue, splitNarrationSegments,
} from './storyExpressiveCues'
import { buildStoryVoiceGraph } from './storyVoiceGraph'
import {
  clearVoiceJob, initialExpressiveJob, saveVoiceJob, updateVoiceJobPrompt, updateVoiceJobState,
  type StoryVoiceJobRecord,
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
  /** Render long narration sentence by sentence with emotion-aware delivery cues. */
  expressive?: boolean
  llm?: { getProvider: () => LLMProvider; model: string }
  translate?: { getProvider: () => LLMProvider; model: string }
  signal: AbortSignal
  startedAt: number
  onPhase: (phase: 'translating' | 'tts' | 'cues') => void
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

async function renderSegment(
  input: StoryVoiceGenerateInput,
  args: {
    text: string; original: string; cue?: string; seed?: number
    done: number; total: number; recordJob?: boolean
  },
): Promise<{ ref: ComicAudioRef; voiceLabel: string; workflowFile: string; cueApplied: boolean } | null> {
  const { graph, voiceLabel, workflowFile, cueApplied } = await buildStoryVoiceGraph({
    workflowPath: input.workflowPath,
    text: args.text,
    source: input.source,
    cue: args.cue,
    seed: args.seed,
  }, input.signal)
  if (args.recordJob) {
    const record: StoryVoiceJobRecord = {
      pageUrl: input.pageUrl,
      clientId: input.clientId,
      promptId: '',
      workflowName: workflowFile,
      text: args.text,
      voiceLabel,
      language: input.language,
      originalText: args.text === args.original ? '' : args.original,
      compact: !!input.compact,
      startedAt: input.startedAt,
    }
    saveVoiceJob(record)
  }
  const audios = await runComfyJob({
    graph,
    clientId: input.clientId,
    signal: input.signal,
    extract: extractAudios,
    timeoutMs: 10 * 60 * 1000,
    timeoutMessage: '等待 ComfyUI 生成配音超时（10 分钟）。',
    cancelOnAbort: false,
    onSubmitted: (promptId) => {
      input.onPromptId(promptId)
      if (args.recordJob) updateVoiceJobPrompt(input.clientId, promptId)
    },
    onProgress: (step, max) => input.onProgress({
      done: args.done, total: args.total, step, stepMax: max,
    }),
  })
  if (input.signal.aborted || !audios[0]) return null
  return { ref: audios[0], voiceLabel, workflowFile, cueApplied }
}

async function compactResult(
  ref: ComicAudioRef, signal: AbortSignal,
): Promise<{ ref: ComicAudioRef; audioFormat?: string }> {
  try {
    const compacted = await compactAudioRef(ref, signal)
    if (compacted) return { ref: compacted.ref, audioFormat: compacted.codec }
  } catch { /* keep the original ComfyUI audio if transcoding is unavailable */ }
  return { ref }
}

/** Translate when needed, then render either one job or expressive segmented TTS. */
export async function generateStoryVoice(
  input: StoryVoiceGenerateInput,
): Promise<StoryVoiceGenerateResult | null> {
  const original = input.text.trim()
  // Persist the job before LLM/translation work so leaving early stays resumable.
  const expressive = !!input.expressive && original.length > 180
  if (expressive) saveVoiceJob(initialExpressiveJob(input))
  let narration = original
  if (input.language && input.language !== 'mandarin' && input.translate) {
    input.onPhase('translating')
    narration = await translateNarration(
      original, input.language, input.translate.getProvider(), input.translate.model, input.signal,
    )
    if (input.signal.aborted) return null
  }
  input.onPhase('tts')
  if (expressive) {
    input.onPhase('cues')
    const chunks = splitNarrationSegments(narration)
    const segments = input.llm
      ? await annotateNarrationSegments(
        chunks, input.llm.getProvider(), input.llm.model, input.signal,
      )
      : chunks.map((text) => ({ text, cue: heuristicCue(text) }))
    if (input.signal.aborted) return null
    input.onPhase('tts')
    const seed = Math.floor(Math.random() * 1_000_000_000)
    updateVoiceJobState(input.clientId, {
      phase: 'tts', text: narration,
      originalText: narration === original ? '' : original,
      cues: segments, seed,
    })
    const refs: ComicAudioRef[] = []
    let voiceLabel = ''
    let workflowFile = ''
    let cueApplied = false
    for (let i = 0; i < segments.length; i += 1) {
      const segment = segments[i]
      const rendered = await renderSegment(input, {
        text: segment.text, original, cue: segment.cue, seed,
        done: i, total: segments.length, recordJob: false,
      })
      if (!rendered) return null
      refs.push(rendered.ref)
      voiceLabel = rendered.voiceLabel
      workflowFile = rendered.workflowFile
      cueApplied = cueApplied || rendered.cueApplied
      updateVoiceJobState(input.clientId, {
        segmentIndex: i + 1, refs: [...refs], promptId: '',
        voiceLabel, workflowName: workflowFile, cueApplied,
      })
    }
    const joined = await joinAudioRefs(refs, input.signal)
    const compacted = input.compact ? await compactResult(joined, input.signal) : { ref: joined }
    clearVoiceJob(input.clientId)
    return {
      ref: compacted.ref,
      text: narration,
      originalText: narration === original ? undefined : original,
      voiceLabel: cueApplied ? `${voiceLabel} · 情感朗读` : voiceLabel,
      workflowFile,
      audioFormat: compacted.audioFormat,
    }
  }
  const rendered = await renderSegment(input, {
    text: narration, original, done: 0, total: 1, recordJob: true,
  })
  if (!rendered) return null
  const compacted = input.compact ? await compactResult(rendered.ref, input.signal) : { ref: rendered.ref }
  return {
    ref: compacted.ref,
    text: narration,
    originalText: narration === original ? undefined : original,
    voiceLabel: rendered.voiceLabel,
    workflowFile: rendered.workflowFile,
    audioFormat: compacted.audioFormat,
  }
}
