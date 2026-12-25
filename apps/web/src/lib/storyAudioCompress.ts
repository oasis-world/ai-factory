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

const AAC_SAMPLE_RATES = [
  96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050,
  16000, 12000, 11025, 8000, 7350,
]

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('音频读取失败。'))
    reader.readAsDataURL(blob)
  })
}

async function decodeAudio(buffer: ArrayBuffer): Promise<AudioBuffer> {
  const Ctx = window.AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) throw new Error('浏览器不支持音频解码。')
  const context = new Ctx()
  try { return await context.decodeAudioData(buffer.slice(0)) }
  finally { void context.close().catch(() => { /* best effort */ }) }
}

async function resampleMono(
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

/** Prepend a 7-byte ADTS header to each AAC-LC frame (playable as audio/aac). */
function adtsHeader(frameLength: number, sampleRate: number): Uint8Array | null {
  const srIndex = AAC_SAMPLE_RATES.indexOf(sampleRate)
  if (srIndex < 0 || frameLength + 7 > 0x1FFF) return null
  const header = new Uint8Array(7)
  header[0] = 0xFF
  header[1] = 0xF1
  header[2] = 0x40 | (srIndex << 2) // AAC-LC, mono (channel config 1)
  header[3] = 0x40 | ((frameLength >> 11) & 0x03)
  header[4] = (frameLength >> 3) & 0xFF
  header[5] = ((frameLength & 0x07) << 5) | 0x1F
  header[6] = 0xFC
  return header
}

interface EncodedChunkLike {
  byteLength: number
  copyTo(dest: Uint8Array): void
}
interface EncoderLike {
  configure(config: unknown): void
  encode(data: unknown): void
  flush(): Promise<void>
  close(): void
}
interface EncoderCtor {
  isConfigSupported(config: unknown): Promise<{ supported: boolean }>
  new (output: (chunk: EncodedChunkLike) => void, error: (error: Error) => void): EncoderLike
}
interface AudioDataCtor {
  new (init: {
    format: string
    sampleRate: number
    numberOfFrames: number
    numberOfChannels: number
    timestamp: number
    data: Float32Array
  }): unknown & { close(): void }
}

/** Try hardware/OS AAC-LC encoding via WebCodecs; returns ADTS audio/aac bytes. */
async function encodeAacAdts(
  buffer: AudioBuffer, bitrate = 64000,
): Promise<Blob | null> {
  const Encoder = (globalThis as unknown as { AudioEncoder?: EncoderCtor }).AudioEncoder
  const Data = (globalThis as unknown as { AudioData?: AudioDataCtor }).AudioData
  if (!Encoder || !Data) return null
  const targetRate = [24000, 22050, 16000, 12000]
    .find((rate) => rate <= buffer.sampleRate) ?? buffer.sampleRate
  if (!AAC_SAMPLE_RATES.includes(targetRate)) return null
  const config = { codec: 'mp4a.40.2', sampleRate: targetRate, numberOfChannels: 1, bitrate }
  try {
    if (!(await Encoder.isConfigSupported(config)).supported) return null
    const { samples, sampleRate } = await resampleMono(buffer, targetRate)
    const frames: Uint8Array[] = []
    let failed = false
    const encoder = new Encoder(
      (chunk) => {
        const payload = new Uint8Array(chunk.byteLength)
        chunk.copyTo(payload)
        const header = adtsHeader(payload.byteLength, sampleRate)
        if (header) frames.push(header, payload)
        else failed = true
      },
      () => { failed = true },
    )
    encoder.configure(config)
    const FRAME = 1024
    for (let offset = 0; offset < samples.length; offset += FRAME) {
      if (failed) break
      const slice = samples.slice(offset, Math.min(offset + FRAME, samples.length))
      const audioData = new Data({
        format: 'f32-planar',
        sampleRate,
        numberOfFrames: slice.length,
        numberOfChannels: 1,
        timestamp: Math.round(offset / sampleRate * 1e6),
        data: slice,
      })
      encoder.encode(audioData)
      audioData.close()
    }
    await encoder.flush()
    encoder.close()
    if (failed || !frames.length) return null
    return new Blob(frames as BlobPart[], { type: 'audio/aac' })
  } catch {
    return null
  }
}

/** Universal fallback: 16 kHz mono 8-bit unsigned PCM WAV (half of 16-bit). */
function buildWav8(samples: Float32Array, sampleRate: number): Blob {
  const bytes = new Uint8Array(44 + samples.length)
  const view = new DataView(bytes.buffer)
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i)
  }
  write(0, 'RIFF'); write(8, 'WAVE'); write(12, 'fmt '); write(36, 'data')
  view.setUint32(4, 36 + samples.length, true); view.setUint32(16, 16, true)
  view.setUint16(20, 1, true); view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate, true)
  view.setUint16(32, 1, true); view.setUint16(34, 8, true)
  view.setUint32(40, samples.length, true)
  for (let i = 0; i < samples.length; i += 1) {
    bytes[44 + i] = Math.round((Math.max(-1, Math.min(1, samples[i])) + 1) * 127.5)
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

/** Compress TTS narration to AAC (~64 kbps) with an 8-bit WAV fallback. */
export async function compressStoryAudio(
  ref: ComicAudioRef, signal?: AbortSignal,
): Promise<CompressedAudio> {
  const response = await fetch(audioUrl(ref), { signal })
  if (!response.ok) throw new Error('读取配音音频失败，请确认 ComfyUI 仍在运行。')
  const original = await response.blob()
  const decoded = await decodeAudio(await original.arrayBuffer())
  if (signal?.aborted) throw new Error('已取消导出。')
  const aac = await encodeAacAdts(decoded)
  const base = ref.filename.replace(/\.[^.]+$/, '') || 'narration'
  if (aac && aac.size < original.size) {
    return {
      blob: aac,
      dataUrl: await readAsDataUrl(aac),
      filename: `${base}.aac`,
      ext: 'aac',
      mime: 'audio/aac',
      bytes: aac.size,
      originalBytes: original.size,
      codec: 'AAC 64 kbps',
    }
  }
  const mono = await resampleMono(decoded, 16000)
  const wav = buildWav8(mono.samples, mono.sampleRate)
  return {
    blob: wav,
    dataUrl: await readAsDataUrl(wav),
    filename: `${base}.wav`,
    ext: 'wav',
    mime: 'audio/wav',
    bytes: wav.size,
    originalBytes: original.size,
    codec: 'WAV 8-bit 16 kHz',
  }
}
