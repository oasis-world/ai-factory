import { readJson, STORAGE_KEYS, storage, writeJson } from './storage'
import type { VoiceLanguage } from './voiceLanguages'

const MAX_AGE_MS = 30 * 60 * 1000

/** Persisted metadata for one in-flight 04-card TTS job (survives refresh). */
export interface StoryVoiceJobRecord {
  pageUrl: string
  clientId: string
  promptId: string
  workflowName: string
  text: string
  voiceLabel: string
  language?: VoiceLanguage
  originalText?: string
  compact?: boolean
  startedAt: number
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
    text: typeof raw.text === 'string' ? raw.text : '',
    voiceLabel: typeof raw.voiceLabel === 'string' ? raw.voiceLabel : '工作流默认声音',
    language: raw.language,
    originalText: typeof raw.originalText === 'string' ? raw.originalText : '',
    compact: !!raw.compact,
    startedAt: raw.startedAt,
  }
}

export function saveVoiceJob(job: StoryVoiceJobRecord): void {
  writeJson(STORAGE_KEYS.storyVoiceJob, job)
}

export function updateVoiceJobPrompt(clientId: string, promptId: string): void {
  const job = loadVoiceJob()
  if (!job || job.clientId !== clientId || job.promptId === promptId) return
  saveVoiceJob({ ...job, promptId })
}

export function clearVoiceJob(clientId?: string): void {
  if (clientId) {
    const job = loadVoiceJob()
    if (job && job.clientId !== clientId) return
  }
  storage.remove(STORAGE_KEYS.storyVoiceJob)
}
