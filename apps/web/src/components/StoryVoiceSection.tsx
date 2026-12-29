import { useEffect, useState } from 'react'
import type { LLMProvider } from '@llm'
import { QWEN_SPEAKERS, VOICE_DESCRIPTIONS } from '../lib/comicVoiceTypes'
import { loadApprovedVoices } from '../lib/studioVoiceIdb'
import { modeLabel } from '../lib/voiceStudio'
import { workflowForStudioVoice } from '../lib/studioVoiceWorkflow'
import type { StudioVoice } from '../lib/voiceStudio'
import { StoryCard } from './StoryCard'
import { StoryClearableTextarea } from './StoryField'
import { Icon } from './Icon'
import { StoryLoadingPill, StorySpinner } from './StoryLoader'
import { StoryVoiceFields } from './StoryVoiceFields'
import { StoryVoiceHistory } from './StoryVoiceHistory'
import { StoryVoiceProgress } from './StoryVoiceProgress'
import { studioVoiceSource, type VoiceKind } from '../lib/storyVoiceSource'
import { longFormWorkflows } from '../lib/storyVoiceIdentity'
import { StoryLongEngineField } from './StoryLongEngineField'
import type { StoryVoiceState } from '../lib/useStoryVoice'

interface Props {
  voice: StoryVoiceState
  narration: string
  onNarration: (value: string) => void
  llm?: { getProvider: () => LLMProvider; model: string }
}

/** Step 04: narration text → audio with TTS workflows and crafted voices. */
export function StoryVoiceSection({ voice, narration, onNarration, llm }: Props) {
  const [chosenPath, setChosenPath] = useState('')
  const [kind, setKind] = useState<VoiceKind>('preset')
  const [speaker, setSpeaker] = useState(QWEN_SPEAKERS[0].id)
  const [instruct, setInstruct] = useState('')
  const [description, setDescription] = useState(VOICE_DESCRIPTIONS[0].description)
  const [studioVoices, setStudioVoices] = useState<StudioVoice[]>([])
  useEffect(() => {
    let alive = true
    void loadApprovedVoices().then((items) => { if (alive) setStudioVoices(items) })
    return () => { alive = false }
  }, [])
  const [studioVoiceId, setStudioVoiceId] = useState('')
  const [expressive, setExpressive] = useState(true)
  const [enginePath, setEnginePath] = useState('')
  const [chunkTarget, setChunkTarget] = useState(140)

  const selectedStudio = kind === 'studio'
    ? (studioVoices.find((item) => item.id === studioVoiceId) ?? studioVoices[0])
    : undefined
  const longEngines = longFormWorkflows(voice.workflows)
  const effectiveEngine = longEngines.find((item) => item.path === enginePath) ?? longEngines[0]
  const isLong = narration.trim().length >= 180
  const modeWorkflows = kind === 'studio'
    ? []
    : voice.workflows.filter((item) => item.mode === kind)
  const chosen = modeWorkflows.find((item) => item.path === chosenPath)
  const effectivePath = kind === 'studio'
    ? workflowForStudioVoice(voice.workflows, selectedStudio)
    : (chosen?.path ?? modeWorkflows[0]?.path ?? '')
  const voiceSource = studioVoiceSource(kind, speaker, instruct, description, selectedStudio)
  const online = !!voice.status
  const canGenerate = online && !!narration.trim() && !voice.busy
    && (isLong ? (!!selectedStudio && !!effectiveEngine) : (!!effectivePath && !!voiceSource))
  const active = voice.activeClip

  const workflowSlot = (
    <>
      {kind !== 'studio' && !isLong && (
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
      {kind !== 'studio' && !isLong && !voice.loadingWorkflows && online && modeWorkflows.length === 0 && (
        <p className="story-notice">
          {kind === 'preset'
            ? '未找到预设音色工作流。请在 ComfyUI 中保存 Qwen3-TTS MLX CustomVoice 工作流，再点刷新。'
            : '未找到描述造声工作流。请在 ComfyUI 中保存 VoiceDesign / VoxCPM2 工作流，再点刷新。'}
        </p>
      )}
    </>
  )

  const handleGenerate = () => {
    if (!canGenerate) return
    const source = voiceSource ?? (selectedStudio
      ? { kind: 'studio' as const, voice: selectedStudio } : null)
    if (!source) return
    void voice.generate({
      workflowPath: effectivePath, text: narration, source,
      expressive, llm,
      studioVoice: selectedStudio,
      longFormWorkflowPath: effectiveEngine?.path,
      chunkTarget,
    })
  }

  return (
    <StoryCard
      cardId="voice"
      domId="story-voice"
      step="04"
      title="文字配音"
      hint="短旁白（<180 字）快速合成；长文自动切换工程模式：固定音色身份 + Qwen3 Base / VoxCPM2 逐段合成与 ffmpeg 母带。"
    >
      {isLong && <StoryLongEngineField
        workflows={longEngines}
        value={effectiveEngine?.path ?? ''}
        onChange={setEnginePath}
        chunkTarget={chunkTarget}
        onChunkTarget={setChunkTarget}
        disabled={voice.busy}
      />}
      {isLong && !selectedStudio && (
        <p className="story-notice">
          长文工程模式需要固定声音身份，请切到「我的音色」选择一个在「创作音色」里通过试听的音色。
          <button type="button" className="story-text-btn" onClick={() => setKind('studio')}>切换</button>
        </p>
      )}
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
        expressive={expressive}
        onExpressive={setExpressive}
        hideExpressive={isLong}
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
      <StoryVoiceProgress voice={voice} />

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
