import type { StudioWorkflow } from '../lib/voiceStudio'

interface Props {
  workflows: StudioWorkflow[]
  value: string
  onChange: (path: string) => void
  chunkTarget: number
  onChunkTarget: (value: number) => void
  disabled: boolean
}

/** Long narration (>=180 chars) always uses one of the three engineering clone engines. */
export function StoryLongEngineField({
  workflows, value, onChange, chunkTarget, onChunkTarget, disabled,
}: Props) {
  if (!workflows.length) return null
  return (
    <div className="story-toolbar">
      <label className="story-field story-field-grow">
        <span>长文工程引擎（≥180 字自动启用）</span>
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
          <option value={100}>100 字 · 更快</option>
          <option value={140}>140 字 · 均衡</option>
          <option value={180}>180 字 · 连贯</option>
        </select>
      </label>
    </div>
  )
}
