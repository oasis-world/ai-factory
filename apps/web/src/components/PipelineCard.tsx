import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { enlargedTransform } from '../lib/cardFocusPosition'
import { CARD_IDS, useCardFocus, type CardId } from './CardFocus'

/** Slower transition used only while switching between enlarged cards. */
const SWITCH_TRANSITION = 'transform 0.8s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s ease'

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

/** Collapsible stage card that slides to the viewport center when enlarged. */
export function PipelineCard({
  cardId, step, title, hint, badge, expanded, onToggle, children,
}: CardProps) {
  const focus = useCardFocus()
  const cardRef = useRef<HTMLElement>(null)
  const lastCenter = useRef({ x: 0, y: 0 })
  const positioned = useRef(false)
  const positionedExpanded = useRef(false)
  const handledMotion = useRef('')
  const focused = focus.focusedId === cardId
  const motion = focus.motion
  const leaving = motion?.from === cardId
  const entering = motion?.to === cardId && focused
  const direction = motion?.direction ?? 0
  const cardIndex = CARD_IDS.indexOf(cardId as CardId)
  const classes = [
    'pipeline-card',
    expanded || focused || leaving ? 'is-expanded' : '',
    focused || leaving ? 'is-focused' : '',
  ].filter(Boolean).join(' ')

  // Enlarging always reveals the content first.
  useLayoutEffect(() => {
    if (focused && !expanded) onToggle()
  }, [focused, expanded, onToggle])

  useLayoutEffect(() => {
    const element = cardRef.current
    if (!element) return
    const offscreen = window.innerWidth + 200
    const motionKey = motion ? `${motion.from}:${motion.to}:${motion.direction}` : ''

    if (leaving) {
      if (handledMotion.current === motionKey) return
      handledMotion.current = motionKey
      const { x, y } = lastCenter.current
      const side = direction === 1 ? -1 : 1
      element.style.transition = SWITCH_TRANSITION
      element.style.transform = `translate(${x + side * offscreen}px, ${y}px)`
      element.style.opacity = '0'
      return
    }
    if (!focused) {
      positioned.current = false
      handledMotion.current = ''
      element.style.transition = ''
      element.style.transform = ''
      element.style.opacity = ''
      return
    }
    if (entering && handledMotion.current === motionKey) return
    // Already positioned at this size: skip re-measuring, which would clear
    // and reapply the transform and cause a visible second slide.
    if (!entering && positioned.current && positionedExpanded.current === expanded) return

    const previousTransition = element.style.transition
    const previousAnimation = element.style.animation
    element.style.transition = 'none'
    element.style.animation = 'none'
    element.style.transform = ''
    const next = enlargedTransform(element)
    element.style.transition = previousTransition
    element.style.animation = previousAnimation
    lastCenter.current = { x: next.x, y: next.y }
    positioned.current = true
    positionedExpanded.current = expanded

    if (entering) {
      handledMotion.current = motionKey
      const side = direction === 1 ? 1 : -1
      element.style.transition = 'none'
      element.style.transform = `translate(${next.x + side * offscreen}px, ${next.y}px)`
      element.style.opacity = '0'
      void element.offsetHeight // commit the start position before transitioning
      element.style.transition = SWITCH_TRANSITION
    }
    element.style.transform = `translate(${next.x}px, ${next.y}px)`
    element.style.opacity = ''
  }, [focused, expanded, leaving, entering, motion, direction])

  return (
    <section ref={cardRef} className={classes}>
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
      {focused && cardIndex > 0 && (
        <button
          type="button"
          className="pipeline-nav pipeline-nav-prev"
          aria-label="上一张卡片"
          title="上一张（←）"
          onClick={focus.prev}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" />
          </svg>
        </button>
      )}
      {focused && cardIndex < CARD_IDS.length - 1 && (
        <button
          type="button"
          className="pipeline-nav pipeline-nav-next"
          aria-label="下一张卡片"
          title="下一张（→）"
          onClick={focus.next}
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
      )}
    </section>
  )
}
