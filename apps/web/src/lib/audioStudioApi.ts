/** Client for the local `/api/audio-studio` long-form TTS engine. */

import type { AudioStudioJob, VoiceIdentity } from './audioStudioTypes'

const BASE = '/api/audio-studio'

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, init)
  const data = await res.json().catch(() => ({})) as T & { error?: string }
  if (!res.ok) throw new Error(data.error || `长音频服务返回 ${res.status}`)
  return data
}

export async function getStudioJob(id: string): Promise<AudioStudioJob> {
  const data = await json<{ job: AudioStudioJob }>(`/jobs/${encodeURIComponent(id)}`)
  return data.job
}

export async function createStudioJob(body: {
  identity: VoiceIdentity
  text: string
  llmModel?: string
  outputFormat?: 'wav' | 'mp3' | 'm4a' | 'opus'
  chunkTarget?: number
  expressive?: boolean
  speed?: number
  targetPace?: number
  pauseStyle?: 'natural' | 'calm' | 'brisk'
}): Promise<AudioStudioJob> {
  const data = await json<{ job: AudioStudioJob }>('/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return data.job
}

export async function cancelStudioJob(id: string): Promise<void> {
  await json(`/jobs/${encodeURIComponent(id)}/cancel`, { method: 'POST' })
}

/** Upload a 5–10 s reference clip for Pokka voice cloning; returns its content key. */
export async function uploadPokkaVoice(blob: Blob, ext: string): Promise<string> {
  const cleanExt = ext.toLowerCase().replace(/[^a-z0-9]/g, '') || 'wav'
  const res = await fetch(`${BASE}/pokka/voices?ext=${encodeURIComponent(cleanExt)}`, {
    method: 'POST', headers: { 'Content-Type': blob.type || 'application/octet-stream' }, body: blob,
  })
  const data = await res.json().catch(() => ({})) as { key?: string; error?: string }
  if (!res.ok || !data.key) throw new Error(data.error || `上传参考音频失败（${res.status}）`)
  return data.key
}

export function studioAudioUrl(job: AudioStudioJob): string {
  return `${BASE}/jobs/${encodeURIComponent(job.id)}/audio`
}
