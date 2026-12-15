import {
  useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type ReactNode,
} from 'react'
import { enlargedTransform } from '../lib/cardFocusPosition'
import { useCardFocus } from './CardFocus'
import { ModelChip } from './ModelPicker'
import { PipelinePageLabel } from './PipelinePageLabel'

/** Model selection lives in a modal; LLM stages show a chip (S4 uses ComfyUI). */
const MODEL_CARD_IDS = ['story', 'pages', 'prompts']

/** Slower transition used only while switching between enlarged cards. */
const SWITCH_TRANSITION = 'transform 0.8s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.6s ease'

/** Touch swipe distance that switches enlarged cards on narrow screens. */
const CARD_SWIPE_MIN = 60

interface CardProps {
  cardId: string
  step: number
  title: string
  hint?: string
  expanded: boolean
  onToggle: () => void
  children: ReactNode
}

/** Collapsible stage card that slides to the viewport center when enlarged. */
export function PipelineCard({
  cardId, step, title, hint, expanded, onToggle, children,
}: CardProps) {
  const focus = useCardFocus()
  const cardRef = useRef<HTMLElement>(null)
  const lastCenter = useRef({ x: 0, y: 0 })
  const positioned = useRef(false)
  const positionedExpanded = useRef(false)
  const handledMotion = useRef('')
  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const focused = focus.focusedId === cardId
  const motion = focus.motion
  const leaving = motion?.from === cardId
  const entering = motion?.to === cardId && focused
  const direction = motion?.direction ?? 0
  const cardIndex = focus.visibleIds.indexOf(cardId)
  const classes = [
    'pipeline-card',
    expanded || focused || leaving ? 'is-expanded' : '',
    focused || leaving ? 'is-focused' : '',
  ].filter(Boolean).join(' ')

  // On narrow screens the enlarged card has no prev/next arrows: a
  // horizontal touch swipe on the card switches cards instead (left =
  // next, right = previous). Vertical drags keep scrolling the card body.
  // The switch fires mid-drag once the threshold is crossed: over some
  // controls the browser cancels the gesture right after, before
  // pointerup ever fires.
  const onSwipeStart = (event: ReactPointerEvent<HTMLElement>) => {
    if (!focused || event.pointerType === 'mouse') return
    swipeStart.current = { x: event.clientX, y: event.clientY }
  }
  const onSwipeMove = (event: ReactPointerEvent<HTMLElement>) => {
    if (!focused || event.pointerType === 'mouse' || !swipeStart.current) return
    const dx = event.clientX - swipeStart.current.x
    const dy = event.clientY - swipeStart.current.y
    if (Math.abs(dx) > CARD_SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
      swipeStart.current = null
      if (dx < 0) focus.next()
      else focus.prev()
    }
  }
  const onSwipeEnd = (event: ReactPointerEvent<HTMLElement>) => {
    if (!focused || event.pointerType === 'mouse' || !swipeStart.current) return
    const dx = event.clientX - swipeStart.current.x
    const dy = event.clientY - swipeStart.current.y
    swipeStart.current = null
    if (Math.abs(dx) > CARD_SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) focus.next()
      else focus.prev()
    }
  }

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
    if (entering) {
      element.style.transform = `translate(${next.x}px, ${next.y}px)`
      element.style.opacity = ''
    } else {
      // A re-measure after a slide must snap: the stale 0.8s slide transition
      // here is what makes a just-switched card suddenly move a second time.
      const staleSlide = previousTransition === SWITCH_TRANSITION
      if (staleSlide) element.style.transition = 'none'
      element.style.transform = `translate(${next.x}px, ${next.y}px)`
      element.style.opacity = ''
      if (staleSlide) {
        void element.offsetHeight
        element.style.transition = ''
      }
    }
  }, [focused, expanded, leaving, entering, motion, direction, cardId])

  // Inner sections (e.g. S5's export panel) change the card's height after it
  // has been centred. Re-measure so it stays centred and its body keeps
  // scrolling at the new size.
  useLayoutEffect(() => {
    const element = cardRef.current
    if (!focused || leaving || motion) return
    const content = element?.querySelector<HTMLElement>('.pipeline-card-content')
    if (!content || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      const current = cardRef.current
      if (!current) return
      const previousTransition = current.style.transition
      current.style.transition = 'none'
      const next = enlargedTransform(current)
      lastCenter.current = { x: next.x, y: next.y }
      current.style.transform = `translate(${next.x}px, ${next.y}px)`
      void current.offsetHeight
      // Never restore a stale slide transition after snapping to the centre.
      current.style.transition = previousTransition === SWITCH_TRANSITION ? '' : previousTransition
      positioned.current = true
      positionedExpanded.current = expanded
    })
    observer.observe(content)
    return () => observer.disconnect()
  }, [focused, leaving, motion, expanded, cardId])

  return (
    <section
      ref={cardRef} className={classes} data-card-id={cardId}
      onPointerDown={onSwipeStart}
      onPointerMove={onSwipeMove}
      onPointerUp={onSwipeEnd}
      onPointerCancel={() => { swipeStart.current = null }}
    >
      <div className="pipeline-card-head">
        <button
          type="button"
          className="pipeline-card-toggle"
          aria-expanded={expanded}
          onClick={focused ? undefined : onToggle}
        >
          <span className="pipeline-step">{String(step).padStart(2, '0')}</span>
          <span className="pipeline-card-titles">
            <span className="pipeline-card-title">{title}</span>
            {cardIndex > 1 && focus.pageLabel ? (
              <PipelinePageLabel label={focus.pageLabel} />
            ) : hint ? (
              <span className="pipeline-card-hint">{hint}</span>
            ) : null}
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
          <div className="pipeline-card-content">
            {MODEL_CARD_IDS.includes(cardId) && (
              <div className="pipeline-model-row"><ModelChip /></div>
            )}
            {children}
          </div>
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
      {focused && cardIndex < focus.visibleIds.length - 1 && (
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
