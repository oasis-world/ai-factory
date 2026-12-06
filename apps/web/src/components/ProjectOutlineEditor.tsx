import { useState } from 'react'
import { useImeEnter } from '../lib/ime'

interface Props {
  outline: string
  onSave: (outline: string) => void
}

/** Project-wide story and worldview; independent from any page's story idea. */
export function ProjectOutlineEditor({ outline, onSave }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(outline)
  const ime = useImeEnter()

  const begin = () => { setDraft(outline); setEditing(true) }
  const save = () => {
    if (!draft.trim()) return
    onSave(draft.trim())
    setEditing(false)
  }

  if (!editing) {
    return (
      <p className="overview-value">
        {outline}
        <button type="button" className="overview-outline-edit" onClick={begin}>编辑</button>
      </p>
    )
  }

  return (
    <div className="overview-outline-form">
      <div className="textarea-wrap">
        <textarea
          {...ime.imeProps}
          onKeyDown={(event) => { if (ime.imeConsumesEnter(event)) event.preventDefault() }}
          rows={4}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="漫画故事"
        />
        {draft && (
          <button
            type="button"
            className="clear-btn overview-outline-clear"
            aria-label="清空漫画故事"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setDraft('')}
          >
            ×
          </button>
        )}
      </div>
      <div className="overview-outline-actions">
        <button type="button" className="btn small ghost" onClick={() => setEditing(false)}>取消</button>
        <button type="button" className="btn small" disabled={!draft.trim()} onClick={save}>保存</button>
      </div>
    </div>
  )
}
