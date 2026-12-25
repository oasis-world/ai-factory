import { useState } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { downloadCompressedAsset, downloadStoryBook } from '../lib/storyBookExport'
import type { StoryCoverImage } from '../lib/storyCoverPrompt'
import { studioVoiceSource } from '../lib/storyVoiceSource'
import { loadStudioVoices, modeLabel } from '../lib/voiceStudio'
import { workflowForStudioVoice } from '../lib/studioVoiceWorkflow'
import type { StudioVoice } from '../lib/voiceStudio'
import type { StoryVoiceState } from '../lib/useStoryVoice'
import { Icon } from './Icon'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { StoryLoadingPill, StorySpinner } from './StoryLoader'
import { StoryProgressBar } from './StoryProgressBar'
import { StoryScrollReader } from './StoryScrollReader'

interface Props {
  title: string
  narration: string
  onNarration: (value: string) => void
  voice: StoryVoiceState
  cover?: StoryCoverImage | null
  onGoVoiceStudio?: () => void
}

/** 图文版 step 03: voice the full narration and play it as a rising-text storybook. */
export function StoryBookCard({
  title, narration, onNarration, voice, cover, onGoVoiceStudio,
}: Props) {
  const [studioVoices] = useState<StudioVoice[]>(() => loadStudioVoices())
  const [studioVoiceId, setStudioVoiceId] = useState('')
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [exportNote, setExportNote] = useState('')

  const selected = studioVoices.find((item) => item.id === studioVoiceId) ?? studioVoices[0]
  const source = studioVoiceSource('studio', '', '', '', selected)
  const workflowPath = selected ? workflowForStudioVoice(voice.workflows, selected) : ''
  const online = !!voice.status
  const canGenerate = Boolean(online && workflowPath && source && narration.trim() && !voice.busy)
  const activeAudio = voice.activeClip

  const handleGenerate = () => {
    if (!canGenerate || !source) return
    void voice.generate({ workflowPath, text: narration, source })
  }

  const handleDownloadBook = async () => {
    if (!activeAudio || exporting) return
    setExportError('')
    setExportNote('')
    setExporting(true)
    try {
      const book = {
        title: title || '未命名故事',
        narration,
        audio: activeAudio.ref,
        voiceLabel: activeAudio.voiceLabel,
        cover: cover?.image ?? null,
      }
      const stats = await downloadStoryBook(book)
      setExportNote(stats.note)
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      setExporting(false)
    }
  }

  return (
    <StoryCard
      cardId="book"
      step="03"
      title="有声故事书"
      hint="用「创作音色」里保存的音色朗读全文，柔焦背景配合文字随声音缓缓上滚，像在听一本故事书。"
      className="story-book-card"
    >
      <div className="story-book-setup">
        <div className="story-book-voice-head">
          <span className="story-tile-label"><Icon name="voice" size={14} /> 我的音色</span>
          {onGoVoiceStudio && (
            <button type="button" className="story-text-btn" onClick={onGoVoiceStudio}>
              去创作音色 <Icon name="arrow" size={12} />
            </button>
          )}
        </div>
        {studioVoices.length === 0 ? (
          <p className="story-notice">还没有自己的音色。请先到顶部「创作音色」制作并保存一个，回来即可一键配音成书。</p>
        ) : (
          <>
            <label className="story-field">
              <span>选择音色</span>
              <select
                className="story-select"
                aria-label="我的音色"
                value={selected?.id ?? ''}
                disabled={voice.busy}
                onChange={(event) => setStudioVoiceId(event.target.value)}
              >
                {studioVoices.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {modeLabel(item.mode)} · {item.engineLabel}
                  </option>
                ))}
              </select>
            </label>
            {selected && <audio className="story-audio-preview" controls preload="metadata" src={audioUrl(selected.audio)} />}
          </>
        )}
        {voice.loadingWorkflows && <StoryLoadingPill label="正在读取配音工作流…" hint="连接本机 ComfyUI" />}
        {!voice.loadingWorkflows && !online && <p className="story-notice">连接不到本机 ComfyUI，请先启动它再点刷新连接。</p>}
      </div>

      <details className="story-raw">
        <summary>编辑旁白文字（{narration.trim().length} 字）</summary>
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
        <button type="button" className="story-btn primary" disabled={!canGenerate} onClick={handleGenerate}>
          {voice.busy ? <StorySpinner size={14} light /> : <Icon name="wave" size={15} />}
          {voice.busy ? '正在用我的音色朗读…'
            : activeAudio ? '重新配音，更新故事书' : '配音，生成有声故事书'}
        </button>
      </div>
      {voice.error && <p className="story-error" role="alert">{voice.error}</p>}
      {voice.busy && voice.progress && (
        <StoryProgressBar label="正在合成旁白配音…" progress={voice.progress} onStop={voice.stop} />
      )}

      {activeAudio && (
        <div className="story-book-result">
          <StoryScrollReader
            title={title}
            narration={narration}
            audio={activeAudio.ref}
            voiceLabel={activeAudio.voiceLabel}
            cover={cover?.image ?? null}
          />
          <div className="story-book-downloads">
            <button
              type="button"
              className="story-btn primary wide"
              disabled={exporting}
              onClick={() => void handleDownloadBook()}
            >
              {exporting ? <StorySpinner size={14} light /> : <Icon name="download" size={14} />}
              {exporting ? '正在打包故事书…' : '下载有声故事书（单文件 .html）'}
            </button>
            <div className="story-book-mini-links">
              {cover && (
                <button
                  type="button"
                  className="story-text-btn"
                  disabled={exporting}
                  onClick={() => void downloadCompressedAsset('image', {
                    title, narration, audio: activeAudio.ref,
                    voiceLabel: activeAudio.voiceLabel, cover: cover.image,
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
                  title, narration, audio: activeAudio.ref,
                  voiceLabel: activeAudio.voiceLabel, cover: cover?.image ?? null,
                }).catch(() => setExportError('读取配音文件失败，请确认 ComfyUI 仍在运行。'))}
              >
                <Icon name="download" size={12} /> 仅配音音频
              </button>
            </div>
            {exportNote && <p className="story-book-export-note">{exportNote}</p>}
            {exportError && <p className="story-error" role="alert">{exportError}</p>}
          </div>
        </div>
      )}
    </StoryCard>
  )
}
