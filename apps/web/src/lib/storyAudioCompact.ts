import { audioUrl } from './comfyAudio'
import type { ComicAudioRef } from './comicVoiceTypes'
import { compressStoryAudio } from './storyAudioCompress'

const COMPACT_EXT = /\.(aac|mp3|m4a|ogg|opus)$/i

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('音频读取失败。'))
    reader.readAsDataURL(blob)
  })
}

/** Embed a compact audio file as-is; transcode larger legacy formats on demand. */
export async function audioDataUrlForBook(
  ref: ComicAudioRef, signal?: AbortSignal,
): Promise<{ dataUrl: string; bytes: number; codec: string }> {
  if (COMPACT_EXT.test(ref.filename)) {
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
