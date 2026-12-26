import { useState, type ReactNode } from 'react'
import { downloadCompressedAsset, downloadStoryBook } from '../lib/storyBookExport'
import { coverImageFor, useDesktopScreen } from '../lib/storyCoverVariant'
import type { StoryCoverImage } from '../lib/storyCoverPrompt'
import type { StoryAudioVersion } from '../lib/storyTypes'
import { Icon } from './Icon'
import { StorySpinner } from './StoryLoader'

interface Props {
  title: string
  narration: string
  cover?: StoryCoverImage | null
  versions: StoryAudioVersion[]
  activeVersion: StoryAudioVersion
  cloudAction?: ReactNode
}

/** Export the whole multi-language storybook or just the current track / cover. */
export function StoryBookDownloads({
  title, narration, cover, versions, activeVersion, cloudAction,
}: Props) {
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportNote, setExportNote] = useState('')
  const coverImage = coverImageFor(cover, useDesktopScreen())

  const handleDownloadBook = async () => {
    setExportError('')
    setExportNote('')
    setExporting(true)
    try {
      const stats = await downloadStoryBook({
        title: title || '未命名故事',
        narration,
        audio: activeVersion.audio,
        voiceLabel: activeVersion.voiceLabel,
        language: activeVersion.language,
        cover: cover?.image ?? null,
        coverDesktop: cover?.desktopImage ?? null,
        versions,
      })
      setExportNote(stats.note)
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="story-book-downloads">
      <div className="story-book-download-row">
        <button
          type="button"
          className="story-btn primary wide"
          disabled={exporting}
          onClick={() => void handleDownloadBook()}
        >
          {exporting ? <StorySpinner size={14} light /> : <Icon name="download" size={14} />}
          {exporting ? '正在打包…' : '下载本地'}
        </button>
        {cloudAction}
      </div>
      <div className="story-book-mini-links">
        {coverImage && (
          <button
            type="button"
            className="story-text-btn"
            disabled={exporting}
            onClick={() => void downloadCompressedAsset('image', {
              title, narration, audio: activeVersion.audio,
              voiceLabel: activeVersion.voiceLabel, cover: coverImage,
            }).catch(() => setExportError('读取封面图片失败，请确认 ComfyUI 仍在运行。'))}
          >
            <Icon name="download" size={12} /> 仅封面图
          </button>
        )}
        <button
          type="button"
          className="story-text-btn"
          disabled={exporting}
          onClick={() => void downloadCompressedAsset('audio', {
            title, narration, audio: activeVersion.audio,
            voiceLabel: activeVersion.voiceLabel, cover: cover?.image ?? null,
          }).catch(() => setExportError('读取配音文件失败，请确认 ComfyUI 仍在运行。'))}
        >
          <Icon name="download" size={12} /> 仅当前语种音频
        </button>
      </div>
      {exportNote && <p className="story-book-export-note">{exportNote}</p>}
      {exportError && <p className="story-error" role="alert">{exportError}</p>}
    </div>
  )
}
