import type { RenderProgress as Progress } from '../lib/useComicS4'
import { Icon } from './Icon'

interface Props {
  label: string
  progress: Progress
  onStop: () => void
  /** Single-panel generation: only show the real sampling bar, no overall/stop. */
  compact?: boolean
}

/** Progress driven by ComfyUI websocket events — no fabricated time estimate. */
export function RenderProgress({ label, progress, onStop, compact = false }: Props) {
  const overall = progress.total ? Math.round((progress.done / progress.total) * 100) : 0
  const stepPercent = progress.stepMax
    ? Math.min(100, Math.round(((progress.step ?? 0) / progress.stepMax) * 100))
    : 0
  const steps = progress.stepMax
    ? `采样 ${progress.step}/${progress.stepMax}${progress.stepNode ? ` · ${progress.stepNode}` : ''}`
    : '正在排队或加载模型，实时进度由 ComfyUI 推送'

  return (
    <div className={`render-progress${compact ? ' is-compact' : ''}`} role="status" aria-live="polite">
      <div className="render-progress-head">
        <strong>{label}</strong>
        {!compact && <span>{progress.done}/{progress.total} 格</span>}
        <button
          type="button"
          className={`gen-stop${compact ? ' is-compact' : ''}`}
          aria-label="停止出图"
          title="停止出图"
          onClick={onStop}
        >
          <Icon name="stop" size={compact ? 13 : 16} />
        </button>
      </div>
      {!compact && (
        <div className="render-progress-track">
          <div className="render-progress-fill" style={{ width: `${overall}%` }} />
        </div>
      )}
      <div className="render-step">
        <span>{steps}</span>
        <div className="render-step-track">
          <div
            className="render-step-fill"
            style={{ width: `${progress.stepMax ? stepPercent : 0}%` }}
          />
        </div>
      </div>
    </div>
  )
}
