import { CHUNK_OPTIONS, PAUSE_STYLE_OPTIONS, TARGET_PACE_OPTIONS } from '../lib/storyVoiceOptions'
import type { PauseStyle } from '../lib/audioStudioTypes'
import type { StudioWorkflow } from '../lib/voiceStudio'

interface Props {
  workflows: StudioWorkflow[]
  value: string
  onChange: (path: string) => void
  chunkTarget: number
  onChunkTarget: (value: number) => void
  targetPace: number
  onTargetPace: (value: number) => void
  pauseStyle: PauseStyle
  onPauseStyle: (value: PauseStyle) => void
  disabled: boolean
}

/** Story narration always uses one of the engineering clone engines. */
export function StoryLongEngineField({
  workflows, value, onChange, chunkTarget, onChunkTarget,
  targetPace, onTargetPace, pauseStyle, onPauseStyle, disabled,
}: Props) {
  if (!workflows.length) return null
  return (
    <div className="story-toolbar story-long-engine-row">
      <label className="story-field story-field-grow">
        <span>长文工程引擎</span>
        <select
          className="story-select"
          aria-label="长文工程引擎"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        >
          {workflows.map((item) => (
            <option key={item.path} value={item.path}>{item.engineLabel} · {item.name}</option>
          ))}
        </select>
      </label>
      <label className="story-field">
        <span>每段字数</span>
        <select
          className="story-select"
          aria-label="每段字数"
          value={chunkTarget}
          disabled={disabled}
          onChange={(event) => onChunkTarget(Number(event.target.value))}
        >
          {CHUNK_OPTIONS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <label className="story-field">
        <span>目标语速</span>
        <select
          className="story-select"
          aria-label="目标语速"
          value={targetPace}
          disabled={disabled}
          onChange={(event) => onTargetPace(Number(event.target.value))}
        >
          {TARGET_PACE_OPTIONS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <label className="story-field">
        <span>停顿风格</span>
        <select
          className="story-select"
          aria-label="停顿风格"
          value={pauseStyle}
          disabled={disabled}
          onChange={(event) => onPauseStyle(event.target.value as PauseStyle)}
        >
          {PAUSE_STYLE_OPTIONS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
    </div>
  )
}
