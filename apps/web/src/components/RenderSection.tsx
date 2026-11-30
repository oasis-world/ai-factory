import { useState, type ReactNode } from 'react'
import { ItemHead } from './ItemHead'

interface Props {
  title: ReactNode
  hint?: ReactNode
  action?: ReactNode
  defaultOpen?: boolean
  children: ReactNode
}

/** Independently collapsible block inside a pipeline card. */
export function RenderSection({
  title, hint, action, defaultOpen = true, children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className={`render-section${open ? ' is-open' : ''}`}>
      <ItemHead
        expanded={open}
        onToggle={() => setOpen((value) => !value)}
        title={<strong>{title}</strong>}
        meta={hint}
        actions={action}
      />
      {open && <div className="render-section-body">{children}</div>}
    </section>
  )
}
