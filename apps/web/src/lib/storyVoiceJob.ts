import type { ComicAudioRef } from './comicVoiceTypes'
import type { NarrationSegment } from './storyExpressiveCues'
import type { StoryVoiceSource } from './storyVoiceSource'
import { readJson, STORAGE_KEYS, storage, writeJson } from './storage'
import type { VoiceLanguage } from './voiceLanguages'

const MAX_AGE_MS = 30 * 60 * 1000

/** Persisted metadata for one in-flight TTS job (survives refresh and tab switches). */
export interface StoryVoiceJobRecord {
  pageUrl: string
  clientId: string
  promptId: string
  workflowName: string
  /** Full ComfyUI workflow path, used to rebuild segmented jobs after reload. */
  workflowPath?: string
  text: string
  voiceLabel: string
  language?: VoiceLanguage
  originalText?: string
  compact?: boolean
  startedAt: number
  expressive?: boolean
  phase?: 'preparing' | 'cues' | 'tts'
  source?: StoryVoiceSource
  cues?: NarrationSegment[]
  seed?: number
  segmentIndex?: number
  refs?: ComicAudioRef[]
  cueApplied?: boolean
}

export function loadVoiceJob(): StoryVoiceJobRecord | null {
  const raw = readJson<Partial<StoryVoiceJobRecord> | null>(STORAGE_KEYS.storyVoiceJob, null)
  if (!raw || typeof raw.clientId !== 'string' || typeof raw.startedAt !== 'number') return null
  if (Date.now() - raw.startedAt > MAX_AGE_MS) {
    storage.remove(STORAGE_KEYS.storyVoiceJob)
    return null
  }
  return {
    pageUrl: typeof raw.pageUrl === 'string' ? raw.pageUrl : '',
    clientId: raw.clientId,
    promptId: typeof raw.promptId === 'string' ? raw.promptId : '',
    workflowName: typeof raw.workflowName === 'string' ? raw.workflowName : '',
    workflowPath: typeof raw.workflowPath === 'string' ? raw.workflowPath : undefined,
    text: typeof raw.text === 'string' ? raw.text : '',
    voiceLabel: typeof raw.voiceLabel === 'string' ? raw.voiceLabel : '工作流默认声音',
    language: raw.language,
    originalText: typeof raw.originalText === 'string' ? raw.originalText : '',
    compact: !!raw.compact,
    startedAt: raw.startedAt,
    expressive: !!raw.expressive,
    phase: raw.phase,
    source: raw.source,
    cues: Array.isArray(raw.cues) ? raw.cues : undefined,
    seed: typeof raw.seed === 'number' ? raw.seed : undefined,
    segmentIndex: typeof raw.segmentIndex === 'number' ? raw.segmentIndex : undefined,
    refs: Array.isArray(raw.refs) ? raw.refs : undefined,
    cueApplied: !!raw.cueApplied,
  }
}

export function saveVoiceJob(job: StoryVoiceJobRecord): void {
  writeJson(STORAGE_KEYS.storyVoiceJob, job)
}

/** Starting record persisted before LLM/translation so early navigation stays resumable. */
export function initialExpressiveJob(input: {
  pageUrl: string
  clientId: string
  workflowPath: string
  text: string
  language?: VoiceLanguage
  compact?: boolean
  startedAt: number
  source: StoryVoiceSource
}): StoryVoiceJobRecord {
  return {
    pageUrl: input.pageUrl,
    clientId: input.clientId,
    promptId: '',
    workflowName: input.workflowPath.split('/').pop() ?? input.workflowPath,
    workflowPath: input.workflowPath,
    text: input.text,
    voiceLabel: '准备情感朗读',
    language: input.language,
    originalText: '',
    compact: !!input.compact,
    startedAt: input.startedAt,
    expressive: true,
    phase: 'preparing',
    source: input.source,
    segmentIndex: 0,
    refs: [],
  }
}

export function updateVoiceJobState(clientId: string, patch: Partial<StoryVoiceJobRecord>): void {
  const job = loadVoiceJob()
  if (!job || job.clientId !== clientId) return
  saveVoiceJob({ ...job, ...patch })
}

export function updateVoiceJobPrompt(clientId: string, promptId: string): void {
  updateVoiceJobState(clientId, { promptId })
}

export function clearVoiceJob(clientId?: string): void {
  if (clientId) {
    const job = loadVoiceJob()
    if (job && job.clientId !== clientId) return
  }
  storage.remove(STORAGE_KEYS.storyVoiceJob)
}
