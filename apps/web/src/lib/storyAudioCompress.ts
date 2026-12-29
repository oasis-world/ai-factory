import { Mp3Encoder } from '@breezystack/lamejs'
import opus from '@audio/encode-opus'
import { audioUrl } from './comfyAudio'
import type { ComicAudioRef } from './comicVoiceTypes'

export interface CompressedAudio {
  blob: Blob
  dataUrl: string
  filename: string
  ext: string
  mime: string
  bytes: number
  originalBytes: number
  codec: string
}

const MP3_SAMPLE_RATES = [48000, 44100, 32000, 24000, 22050, 16000]

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('音频读取失败。'))
    reader.readAsDataURL(blob)
  })
}

export async function decodeAudio(buffer: ArrayBuffer): Promise<AudioBuffer> {
  const Ctx = window.AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) throw new Error('浏览器不支持音频解码。')
  const context = new Ctx()
  try { return await context.decodeAudioData(buffer.slice(0)) }
  finally { void context.close().catch(() => { /* best effort */ }) }
}

export async function resampleMono(
  buffer: AudioBuffer, targetRate: number,
): Promise<{ samples: Float32Array; sampleRate: number }> {
  if (buffer.sampleRate === targetRate && buffer.numberOfChannels === 1) {
    return { samples: buffer.getChannelData(0), sampleRate: targetRate }
  }
  const offline = new OfflineAudioContext(1, Math.ceil(buffer.duration * targetRate), targetRate)
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.connect(offline.destination)
  source.start(0)
  const rendered = await offline.startRendering()
  return { samples: rendered.getChannelData(0), sampleRate: targetRate }
}

function toInt16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length)
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i]))
    out[i] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7FFF)
  }
  return out
}

/** Pure-JS MP3 encoding: consistent across browsers, no ADTS/WebCodecs codec quirks. */
export async function encodeMp3(buffer: AudioBuffer, kbps = 96): Promise<Blob | null> {
  const rate = MP3_SAMPLE_RATES.find((value) => value <= buffer.sampleRate) ?? 16000
  try {
    const { samples, sampleRate } = await resampleMono(buffer, rate)
    const encoder = new Mp3Encoder(1, sampleRate, kbps)
    const chunks: Uint8Array[] = []
    const BLOCK = 1152 * 8
    for (let offset = 0; offset < samples.length; offset += BLOCK) {
      const pcm = toInt16(samples.subarray(offset, Math.min(offset + BLOCK, samples.length)))
      const encoded = encoder.encodeBuffer(pcm)
      if (encoded.length) chunks.push(new Uint8Array(encoded))
      if ((offset / BLOCK) % 16 === 0) await Promise.resolve()
    }
    const tail = encoder.flush()
    if (tail.length) chunks.push(new Uint8Array(tail))
    return chunks.length ? new Blob(chunks as BlobPart[], { type: 'audio/mpeg' }) : null
  } catch {
    return null
  }
}

/** Clean 16-bit PCM WAV fallback (no 8-bit quantisation hiss). */
export function buildWav16(samples: Float32Array, sampleRate: number): Blob {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i)
  }
  write(0, 'RIFF'); write(8, 'WAVE'); write(12, 'fmt '); write(36, 'data')
  view.setUint32(4, 36 + samples.length * 2, true); view.setUint32(16, 16, true)
  view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true); view.setUint16(34, 16, true)
  view.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7FFF), true)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

/** Encode mono PCM to Ogg Opus (48 kbps): ~0.36 MB/min, clear speech on iOS 18.4+. */
export async function encodeOggOpus(buffer: AudioBuffer, kbps = 48): Promise<Blob | null> {
  try {
    const { samples, sampleRate } = await resampleMono(buffer, 48000)
    const encoder = await opus({ sampleRate, channels: 1, bitrate: kbps, application: 'audio' })
    const head = encoder.encode([samples])
    const tail = encoder.flush()
    encoder.free()
    const chunks = [head, tail].filter((part) => part.length)
    return chunks.length ? new Blob(chunks as BlobPart[], { type: 'audio/ogg' }) : null
  } catch { return null }
}

/** Compress TTS narration to Ogg Opus (48 kbps), falling back to MP3 / 16-bit WAV. */
export async function compressStoryAudio(
  ref: ComicAudioRef, signal?: AbortSignal,
): Promise<CompressedAudio> {
  const response = await fetch(audioUrl(ref), { signal })
  if (!response.ok) throw new Error('读取配音音频失败，请确认 ComfyUI 仍在运行。')
  const original = await response.blob()
  const decoded = await decodeAudio(await original.arrayBuffer())
  if (signal?.aborted) throw new Error('已取消导出。')
  const base = ref.filename.replace(/\.[^.]+$/, '') || 'narration'
  const opusBlob = await encodeOggOpus(decoded)
  if (opusBlob && opusBlob.size < original.size) {
    return {
      blob: opusBlob,
      dataUrl: await readAsDataUrl(opusBlob),
      filename: `${base}.opus`,
      ext: 'opus',
      mime: 'audio/ogg',
      bytes: opusBlob.size,
      originalBytes: original.size,
      codec: 'Opus 48 kbps',
    }
  }
  const mp3 = await encodeMp3(decoded)
  if (mp3 && mp3.size < original.size) {
    return {
      blob: mp3,
      dataUrl: await readAsDataUrl(mp3),
      filename: `${base}.mp3`,
      ext: 'mp3',
      mime: 'audio/mpeg',
      bytes: mp3.size,
      originalBytes: original.size,
      codec: 'MP3 96 kbps',
    }
  }
  const mono = await resampleMono(decoded, 16000)
  const wav = buildWav16(mono.samples, mono.sampleRate)
  return {
    blob: wav,
    dataUrl: await readAsDataUrl(wav),
    filename: `${base}.wav`,
    ext: 'wav',
    mime: 'audio/wav',
    bytes: wav.size,
    originalBytes: original.size,
    codec: 'WAV 16-bit 16 kHz',
  }
}
