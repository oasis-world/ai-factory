import { useState } from 'react'
import { QWEN_SPEAKERS, VOICE_DESCRIPTIONS } from '../lib/comicVoiceTypes'
import { loadStudioVoices, modeLabel } from '../lib/voiceStudio'
import { workflowForStudioVoice } from '../lib/studioVoiceWorkflow'
import type { StudioVoice } from '../lib/voiceStudio'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { Icon } from './Icon'
import { StoryLoadingPill, StorySpinner } from './StoryLoader'
import { StoryVoiceFields } from './StoryVoiceFields'
import { StoryVoiceHistory } from './StoryVoiceHistory'
import { studioVoiceSource, type VoiceKind } from '../lib/storyVoiceSource'
import type { StoryVoiceState } from '../lib/useStoryVoice'

interface Props {
  voice: StoryVoiceState
  narration: string
  onNarration: (value: string) => void
}

/** Step 04: narration text → audio with TTS workflows and crafted voices. */
export function StoryVoiceSection({ voice, narration, onNarration }: Props) {
  const [chosenPath, setChosenPath] = useState('')
  const [kind, setKind] = useState<VoiceKind>('preset')
  const [speaker, setSpeaker] = useState(QWEN_SPEAKERS[0].id)
  const [instruct, setInstruct] = useState('')
  const [description, setDescription] = useState(VOICE_DESCRIPTIONS[0].description)
  const [studioVoices] = useState<StudioVoice[]>(() => loadStudioVoices())
  const [studioVoiceId, setStudioVoiceId] = useState('')

  const selectedStudio = studioVoices.find((item) => item.id === studioVoiceId)
    ?? studioVoices[0]
  const modeWorkflows = kind === 'studio'
    ? []
    : voice.workflows.filter((item) => item.mode === kind)
  const chosen = modeWorkflows.find((item) => item.path === chosenPath)
  const effectivePath = kind === 'studio'
    ? workflowForStudioVoice(voice.workflows, selectedStudio)
    : (chosen?.path ?? modeWorkflows[0]?.path ?? '')
  const voiceSource = studioVoiceSource(kind, speaker, instruct, description, selectedStudio)
  const online = !!voice.status
  const canGenerate = online && !!effectivePath && !!narration.trim() && !!voiceSource && !voice.busy
  const active = voice.activeClip

  const workflowSlot = (
    <>
      {kind !== 'studio' && (
        <div className="story-toolbar">
          <label className="story-field story-field-grow">
            <span>TTS 工作流</span>
            <select
              className="story-select"
              aria-label="TTS 工作流"
              value={effectivePath}
              disabled={voice.loadingWorkflows || voice.busy || !online}
              onChange={(event) => setChosenPath(event.target.value)}
            >
              <option value="">{online ? '请选择 TTS 工作流' : 'ComfyUI 未连接'}</option>
              {modeWorkflows.map((item) => (
                <option key={item.path} value={item.path}>
                  {modeLabel(item.mode)} · {item.engineLabel} · {item.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="story-btn ghost"
            disabled={voice.loadingWorkflows}
            onClick={() => void voice.refresh()}
          >
            <Icon name="refresh" size={13} /> 刷新
          </button>
        </div>
      )}
      {voice.loadingWorkflows && (
        <StoryLoadingPill label="正在读取 TTS 工作流…" hint="连接本机 ComfyUI" />
      )}
      {!voice.loadingWorkflows && !online && (
        <p className="story-notice">连接不到本机 ComfyUI，请先启动它再点刷新连接。</p>
      )}
      {kind !== 'studio' && !voice.loadingWorkflows && online && modeWorkflows.length === 0 && (
        <p className="story-notice">
          {kind === 'preset'
            ? '未找到预设音色工作流。请在 ComfyUI 中保存 Qwen3-TTS MLX CustomVoice 工作流，再点刷新。'
            : '未找到描述造声工作流。请在 ComfyUI 中保存 VoiceDesign / VoxCPM2 工作流，再点刷新。'}
        </p>
      )}
    </>
  )

  const handleGenerate = () => {
    if (!canGenerate || !voiceSource) return
    void voice.generate({ workflowPath: effectivePath, text: narration, source: voiceSource })
  }

  return (
    <StoryCard
      cardId="voice"
      domId="story-voice"
      step="04"
      title="文字配音"
      hint="选择 TTS 工作流与音色，把提炼出的文字转成旁白音频；支持内置音色、描述造声，以及你在「创作音色」里保存的本地音色。"
    >
      <StoryVoiceFields
        kind={kind}
        workflowSlot={workflowSlot}
        onKind={(next) => { setKind(next); setChosenPath('') }}
        speaker={speaker}
        onSpeaker={setSpeaker}
        instruct={instruct}
        onInstruct={setInstruct}
        description={description}
        onDescription={setDescription}
        studioVoices={studioVoices}
        studioVoiceId={studioVoiceId}
        onStudioVoice={setStudioVoiceId}
        selectedStudio={selectedStudio}
        disabled={voice.busy}
      />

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
          {voice.busy ? '正在合成配音…' : voice.clips.length ? '再生成一条配音' : '生成配音'}
        </button>
        {voice.busy && (
          <button
            type="button"
            className="story-btn ghost story-stop-action"
            aria-label="停止合成配音"
            title="停止合成配音"
            onClick={voice.stop}
          >
            <Icon name="stop" size={13} /> 停止
          </button>
        )}
      </div>

      {voice.error && <p className="story-error" role="alert">{voice.error}</p>}

      {voice.clips.length > 0 && (
        <div className="story-audio-result">
          <StoryVoiceHistory
            clips={voice.clips}
            activeId={active?.id}
            onSelect={voice.selectClip}
            onDelete={voice.removeClip}
          />
        </div>
      )}
    </StoryCard>
  )
}
