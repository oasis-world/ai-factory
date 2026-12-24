import { Icon } from './Icon'

export function StorySpinner({ size = 16, light = false }: { size?: number; light?: boolean }) {
  return (
    <span
      className={`story-spinner${light ? ' is-light' : ''}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  )
}

/** Compact animated pill for waiting states (workflow loading, etc.). */
export function StoryLoadingPill({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="story-loading-pill" role="status" aria-live="polite">
      <StorySpinner size={15} />
      <span className="story-loading-text">{label}</span>
      {hint && <span className="story-loading-hint">{hint}</span>}
    </div>
  )
}

/** Reading a page: loading pill plus shimmering image-card placeholders. */
export function StoryFetching({ label }: { label: string }) {
  return (
    <div className="story-fetching" role="status" aria-live="polite">
      <StoryLoadingPill label={label} />
      <div className="story-skeleton-grid" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    </div>
  )
}

/** AI refining: pulsing orb with orbit rings and shimmering text lines. */
export function StoryAiThinking({ label, modelLabel }: { label: string; modelLabel?: string }) {
  return (
    <div className="story-ai-thinking" role="status" aria-live="polite">
      <div className="story-ai-orb" aria-hidden="true">
        <span className="story-ai-ring r1" />
        <span className="story-ai-ring r2" />
        <span className="story-ai-ring r3" />
        <span className="story-ai-core"><Icon name="spark" size={19} /></span>
      </div>
      <div className="story-ai-copy">
        <strong>{label}</strong>
        <span>
          {modelLabel
            ? `${modelLabel} 正在阅读网页、理解内容并撰写旁白…`
            : '正在阅读网页、理解内容并撰写旁白…'}
        </span>
        <div className="story-ai-skeleton" aria-hidden="true">
          <i className="w90" />
          <i className="w70" />
          <i className="w80" />
          <i className="w50" />
        </div>
      </div>
    </div>
  )
}
