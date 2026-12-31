import type { ComfyOutputImage } from '../lib/comfyTypes'
import type { StoryCoverImage } from '../lib/storyCoverPrompt'
import type { StoryAudioVersion } from '../lib/storyTypes'
import type { StoryVoiceState } from '../lib/useStoryVoice'
import { Icon } from './Icon'
import { StoryBookDownloads } from './StoryBookDownloads'
import { StoryScrollReader } from './StoryScrollReader'
import { StorySpinner } from './StoryLoader'

interface Props {
  title: string
  narration: string
  cover?: StoryCoverImage | null
  previewCover: ComfyOutputImage | null
  versions: StoryAudioVersion[]
  activeVersion: StoryAudioVersion
  voice: StoryVoiceState
  cloud: {
    uploading: boolean
    note: string
    error: string
    upload: () => Promise<void>
  }
}

/** Card 03 result: scroll reader, multi-language downloads and cloud upload. */
export function StoryBookResult({
  title, narration, cover, previewCover, versions, activeVersion, voice, cloud,
}: Props) {
  return (
    <div className="story-book-result">
      <StoryScrollReader
        title={title}
        versions={versions}
        activeId={activeVersion.id}
        onSelectVersion={voice.selectClip}
        onDeleteVersion={voice.removeClip}
        onRateVersion={voice.rateClip}
        cover={previewCover}
      />
      <StoryBookDownloads
        title={title}
        narration={narration}
        cover={cover}
        versions={versions}
        activeVersion={activeVersion}
        cloudAction={
          <button
            type="button"
            className="story-btn primary"
            disabled={cloud.uploading}
            onClick={() => void cloud.upload()}
          >
            {cloud.uploading ? <StorySpinner size={14} light /> : <Icon name="upload" size={14} />}
            {cloud.uploading ? '正在上传云端…' : '上传云端'}
          </button>
        }
      />
      {(cloud.note || cloud.error) && (
        <div className="story-book-cloud">
          {cloud.note && <p className="story-book-export-note">{cloud.note}</p>}
          {cloud.error && <p className="story-error" role="alert">{cloud.error}</p>}
        </div>
      )}
    </div>
  )
}
