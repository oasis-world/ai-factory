import { useState, type ReactNode } from 'react'
import { Icon } from './Icon'

interface Props {
  title: string
  hint?: string
  action?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}

/** Independently collapsible block inside the S4 card. */
export function RenderSection({ title, hint, action, defaultOpen = true, children }: Props) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className={`render-section${open ? ' is-open' : ''}`}>
      <div className="render-section-head">
        <button
          type="button"
          className="render-section-toggle"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <span className={`collapse-arrow${open ? '' : ' collapsed'}`}>
            <Icon name="arrow" size={14} />
          </span>
          <strong>{title}</strong>
          {hint && <span className="render-section-hint">{hint}</span>}
        </button>
        {action}
      </div>
      {open && <div className="render-section-body">{children}</div>}
    </section>
  )
}
