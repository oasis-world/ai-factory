import { audioDataUrlForBook } from './storyAudioCompact'
import { compressCoverImage } from './storyImageCompress'
import type { ComicAudioRef } from './comicVoiceTypes'
import type { ComfyOutputImage } from './comfyTypes'
import { versionShortLabel } from './storyAudioVersions'
import type { StoryAudioVersion } from './storyTypes'
import type { VoiceLanguage } from './voiceLanguages'
import {
  buildStoryBookHtml, embedVersionLines, escapeHtml, formatTime, splitNarration,
} from './storyBookHtml'
import type { BookVersionEmbed } from './storyBookHtml'

export { formatTime, splitNarration }

export interface StoryBookData {
  title: string
  narration: string
  audio: ComicAudioRef
  voiceLabel: string
  language?: VoiceLanguage
  cover?: ComfyOutputImage | null
  coverDesktop?: ComfyOutputImage | null
  versions?: StoryAudioVersion[]
}

export interface StoryBookExportStats {
  filename: string
  bytes: number
  audioBytes: number
  audioOriginalBytes: number
  audioCodec: string
  note: string
}

/** Compress cover + every language narration, embed both into one portable HTML. */
export async function downloadStoryBook(
  data: StoryBookData, signal?: AbortSignal,
): Promise<StoryBookExportStats> {
  const tracks = data.versions?.length ? data.versions : [{
    id: 'default', language: data.language, audio: data.audio,
    text: data.narration, voiceLabel: data.voiceLabel,
  }]
  const [cover, coverDesktop, audios] = await Promise.all([
    data.cover ? compressCoverImage(data.cover, signal) : Promise.resolve(null),
    data.coverDesktop ? compressCoverImage(data.coverDesktop, signal) : Promise.resolve(null),
    Promise.all(tracks.map((track) => audioDataUrlForBook(track.audio, signal))),
  ])
  const embeds: BookVersionEmbed[] = tracks.map((track, index) => ({
    id: track.id,
    label: versionShortLabel(track),
    metaHtml: `朗读 · ${escapeHtml(track.voiceLabel)}`,
    linesHtml: embedVersionLines(track.text),
    dataUrl: audios[index].dataUrl,
  }))
  const html = buildStoryBookHtml(
    data, audios[0].dataUrl, cover?.dataUrl ?? '', embeds, coverDesktop?.dataUrl ?? '',
  )
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const name = `${(data.title || '故事书').replace(/[\\/:*?"<>|]/g, '_').slice(0, 48)}.story.html`
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 4000)
  const kb = (bytes: number) => bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${Math.round(bytes / 1024)} KB`
  const audioBytes = audios.reduce((sum, item) => sum + item.bytes, 0)
  const coverNote = cover ? `封面 ${kb(cover.originalBytes)} → ${kb(cover.bytes)}，` : ''
  const trackNote = tracks.length > 1 ? `${tracks.length} 个语种版本，` : ''
  return {
    filename: name,
    bytes: blob.size,
    audioBytes,
    audioOriginalBytes: 0,
    audioCodec: audios[0].codec,
    note: `已下载 ${name}（${kb(blob.size)}）：${coverNote}${trackNote}音频 ${kb(audioBytes)}（${audios[0].codec}，内嵌 base64）。`,
  }
}

/** Download a compressed companion asset (cover JPEG or narration audio). */
export async function downloadCompressedAsset(
  kind: 'image' | 'audio', data: StoryBookData, signal?: AbortSignal,
): Promise<void> {
  if (kind === 'image' && !data.cover) return
  const asset = kind === 'image'
    ? await compressCoverImage(data.cover!, signal)
    : await (async () => {
      const { dataUrl, bytes, codec } = await audioDataUrlForBook(data.audio, signal)
      const ext = /wav/i.test(codec) ? 'wav' : /aac/i.test(codec) ? 'aac' : /opus/i.test(codec) ? 'opus' : 'mp3'
      const response = await fetch(dataUrl)
      const blob = await response.blob()
      const base = data.audio.filename.replace(/\.[^.]+$/, '') || 'narration'
      return { blob, filename: `${base}.${ext}`, bytes, originalBytes: bytes, codec }
    })()
  const href = URL.createObjectURL(asset.blob)
  const link = document.createElement('a')
  link.href = href
  link.download = asset.filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 4000)
}
