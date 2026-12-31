/** Serializable payload + clip builder for resumable Story voice jobs. */

import type { LongFormRenderResult } from './storyLongFormRender'
import type {
  StoryAudioClip, StoryNarrationOptions,
} from './storyTypes'
import type { StudioVoice } from './voiceStudio'
import type { VoiceLanguage } from './voiceLanguages'

export interface VoiceJobPayload {
  text: string
  studioVoice: StudioVoice
  longFormWorkflowPath?: string
  language?: VoiceLanguage
  chunkTarget?: number
  targetPace?: number
  pauseStyle?: 'natural' | 'calm' | 'brisk'
  narrationOptions?: StoryNarrationOptions
  workflowName: string
}

export function voiceClipFromResult(
  rendered: LongFormRenderResult,
  payload: VoiceJobPayload,
  startedAt: number,
): StoryAudioClip {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ref: rendered.ref,
    text: rendered.text,
    originalText: rendered.originalText,
    voiceLabel: rendered.voiceLabel,
    workflowName: rendered.workflowName,
    language: payload.language,
    audioFormat: rendered.audioFormat,
    pace: rendered.pace,
    narrationOptions: payload.narrationOptions,
    createdAt: Date.now(),
    durationMs: Date.now() - startedAt,
  }
}
