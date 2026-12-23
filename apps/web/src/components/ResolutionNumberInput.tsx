import { useState, type KeyboardEvent } from 'react'
import { useImeEnter } from '../lib/ime'

interface Props {
  value: number
  onCommit: (value: number) => void
  ariaLabel: string
  className?: string
  format?: (value: number) => string
  inputMode?: 'numeric' | 'decimal'
}

/**
 * Text-backed numeric field: typing stays free-form until blur/Enter, then the
 * parent normalizes the value and the displayed text snaps to its result.
 */
export function ResolutionNumberInput({
  value, onCommit, ariaLabel, className = '', format, inputMode = 'numeric',
}: Props) {
  const ime = useImeEnter()
  const text = format ? format(value) : String(value)
  const [draft, setDraft] = useState<string | null>(null)

  const commit = () => {
    if (draft === null) return
    const trimmed = draft.trim()
    const parsed = Number(trimmed)
    setDraft(null)
    if (!trimmed || !Number.isFinite(parsed)) return
    onCommit(parsed)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (ime.imeConsumesEnter(event)) return
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
      event.currentTarget.blur()
    } else if (event.key === 'Escape') {
      event.stopPropagation()
      setDraft(null)
      event.currentTarget.blur()
    }
  }

  return (
    <input
      {...ime.imeProps}
      type="text"
      inputMode={inputMode}
      className={className}
      aria-label={ariaLabel}
      value={draft ?? text}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={commit}
      onKeyDown={onKeyDown}
      autoComplete="off"
      spellCheck={false}
    />
  )
}
