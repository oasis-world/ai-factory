import { useState } from 'react'
import { uploadStoryBookToCloud } from '../lib/cloudStoryBooks'
import { toAudioVersion } from '../lib/storyAudioVersions'
import { COMPACT_AUDIO_HINT } from '../lib/storyAudioCompact'
import { coverImageFor, useDesktopScreen } from '../lib/storyCoverVariant'
import type { StoryCoverImage } from '../lib/storyCoverPrompt'
import { studioVoiceSource } from '../lib/storyVoiceSource'
import { loadStudioVoices } from '../lib/voiceStudio'
import type { StudioVoice } from '../lib/voiceStudio'
import { languageOption, voiceLanguageOf } from '../lib/voiceLanguages'
import type { VoiceLanguage } from '../lib/voiceLanguages'
import { workflowForStudioVoice } from '../lib/studioVoiceWorkflow'
import type { ProviderState } from '../lib/useComicProvider'
import type { StoryVoiceState } from '../lib/useStoryVoice'
import { Icon } from './Icon'
import { StoryBookDownloads } from './StoryBookDownloads'
import { StoryBookLanguagePicker } from './StoryBookLanguagePicker'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { StoryLoadingPill, StorySpinner } from './StoryLoader'
import { StoryScrollReader } from './StoryScrollReader'

interface Props {
  title: string
  url: string
  siteName: string
  narration: string
  onNarration: (value: string) => void
  voice: StoryVoiceState
  provider: ProviderState
  cover?: StoryCoverImage | null
  onGoVoiceStudio?: () => void
}

/** Card 03: generate one compact MP3 narration per language, play and export them together. */
export function StoryBookCard({
  title, url, siteName, narration, onNarration, voice, provider, cover, onGoVoiceStudio,
}: Props) {
  const [studioVoices] = useState<StudioVoice[]>(() => loadStudioVoices())
  const [uploading, setUploading] = useState(false)
  const [uploadNote, setUploadNote] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [language, setLanguage] = useState<VoiceLanguage>('mandarin')
  const [selectedVoiceId, setSelectedVoiceId] = useState('')
  const available = studioVoices.filter((item) => voiceLanguageOf(item.language) === language)
  const selected = available.find((item) => item.id === selectedVoiceId) ?? available[0]
  const source = studioVoiceSource('studio', '', '', '', selected)
  const workflowPath = selected ? workflowForStudioVoice(voice.workflows, selected) : ''
  const online = !!voice.status
  const canGenerate = Boolean(online && workflowPath && source && narration.trim() && !voice.busy)
  const versions = voice.clips.map(toAudioVersion)
  const activeVersion = versions.find((item) => item.id === voice.activeId) ?? versions[0]
  const hasSameLanguage = versions.some((item) => (item.language ?? 'mandarin') === language)
  const previewCover = coverImageFor(cover, useDesktopScreen())
  const progressLabel = voice.phase === 'translating'
    ? `正在把旁白翻译成${languageOption(language).label}…`
    : `正在合成${languageOption(language).label}配音…`

  const handleGenerate = () => {
    if (!canGenerate || !source) return
    void voice.generate({
      workflowPath,
      text: narration,
      source,
      language,
      compact: true,
      translate: { getProvider: provider.provider, model: provider.model },
    })
  }

  const handleUploadCloud = async () => {
    if (!activeVersion || uploading) return
    setUploadError('')
    setUploadNote('')
    setUploading(true)
    try {
      const count = await uploadStoryBookToCloud({
        id: url || title, title, url, siteName, narration, cover, versions,
      })
      setUploadNote(`已上传云端（${count} 个语种版本），手机或部署后的网站也能刷到这本书。`)
    } catch (cause) {
      setUploadError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setUploading(false)
    }
  }

  return (
    <StoryCard
      cardId="book"
      step="03"
      title="有声故事书"
      hint="选语种与对应音色，模型自动翻译旁白并用紧凑音频格式配音；同一本书可保存多个语种版本，播放时随时切换。"
      className="story-book-card"
    >
      <div className="story-book-setup">
        <div className="story-book-voice-head">
          <span className="story-tile-label"><Icon name="voice" size={14} /> 语种与音色</span>
          {onGoVoiceStudio && (
            <button type="button" className="story-text-btn" onClick={onGoVoiceStudio}>
              去创作音色 <Icon name="arrow" size={12} />
            </button>
          )}
        </div>
        <StoryBookLanguagePicker
          language={language}
          onLanguage={setLanguage}
          voices={studioVoices}
          selectedVoiceId={selectedVoiceId}
          onSelectVoice={setSelectedVoiceId}
          disabled={voice.busy}
          onGoVoiceStudio={onGoVoiceStudio}
        />
        {voice.loadingWorkflows && <StoryLoadingPill label="正在读取配音工作流…" hint="连接本机 ComfyUI" />}
        {!voice.loadingWorkflows && !online && (
          <p className="story-notice">连接不到本机 ComfyUI，请先启动它再点刷新连接。</p>
        )}
        <p className="story-book-format-note">配音保存为 {COMPACT_AUDIO_HINT}</p>
      </div>

      <details className="story-raw">
        <summary>编辑中文旁白文字（{narration.trim().length} 字）</summary>
        <StoryClearableTextarea
          ariaLabel="旁白文字"
          rows={4}
          value={narration}
          clearable={false}
          disabled={voice.busy}
          onChange={onNarration}
          placeholder="AI 提炼完成后会自动填入旁白…"
        />
      </details>

      <div className="story-action-row">
        <button
          type="button"
          className="story-btn primary"
          disabled={!canGenerate}
          onClick={handleGenerate}
        >
          {voice.busy ? <StorySpinner size={14} light /> : <Icon name="wave" size={15} />}
          {voice.busy ? progressLabel
            : hasSameLanguage ? `再生成${languageOption(language).label}版本` : `生成${languageOption(language).label}有声故事书`}
        </button>
        {voice.busy && (
          <button
            type="button"
            className="story-btn ghost story-stop-action"
            aria-label="停止生成"
            title="停止"
            onClick={voice.stop}
          >
            <Icon name="stop" size={13} /> 停止
          </button>
        )}
      </div>
      {voice.error && <p className="story-error" role="alert">{voice.error}</p>}

      {activeVersion && (
        <div className="story-book-result">
          <StoryScrollReader
            title={title}
            versions={versions}
            activeId={activeVersion.id}
            onSelectVersion={voice.selectClip}
            onDeleteVersion={voice.removeClip}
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
                disabled={uploading}
                onClick={() => void handleUploadCloud()}
              >
                {uploading ? <StorySpinner size={14} light /> : <Icon name="upload" size={14} />}
                {uploading ? '正在上传云端…' : '上传云端'}
              </button>
            }
          />
          {(uploadNote || uploadError) && (
            <div className="story-book-cloud">
              {uploadNote && <p className="story-book-export-note">{uploadNote}</p>}
              {uploadError && <p className="story-error" role="alert">{uploadError}</p>}
            </div>
          )}
        </div>
      )}
    </StoryCard>
  )
}
