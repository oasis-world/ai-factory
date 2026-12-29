import { audioUrl } from './comfyAudio'
import { uploadMediaFile } from './comfyMux'
import type { ComicAudioRef } from './comicVoiceTypes'
import {
  buildWav16, decodeAudio, encodeMp3, encodeOggOpus, resampleMono,
} from './storyAudioCompress'

const JOIN_RATE = 48000
const GAP_SEC = 0.1 // short natural breath between sentences
const FADE_SAMPLES = 240 // ~5 ms ramp, avoids clicks at clip boundaries

function fadeEdges(samples: Float32Array): void {
  const count = Math.min(FADE_SAMPLES, Math.floor(samples.length / 4))
  for (let i = 0; i < count; i += 1) {
    const gain = i / count
    samples[i] *= gain
    samples[samples.length - 1 - i] *= gain
  }
}

/** Stitch segment TTS clips into one continuous, compact narration audio file. */
export async function joinAudioRefs(
  refs: ComicAudioRef[], signal?: AbortSignal,
): Promise<ComicAudioRef> {
  if (!refs.length) throw new Error('没有可拼接的配音分段。')
  if (refs.length === 1) return refs[0]
  const parts: Float32Array[] = []
  for (const ref of refs) {
    const response = await fetch(audioUrl(ref), { signal })
    if (!response.ok) throw new Error('读取分段配音音频失败，请确认 ComfyUI 仍在运行。')
    const decoded = await decodeAudio(await response.arrayBuffer())
    if (signal?.aborted) throw new Error('已取消合成。')
    // OfflineAudioContext downmixes to mono while resampling to JOIN_RATE.
    const { samples } = await resampleMono(decoded, JOIN_RATE)
    fadeEdges(samples)
    parts.push(samples)
  }
  const gap = Math.round(GAP_SEC * JOIN_RATE)
  const length = parts.reduce((sum, part) => sum + part.length, 0) + gap * (parts.length - 1)
  const joined = new Float32Array(length)
  let offset = 0
  for (const part of parts) {
    joined.set(part, offset)
    offset += part.length + gap
  }
  const Ctx = window.AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) throw new Error('浏览器不支持音频拼接。')
  const context = new Ctx()
  const buffer = context.createBuffer(1, joined.length, JOIN_RATE)
  buffer.copyToChannel(joined, 0)
  void context.close().catch(() => { /* best effort */ })

  const opus = await encodeOggOpus(buffer)
  const mp3 = opus ? null : await encodeMp3(buffer)
  const blob = opus ?? mp3 ?? buildWav16(joined, JOIN_RATE)
  const ext = opus ? 'opus' : mp3 ? 'mp3' : 'wav'
  const stored = await uploadMediaFile(blob, `story-expressive-${Date.now()}.${ext}`, signal)
  const pieces = stored.split('/')
  return { filename: pieces.pop() || stored, subfolder: pieces.join('/'), type: 'input' }
}
