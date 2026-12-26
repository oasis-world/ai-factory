import { audioUrl } from './comfyAudio'
import { uploadMediaFile } from './comfyMux'
import type { ComicAudioRef } from './comicVoiceTypes'
import { compressStoryAudio } from './storyAudioCompress'

export const COMPACT_AUDIO_HINT = 'Opus 48 kbps（约 0.36 MB/分钟，比 WAV 小约 15 倍）'
const COMPACT_EXT = /\.(aac|mp3|m4a|ogg|opus)$/i

export function isCompactAudio(ref: ComicAudioRef): boolean {
  return COMPACT_EXT.test(ref.filename)
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('音频读取失败。'))
    reader.readAsDataURL(blob)
  })
}

export interface CompactAudioResult {
  ref: ComicAudioRef
  codec: string
  bytes: number
  originalBytes: number
}

/**
 * Transcode a WAV TTS take to compact MP3 and persist it in ComfyUI's input
 * folder so both in-app playback and HTML export stay small after a reload.
 */
export async function compactAudioRef(
  ref: ComicAudioRef, signal?: AbortSignal,
): Promise<CompactAudioResult | null> {
  if (isCompactAudio(ref)) return null
  const compressed = await compressStoryAudio(ref, signal)
  if (compressed.bytes >= compressed.originalBytes * 0.9) return null
  const stored = await uploadMediaFile(compressed.blob, compressed.filename, signal)
  const parts = stored.split('/')
  const filename = parts.pop() || compressed.filename
  return {
    ref: { filename, subfolder: parts.join('/'), type: 'input' },
    codec: compressed.codec,
    bytes: compressed.bytes,
    originalBytes: compressed.originalBytes,
  }
}

/** Embed a compact audio file as-is; transcode larger legacy formats on demand. */
export async function audioDataUrlForBook(
  ref: ComicAudioRef, signal?: AbortSignal,
): Promise<{ dataUrl: string; bytes: number; codec: string }> {
  if (isCompactAudio(ref)) {
    const response = await fetch(audioUrl(ref), { signal })
    if (!response.ok) throw new Error('读取配音音频失败，请确认 ComfyUI 仍在运行。')
    const blob = await response.blob()
    return {
      dataUrl: await blobToDataUrl(blob),
      bytes: blob.size,
      codec: ref.filename.split('.').pop()?.toUpperCase() || 'MP3',
    }
  }
  const compressed = await compressStoryAudio(ref, signal)
  return { dataUrl: compressed.dataUrl, bytes: compressed.bytes, codec: compressed.codec }
}
