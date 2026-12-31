/** Long-form anchor ("定妆音"): one approved article-prose take reused as fixed reference. */

import { createStudioJob, getStudioJob, studioAudioUrl } from './audioStudioApi'
import { FULL_NARRATION_CHUNK } from './audioStudioTypes'
import type { AudioStudioJob } from './audioStudioTypes'
import { uploadMediaFile } from './comfyMux'
import { putStudioVoice } from './studioVoiceIdb'
import { identityFromStudioVoice } from './storyVoiceIdentity'
import { SAMPLE_TEXTS_BY_LANGUAGE, voiceLanguageOf } from './voiceLanguages'
import type { StudioVoice, StudioWorkflow } from './voiceStudio'

const ACTIVE: AudioStudioJob['status'][] = ['queued', 'planning', 'synthesizing', 'postprocessing']
const POLL_MS = 1500
const TIMEOUT_MS = 5 * 60 * 1000

/** The article-prose audition sample (first entry) in this voice's language. */
export function anchorTextFor(voice: StudioVoice): string {
  const samples = SAMPLE_TEXTS_BY_LANGUAGE[voiceLanguageOf(voice.language)]
  return samples[0].text
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForAnchorJob(id: string): Promise<AudioStudioJob> {
  const deadline = Date.now() + TIMEOUT_MS
  while (Date.now() < deadline) {
    const current = await getStudioJob(id)
    if (!ACTIVE.includes(current.status)) return current
    await wait(POLL_MS)
  }
  throw new Error('定妆音生成超时，请稍后重试。')
}

/**
 * Synthesize one article-prose anchor take with the selected long-form engine,
 * upload it into ComfyUI's input folder and persist it on the voice record.
 */
export async function ensureVoiceAnchor(
  voice: StudioVoice, workflow: StudioWorkflow,
): Promise<StudioVoice> {
  const text = anchorTextFor(voice)
  // Always derive a (re)generated anchor from the base reference, never from a
  // previous anchor take, so repeated generations do not drift.
  const identity = await identityFromStudioVoice({ ...voice, anchorRef: undefined, anchorText: undefined }, workflow)
  const job = await createStudioJob({
    identity, text, outputFormat: 'wav',
    chunkTarget: FULL_NARRATION_CHUNK, speed: 1, expressive: false,
  })
  const current = await waitForAnchorJob(job.id)
  if (current.status !== 'done' || !current.audioFile) {
    throw new Error(current.error || '定妆音生成失败')
  }
  const response = await fetch(studioAudioUrl(current))
  if (!response.ok) throw new Error('读取定妆音音频失败。')
  const uploaded = await uploadMediaFile(await response.blob(), `ai-factory-anchor-${Date.now()}.wav`)
  const parts = uploaded.split('/')
  const filename = parts.pop() || uploaded
  const next: StudioVoice = {
    ...voice,
    anchorRef: { filename, subfolder: parts.join('/'), type: 'input' },
    anchorText: text,
    anchorEngine: workflow.engineLabel,
    anchorCreatedAt: Date.now(),
  }
  await putStudioVoice(next)
  return next
}
