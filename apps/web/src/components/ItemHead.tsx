import type { ReactNode } from 'react'
import { Icon } from './Icon'

interface Props {
  expanded: boolean
  onToggle: () => void
  title: ReactNode
  meta?: ReactNode
  status?: ReactNode
  actions?: ReactNode
}

/**
 * Standard header for every collapsible item inside a pipeline card.
 * The whole title area toggles; the arrow sits at the far right. Action
 * buttons are siblings (never nested) so their clicks stay independent.
 */
export function ItemHead({
  expanded, onToggle, title, meta, status, actions,
}: Props) {
  return (
    <div className="item-head-row">
      <button
        type="button"
        className="item-head-toggle"
        aria-expanded={expanded}
        onClick={onToggle}
      >
        {title}
        {meta && <span className="segment-meta">{meta}</span>}
        {status}
      </button>
      {actions && <div className="item-head-actions">{actions}</div>}
      <button
        type="button"
        className="item-head-arrow"
        aria-expanded={expanded}
        aria-label={expanded ? '收起' : '展开'}
        title={expanded ? '收起' : '展开'}
        onClick={onToggle}
      >
        <span className={`collapse-arrow${expanded ? '' : ' collapsed'}`}>
          <Icon name="arrow" size={16} />
        </span>
      </button>
    </div>
  )
}
