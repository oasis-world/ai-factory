import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useCardFocus } from './CardFocus'

interface CardProps {
  cardId: string
  step: number
  title: string
  hint: string
  badge?: string
  expanded: boolean
  onToggle: () => void
  children: ReactNode
}

const FOCUS_WIDTH = 'min(720px, calc(100vw - 40px))'
const FOCUS_MAX_HEIGHT = 'calc(100vh - 48px)'

/** Move the card to the centre. The page is scroll-locked while focused, and
 * the card scrolls internally, so its position stays fixed while reading. */
function enlargedTransform(element: HTMLElement): string {
  const previous = {
    transition: element.style.transition,
    transform: element.style.transform,
    width: element.style.width,
    maxHeight: element.style.maxHeight,
  }
  element.style.transition = 'none'
  element.style.transform = ''
  element.style.width = FOCUS_WIDTH
  element.style.maxHeight = FOCUS_MAX_HEIGHT
  const rect = element.getBoundingClientRect()
  const dx = window.innerWidth / 2 - (rect.left + rect.width / 2)
  const dy = (window.innerHeight - rect.height) / 2 - rect.top
  element.style.transition = previous.transition
  element.style.width = previous.width
  element.style.maxHeight = previous.maxHeight
  element.style.transform = previous.transform
  return `translate(${dx}px, ${dy}px)`
}

/** Collapsible stage card that slides to the viewport center when enlarged. */
export function PipelineCard({
  cardId, step, title, hint, badge, expanded, onToggle, children,
}: CardProps) {
  const focus = useCardFocus()
  const cardRef = useRef<HTMLElement>(null)
  const [transform, setTransform] = useState('')
  const focused = focus.focusedId === cardId
  const classes = [
    'pipeline-card',
    expanded ? 'is-expanded' : '',
    focused ? 'is-focused' : '',
  ].filter(Boolean).join(' ')

  // Enlarging always reveals the content first.
  useLayoutEffect(() => {
    if (focused && !expanded) onToggle()
  }, [focused, expanded, onToggle])

  useLayoutEffect(() => {
    const element = cardRef.current
    if (!focused || !element) { setTransform(''); return }
    // Measure in the untransformed state; an existing inline transform would
    // otherwise feed its own offset back into the calculation.
    const previous = element.style.transform
    element.style.transform = ''
    const next = enlargedTransform(element)
    element.style.transform = previous
    setTransform(next)
  }, [focused, expanded])

  return (
    <section ref={cardRef} className={classes} style={transform ? { transform } : undefined}>
      <div className="pipeline-card-head">
        <button
          type="button"
          className="pipeline-card-toggle"
          aria-expanded={expanded}
          onClick={focused ? undefined : onToggle}
        >
          <span className="pipeline-step">{String(step).padStart(2, '0')}</span>
          <span className="pipeline-card-titles">
            <span className="pipeline-card-title">
              {title}
              {badge && <span className="pipeline-badge">{badge}</span>}
            </span>
            <span className="pipeline-card-hint">{hint}</span>
          </span>
        </button>
        <button
          type="button"
          className="pipeline-focus-btn"
          aria-label={focused ? `恢复${title}卡片` : `放大${title}卡片`}
          title={focused ? '恢复原状' : '放大显示'}
          onClick={() => (focused ? focus.restore() : focus.focus(cardId))}
        >
          {focused ? (
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
              <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="pipeline-card-chevron-btn"
          aria-expanded={expanded}
          aria-label={expanded ? `收起${title}` : `展开${title}`}
          onClick={onToggle}
        >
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
