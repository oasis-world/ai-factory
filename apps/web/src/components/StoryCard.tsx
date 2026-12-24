import { useState, type ReactNode } from 'react'
import { useStoryCardFocus } from '../lib/storyCardFocus'
import { Icon, type IconName } from './Icon'

interface Props {
  cardId: string
  domId?: string
  step?: string
  icon?: IconName
  title: string
  hint: string
  className?: string
  children: ReactNode
}

/** Collapsible Story Studio card: header toggles content, focus icon centres it. */
export function StoryCard({
  cardId, domId, step, icon, title, hint, className = '', children,
}: Props) {
  const focus = useStoryCardFocus()
  const [expanded, setExpanded] = useState(true)
  const focused = focus.focusedId === cardId
  const index = focus.visibleIds.indexOf(cardId)

  // Enlarging always reveals the content first.
  if (focused && !expanded) setExpanded(true)

  const toggle = () => setExpanded((value) => !value)
  const classes = [
    'story-card', className,
    expanded || focused ? 'is-expanded' : '',
    focused ? 'is-focused' : '',
  ].filter(Boolean).join(' ')

  return (
    <article
      id={domId}
      className={classes}
      data-card-id={cardId}
      style={focused && focus.focusWidth ? { width: `${focus.focusWidth}px` } : undefined}
      role={focused ? 'dialog' : undefined}
      aria-modal={focused ? true : undefined}
      aria-label={focused ? title : undefined}
    >
        <div className="story-card-head">
          <button
            type="button"
            className="story-card-toggle"
            aria-expanded={expanded || focused}
            onClick={focused ? undefined : toggle}
          >
            {step ? (
              <span className="story-step">{step}</span>
            ) : icon ? (
              <span className="story-step story-step-icon"><Icon name={icon} size={17} /></span>
            ) : null}
            <span className="story-card-titles">
              <span className="story-card-title">{title}</span>
              <span className="story-card-hint">{hint}</span>
            </span>
          </button>
          <button
            type="button"
            className="story-focus-btn"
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
            className="story-card-chevron-btn"
            aria-expanded={expanded || focused}
            aria-label={expanded ? `收起${title}` : `展开${title}`}
            title={expanded ? '收起' : '展开'}
            onClick={toggle}
          >
            <svg className="story-chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M5 9l7 7 7-7" />
            </svg>
          </button>
        </div>

        <div className="story-card-fold">
          <div className="story-card-body">
            <div className="story-card-content">{children}</div>
          </div>
        </div>

        {focused && index > 0 && (
          <button
            type="button"
            className="story-nav story-nav-prev"
            aria-label="上一张卡片"
            title="上一张（←）"
            onClick={focus.prev}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
        )}
        {focused && index >= 0 && index < focus.visibleIds.length - 1 && (
          <button
            type="button"
            className="story-nav story-nav-next"
            aria-label="下一张卡片"
            title="下一张（→）"
            onClick={focus.next}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
        )}
      </article>
  )
}
