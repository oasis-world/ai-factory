import type { ReactNode } from 'react'

interface CardProps {
  step: number
  title: string
  hint: string
  badge?: string
  expanded: boolean
  onToggle: () => void
  children: ReactNode
}

/** Collapsible stage card used by the Comic Factory pipeline. */
export function PipelineCard({
  step, title, hint, badge, expanded, onToggle, children,
}: CardProps) {
  return (
    <section className={`pipeline-card${expanded ? ' is-expanded' : ''}`}>
      <div className="pipeline-card-head">
        <button
          type="button"
          className="pipeline-card-toggle"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <span className="pipeline-step">{String(step).padStart(2, '0')}</span>
          <span className="pipeline-card-titles">
            <span className="pipeline-card-title">
              {title}
              {badge && <span className="pipeline-badge">{badge}</span>}
            </span>
            <span className="pipeline-card-hint">{hint}</span>
          </span>
          <svg className="pipeline-chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M5 9l7 7 7-7" />
          </svg>
        </button>
      </div>
      <div className="pipeline-card-fold">
        <div className="pipeline-card-body">
          <div className="pipeline-card-content">{children}</div>
        </div>
      </div>
    </section>
  )
}
