import { useEffect, useState } from 'react'
import type { LLMProvider } from '@llm'
import { audioUrl } from '../lib/comfyAudio'
import { loadApprovedVoices } from '../lib/studioVoiceIdb'
import { modeLabel } from '../lib/voiceStudio'
import { languageShort } from '../lib/voiceLanguages'
import type { StudioVoice } from '../lib/voiceStudio'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { Icon } from './Icon'
import { StoryLoadingPill, StorySpinner } from './StoryLoader'
import { StoryVoiceHistory } from './StoryVoiceHistory'
import { StoryVoiceProgress } from './StoryVoiceProgress'
import { longFormWorkflows } from '../lib/storyVoiceIdentity'
import { loadNarrationSelection, type StoryNarrationSelection } from '../lib/storyVoiceOptions'
import { StoryAnchorField } from './StoryAnchorField'
import { StoryLongEngineField } from './StoryLongEngineField'
import type { StoryVoiceState } from '../lib/useStoryVoice'

interface Props {
  voice: StoryVoiceState
  narration: string
  onNarration: (value: string) => void
  llm?: { getProvider: () => LLMProvider; model: string }
}

/** Step 04: fixed Voice Identity → long-form engineering narration → Ogg Opus. */
export function StoryVoiceSection({ voice, narration, onNarration, llm }: Props) {
  const [studioVoices, setStudioVoices] = useState<StudioVoice[]>([])
  useEffect(() => {
    let alive = true
    void loadApprovedVoices().then((items) => { if (alive) setStudioVoices(items) })
    return () => { alive = false }
  }, [])
  const [studioVoiceId, setStudioVoiceId] = useState('')
  const [options, setOptions] = useState<StoryNarrationSelection>(loadNarrationSelection)
  const { enginePath, chunkTarget, targetPace, pauseStyle } = options

  const selectedStudio = studioVoices.find((item) => item.id === studioVoiceId) ?? studioVoices[0]
  const longEngines = longFormWorkflows(voice.workflows)
  const effectiveEngine = longEngines.find((item) => item.path === enginePath) ?? longEngines[0]
  const isPokka = effectiveEngine?.engine === 'pokka'
  const online = !!voice.status
  const canGenerate = online && !!narration.trim() && !voice.busy
    && !!selectedStudio && !!effectiveEngine

  const handleGenerate = () => {
    if (!canGenerate || !selectedStudio) return
    void voice.generate({
      text: narration,
      studioVoice: selectedStudio,
      longFormWorkflowPath: effectiveEngine?.path,
      chunkTarget,
      targetPace,
      pauseStyle,
      llm,
    })
  }

  return (
    <StoryCard
      cardId="voice"
      step="04"
      title="文字配音"
      hint="长文工程模式：固定音色身份 + Pokka 1.1 / Qwen3 Base / VoxCPM2 逐段合成，支持分段 / 长段一次生成，目标语速 4.0 字/秒 + 自然停顿，逐段质量门与 ffmpeg 母带输出 Ogg Opus 48 kbps。"
    >
      {voice.loadingWorkflows && (
        <StoryLoadingPill label="正在读取配音工作流…" hint="连接本机 ComfyUI" />
      )}
      {!voice.loadingWorkflows && !online && (
        <p className="story-notice">连接不到本机 ComfyUI，请先启动它再点刷新连接。</p>
      )}
      <StoryLongEngineField
        workflows={longEngines}
        value={effectiveEngine?.path ?? ''}
        onChange={(enginePath) => setOptions((prev) => ({ ...prev, enginePath }))}
        chunkTarget={chunkTarget}
        onChunkTarget={(chunkTarget) => setOptions((prev) => ({ ...prev, chunkTarget }))}
        targetPace={targetPace}
        onTargetPace={(targetPace) => setOptions((prev) => ({ ...prev, targetPace }))}
        pauseStyle={pauseStyle}
        onPauseStyle={(pauseStyle) => setOptions((prev) => ({ ...prev, pauseStyle }))}
        disabled={voice.busy}
      />
      {selectedStudio && effectiveEngine && (
        <StoryAnchorField
          voice={selectedStudio}
          workflow={effectiveEngine}
          disabled={voice.busy}
          onUpdated={(next) => setStudioVoices((prev) => prev.map((item) => (item.id === next.id ? next : item)))}
        />
      )}
      <div className="story-voice-panel">
        {!studioVoices.length ? (
          <p className="story-notice">
            还没有自己的音色。请先在顶部「创作音色」标签页制作并通过一个音色，再回来生成长文配音。
          </p>
        ) : (
          <>
            <label className="story-field">
              <span>选择我的音色</span>
              <select
                className="story-select"
                aria-label="我的音色"
                value={selectedStudio?.id ?? studioVoiceId}
                disabled={voice.busy}
                onChange={(event) => setStudioVoiceId(event.target.value)}
              >
                {studioVoices.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}{languageShort(item.language) ? ` · ${languageShort(item.language)}` : ''} · {modeLabel(item.mode)} · {item.engineLabel}
                  </option>
                ))}
              </select>
            </label>
            {selectedStudio && (
              <audio
                className="story-audio-preview"
                controls
                preload="metadata"
                src={audioUrl(selectedStudio.audio)}
              />
            )}
            {isPokka && (
              <p className="story-notice">
                Pokka 1.1 本地 Metal：会克隆所选音色的参考音频（取前 10 秒有效语音）来朗读旁白，不使用内置音色。
              </p>
            )}
          </>
        )}
      </div>

      <label className="story-field story-narration-field">
        <span className="story-label-row">
          <span>旁白文字</span>
          <em>{narration.trim().length} 字</em>
        </span>
        <StoryClearableTextarea
          ariaLabel="旁白文字"
          rows={5}
          value={narration}
          disabled={voice.busy}
          clearable={false}
          onChange={onNarration}
          placeholder="AI 提炼完成后会自动填入旁白，也可以在这里直接修改或粘贴文字…"
        />
      </label>

      <div className="story-action-row">
        <button
          type="button"
          className="story-btn primary"
          disabled={!canGenerate}
          onClick={handleGenerate}
        >
          {voice.busy ? <StorySpinner size={14} light /> : <Icon name="wave" size={15} />}
          {voice.busy ? '正在合成配音…' : '生成配音'}
        </button>
        {voice.busy && (
          <button
            type="button"
            className="story-btn ghost story-stop-action"
            aria-label="停止合成配音"
            title="停止"
            onClick={voice.stop}
          >
            <Icon name="stop" size={13} /> 停止
          </button>
        )}
      </div>
      <StoryVoiceProgress voice={voice} />

      {voice.error && <p className="story-error" role="alert">{voice.error}</p>}

      {voice.clips.length > 0 && (
        <div className="story-audio-result">
          <StoryVoiceHistory
            clips={voice.clips}
            activeId={voice.activeId}
            onSelect={voice.selectClip}
            onDelete={voice.removeClip}
          />
        </div>
      )}
    </StoryCard>
  )
}
