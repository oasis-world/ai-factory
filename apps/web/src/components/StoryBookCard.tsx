import { useEffect, useState } from 'react'
import { useStoryBookCloudUpload } from '../lib/useStoryBookCloudUpload'
import { toAudioVersion } from '../lib/storyAudioVersions'
import { coverImageFor, useDesktopScreen } from '../lib/storyCoverVariant'
import type { StoryCoverImage } from '../lib/storyCoverPrompt'
import { loadApprovedVoices } from '../lib/studioVoiceIdb'
import type { StudioVoice } from '../lib/voiceStudio'
import { languageOption, voiceLanguageOf, type VoiceLanguage } from '../lib/voiceLanguages'
import { longFormWorkflows } from '../lib/storyVoiceIdentity'
import {
  loadNarrationSelection, narrationOptionsOf, saveNarrationSelection,
  type StoryNarrationSelection,
} from '../lib/storyVoiceOptions'
import type { ProviderState } from '../lib/useComicProvider'
import type { StoryVoiceState } from '../lib/useStoryVoice'
import { Icon } from './Icon'
import { StoryAnchorField } from './StoryAnchorField'
import { StoryBookLanguagePicker } from './StoryBookLanguagePicker'
import { StoryBookResult } from './StoryBookResult'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { StoryLoadingPill, StorySpinner } from './StoryLoader'
import { StoryLongEngineField } from './StoryLongEngineField'
import { StoryVoiceProgress } from './StoryVoiceProgress'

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

/** Card 03: generate one compact Ogg Opus narration per language, play and export them together. */
export function StoryBookCard({
  title, url, siteName, narration, onNarration, voice, provider, cover, onGoVoiceStudio,
}: Props) {
  const [studioVoices, setStudioVoices] = useState<StudioVoice[]>([])
  useEffect(() => {
    let alive = true
    void loadApprovedVoices().then((items) => { if (alive) setStudioVoices(items) })
    return () => { alive = false }
  }, [])
  const [language, setLanguage] = useState<VoiceLanguage>('mandarin')
  const [selectedVoiceId, setSelectedVoiceId] = useState('')
  const [selection, setSelection] = useState<StoryNarrationSelection>(loadNarrationSelection)
  useEffect(() => { saveNarrationSelection(selection) }, [selection])
  const { enginePath, chunkTarget, targetPace, pauseStyle } = selection
  const available = studioVoices.filter((item) => voiceLanguageOf(item.language) === language)
  const selected = available.find((item) => item.id === selectedVoiceId) ?? available[0]
  const longEngines = longFormWorkflows(voice.workflows)
  const effectiveEngine = longEngines.find((item) => item.path === enginePath) ?? longEngines[0]
  const isPokka = effectiveEngine?.engine === 'pokka'
  const online = !!voice.status
  const canGenerate = Boolean(online && narration.trim() && !voice.busy
    && selected && effectiveEngine)
  const versions = voice.clips.map(toAudioVersion)
  const activeVersion = versions.find((item) => item.id === voice.activeId) ?? versions[0]
  const hasSameLanguage = versions.some((item) => (item.language ?? 'mandarin') === language)
  const previewCover = coverImageFor(cover, useDesktopScreen())
  const cloud = useStoryBookCloudUpload({ id: url || title, title, url, siteName, narration, cover, versions })
  const handleGenerate = () => {
    if (!canGenerate || !selected) return
    void voice.generate({
      text: narration,
      studioVoice: selected,
      language,
      longFormWorkflowPath: effectiveEngine?.path,
      chunkTarget,
      targetPace,
      pauseStyle,
      narrationOptions: narrationOptionsOf(longEngines, selection),
      llm: { getProvider: provider.provider, model: provider.model },
      translate: { getProvider: provider.provider, model: provider.model },
    })
  }
  const updateVoice = (next: StudioVoice) =>
    setStudioVoices((prev) => prev.map((item) => (item.id === next.id ? next : item)))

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
        {isPokka && (
          <p className="story-notice">
            Pokka 1.1 本地 Metal：会克隆所选音色的参考音频（取前 10 秒有效语音）来朗读旁白，不使用内置音色。
          </p>
        )}
        {voice.loadingWorkflows && <StoryLoadingPill label="正在读取配音工作流…" hint="连接本机 ComfyUI" />}
        {!voice.loadingWorkflows && !online && (
          <p className="story-notice">连接不到本机 ComfyUI，请先启动它再点刷新连接。</p>
        )}
        <p className="story-book-format-note">长文工程模式：固定音色 + 分段/长段气口 + 逐段语速校准 + ffmpeg 母带（响度对齐、−16 LUFS、Ogg Opus 48 kbps）</p>
        <StoryLongEngineField
          workflows={longEngines}
          value={effectiveEngine?.path ?? ''}
          onChange={(enginePath) => setSelection((prev) => ({ ...prev, enginePath }))}
          chunkTarget={chunkTarget}
          onChunkTarget={(chunkTarget) => setSelection((prev) => ({ ...prev, chunkTarget }))}
          targetPace={targetPace}
          onTargetPace={(targetPace) => setSelection((prev) => ({ ...prev, targetPace }))}
          pauseStyle={pauseStyle}
          onPauseStyle={(pauseStyle) => setSelection((prev) => ({ ...prev, pauseStyle }))}
          disabled={voice.busy}
        />
        {selected && effectiveEngine && (
          <StoryAnchorField voice={selected} workflow={effectiveEngine} disabled={voice.busy} onUpdated={updateVoice} />
        )}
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
          {voice.busy ? '正在合成配音…'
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
      <StoryVoiceProgress voice={voice} languageLabel={languageOption(language).label} />
      {voice.error && <p className="story-error" role="alert">{voice.error}</p>}

      {activeVersion && (
        <StoryBookResult
          title={title}
          narration={narration}
          cover={cover}
          previewCover={previewCover}
          versions={versions}
          activeVersion={activeVersion}
          voice={voice}
          cloud={cloud}
        />
      )}
    </StoryCard>
  )
}
