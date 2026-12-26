import { audioUrl } from './comfyAudio'
import { uploadMediaFile } from './comfyMux'
import type { ComicAudioRef } from './comicVoiceTypes'
import { buildWav16 } from './storyAudioCompress'

const MAX_CHARS = 180
const MIN_LAST_CHARS = 45

/** Split long narration at sentence boundaries so TTS keeps the reference voice & pace. */
export function splitNarrationChunks(text: string, maxChars = MAX_CHARS): string[] {
  const clean = text.trim()
  if (clean.length <= maxChars) return [clean]
  const sentences = clean.match(/[^。！？!?；;\n]+[。！？!?；;\n]?/g) ?? [clean]
  const chunks: string[] = []
  let current = ''
  for (const raw of sentences) {
    const part = raw.trim()
    if (!part) continue
    if (part.length > maxChars) {
      if (current) { chunks.push(current); current = '' }
      for (let i = 0; i < part.length; i += maxChars) chunks.push(part.slice(i, i + maxChars))
      continue
    }
    if (current && current.length + part.length > maxChars) { chunks.push(current); current = part }
    else current += part
  }
  if (current) chunks.push(current)
  if (chunks.length > 1 && chunks[chunks.length - 1].length < MIN_LAST_CHARS) {
    chunks[chunks.length - 2] += chunks.pop() ?? ''
  }
  return chunks
}

async function decodeBlob(blob: Blob): Promise<AudioBuffer> {
  const Ctx = window.AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) throw new Error('浏览器不支持音频解码。')
  const context = new Ctx()
  try { return await context.decodeAudioData(await blob.arrayBuffer()) }
  finally { void context.close().catch(() => { /* best effort */ }) }
}

function monoOf(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0)
  const out = new Float32Array(buffer.length)
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < out.length; i += 1) out[i] += data[i] / buffer.numberOfChannels
  }
  return out
}

async function resampleTo(samples: Float32Array, fromRate: number, toRate: number): Promise<Float32Array> {
  if (fromRate === toRate) return samples
  const offline = new OfflineAudioContext(1, Math.ceil((samples.length / fromRate) * toRate), toRate)
  const buffer = offline.createBuffer(1, samples.length, fromRate)
  buffer.copyToChannel(new Float32Array(samples), 0)
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.connect(offline.destination)
  source.start(0)
  return (await offline.startRendering()).getChannelData(0)
}

/** Join per-chunk TTS clips into one WAV in ComfyUI input (keeps pace uniform). */
export async function concatAudioRefs(
  refs: ComicAudioRef[], signal?: AbortSignal,
): Promise<ComicAudioRef | null> {
  if (!refs.length) return null
  if (refs.length === 1) return refs[0]
  const decoded: AudioBuffer[] = []
  for (const ref of refs) {
    if (signal?.aborted) throw new Error('已取消。')
    const response = await fetch(audioUrl(ref), { signal })
    if (!response.ok) throw new Error('读取分段配音失败，请确认 ComfyUI 仍在运行。')
    decoded.push(await decodeBlob(await response.blob()))
  }
  const rate = decoded[0].sampleRate
  const parts = await Promise.all(decoded.map((item) => resampleTo(monoOf(item), item.sampleRate, rate)))
  const merged = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) { merged.set(part, offset); offset += part.length }
  const stored = await uploadMediaFile(buildWav16(merged, rate), `story-voice-full-${Date.now()}.wav`, signal)
  const segments = stored.split('/')
  return { filename: segments.pop() || stored, subfolder: segments.join('/'), type: 'input' }
}
