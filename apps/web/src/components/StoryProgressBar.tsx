import { Icon } from './Icon'
import { StorySpinner } from './StoryLoader'
import type { StoryProgress } from '../lib/storyTypes'

interface Props {
  label: string
  progress: StoryProgress | null
  onStop?: () => void
}

/** Compact determinate/indeterminate progress row with an optional stop button. */
export function StoryProgressBar({ label, progress, onStop }: Props) {
  const stepRatio = progress?.stepMax
    ? Math.min(1, Math.max(0, (progress.step ?? 0) / progress.stepMax))
    : 0
  const percent = progress?.total
    ? Math.min(100, Math.round(((progress.done + stepRatio) / progress.total) * 100))
    : 0
  const indeterminate = !progress?.stepMax && (progress?.done ?? 0) === 0
  return (
    <div className="story-progress" role="status" aria-live="polite">
      <div className="story-progress-head">
        <span>
          <StorySpinner size={13} />
          {label}
        </span>
        <span className="story-progress-tail">
          <strong>{indeterminate ? '处理中' : `${percent}%`}</strong>
          {onStop && (
            <button
              type="button"
              className="story-stop-btn"
              aria-label="停止生成"
              title="停止生成"
              onClick={onStop}
            >
              <Icon name="stop" size={13} />
            </button>
          )}
        </span>
      </div>
      <div className="story-progress-track">
        <div
          className={`story-progress-fill${indeterminate ? ' is-indeterminate' : ''}`}
          style={indeterminate ? undefined : { width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
