import { qwenSpeakerOf } from './comicVoiceTypes'
import type { StoryVoiceJobRecord } from './storyVoiceJob'

export interface QueueEntry {
  promptId: string
  clientId: string
  prompt: unknown
  running: boolean
}

interface PromptNode {
  class_type?: string
  inputs?: Record<string, unknown>
}

const VOICE_CLIENT_PREFIX = 'ai-factory-story-voice-'

/** Read ComfyUI's running + pending queue (null when unreachable). */
export async function fetchQueue(signal?: AbortSignal): Promise<QueueEntry[] | null> {
  try {
    const response = await fetch('/comfy/queue', { signal })
    if (!response.ok) return null
    const data = await response.json() as { queue_running?: unknown[][]; queue_pending?: unknown[][] }
    const read = (list: unknown[][] | undefined, running: boolean): QueueEntry[] => {
      if (!Array.isArray(list)) return []
      const entries: QueueEntry[] = []
      for (const item of list) {
        if (!Array.isArray(item) || typeof item[1] !== 'string') continue
        const extra = item[3] as { client_id?: unknown } | undefined
        entries.push({
          promptId: item[1],
          clientId: typeof extra?.client_id === 'string' ? extra.client_id : '',
          prompt: item[2],
          running,
        })
      }
      return entries
    }
    return [...read(data.queue_running, true), ...read(data.queue_pending, false)]
  } catch {
    return null
  }
}

function parsePromptText(prompt: unknown): { text: string; speaker: string; classType: string } | null {
  if (!prompt || typeof prompt !== 'object') return null
  let fallback: { text: string; speaker: string; classType: string } | null = null
  for (const node of Object.values(prompt as Record<string, PromptNode>)) {
    const inputs = node?.inputs
    if (!inputs || typeof inputs.text !== 'string') continue
    const info = {
      text: inputs.text,
      speaker: typeof inputs.speaker === 'string' ? inputs.speaker : '',
      classType: node.class_type ?? '',
    }
    if (/tts/i.test(info.classType)) return info
    if (!fallback) fallback = info
  }
  return fallback
}

/** Recover a running voice job from ComfyUI's queue (e.g. after a page refresh). */
export async function recoverVoiceJobFromQueue(
  pageUrl: string,
  narration: string,
  signal?: AbortSignal,
): Promise<StoryVoiceJobRecord | null> {
  const entries = await fetchQueue(signal)
  if (!entries?.length) return null
  const wanted = narration.trim()
  for (const entry of entries) {
    if (!entry.clientId.startsWith(VOICE_CLIENT_PREFIX)) continue
    const info = parsePromptText(entry.prompt)
    if (!info?.text.trim()) continue
    if (wanted && info.text.trim() !== wanted) continue
    const speaker = info.speaker ? (qwenSpeakerOf(info.speaker)?.label ?? info.speaker) : ''
    return {
      pageUrl,
      clientId: entry.clientId,
      promptId: entry.promptId,
      workflowName: 'ComfyUI TTS',
      text: info.text,
      voiceLabel: speaker || '恢复的配音任务',
      startedAt: Date.now(),
    }
  }
  return null
}
