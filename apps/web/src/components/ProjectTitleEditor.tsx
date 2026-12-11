import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useImeEnter } from '../lib/ime'

interface Props {
  title: string
  onSave: (title: string) => void
}

/** Comic name on card 02; mirrors ProjectOutlineEditor, single-line. */
export function ProjectTitleEditor({ title, onSave }: Props) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const inputRef = useRef<HTMLInputElement>(null)
  const ime = useImeEnter()

  const begin = () => { setDraft(title); setEditing(true) }
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.trim()) return
    onSave(draft.trim())
    setEditing(false)
  }

  if (!editing) {
    return (
      <p className="overview-value strong">
        {title}
        <button type="button" className="overview-outline-edit" onClick={begin}>编辑</button>
      </p>
    )
  }

  return (
    <form className="overview-outline-form" onSubmit={save}>
      <div className="input-wrap">
        <input
          {...ime.imeProps}
          ref={inputRef}
          autoFocus
          maxLength={200}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (ime.imeConsumesEnter(event)) event.preventDefault() }}
          aria-label="漫画名字"
          placeholder="例如：雨夜的机械猫"
        />
        {draft && (
          <button
            type="button"
            className="clear-btn"
            aria-label="清空漫画名字"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => { setDraft(''); inputRef.current?.focus() }}
          >
            ×
          </button>
        )}
      </div>
      <div className="overview-outline-actions">
        <button type="button" className="btn small ghost" onClick={() => setEditing(false)}>取消</button>
        <button type="submit" className="btn small" disabled={!draft.trim()}>保存</button>
      </div>
    </form>
  )
}
