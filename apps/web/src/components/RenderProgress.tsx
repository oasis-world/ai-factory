import type { RenderProgress as Progress } from '../lib/useComicS4'
import { Icon } from './Icon'

interface Props {
  label: string
  progress: Progress
  onStop: () => void
}

/** Bar moves with ComfyUI's live sampling steps; sampling text stays hidden. */
export function RenderProgress({ label, progress, onStop }: Props) {
  const stepRatio = progress.stepMax
    ? Math.min(1, Math.max(0, (progress.step ?? 0) / progress.stepMax))
    : 0
  const overall = progress.total
    ? Math.min(100, Math.round(((progress.done + stepRatio) / progress.total) * 100))
    : 0

  return (
    <div className="render-progress" role="status" aria-live="polite">
      <div className="render-progress-head">
        <strong>{label}</strong>
        <span>{progress.done}/{progress.total} 格</span>
        <button
          type="button"
          className="gen-stop"
          aria-label="停止出图"
          title="停止出图"
          onClick={onStop}
        >
          <Icon name="stop" size={16} />
        </button>
      </div>
      <div className="render-progress-track">
        <div className="render-progress-fill" style={{ width: `${overall}%` }} />
      </div>
    </div>
  )
}
