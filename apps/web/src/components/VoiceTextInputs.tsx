import { useRef } from 'react'
import type { MouseEvent } from 'react'
import { useImeEnter } from '../lib/ime'

interface ClearableProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  ariaLabel: string
  maxLength?: number
  onEnter?: () => void
}

function ClearButton({ onClear }: { onClear: (event: MouseEvent<HTMLButtonElement>) => void }) {
  return (
    <button
      type="button"
      className="vs-clear-btn"
      aria-label="清空内容"
      title="清空内容"
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClear}
    >
      ×
    </button>
  )
}

/** Single-line studio input with an inside-right clear button. */
export function ClearableInput({
  value, onChange, placeholder, disabled, ariaLabel, maxLength, onEnter,
}: ClearableProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const ime = useImeEnter()
  const clear = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    onChange('')
    inputRef.current?.focus()
  }
  return (
    <div className="vs-input-wrap">
      <input
        ref={inputRef}
        type="text"
        className="vs-input"
        aria-label={ariaLabel}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        {...ime.imeProps}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (!onEnter || ime.imeConsumesEnter(event)) return
          if (event.key !== 'Enter') return
          event.preventDefault()
          onEnter()
        }}
      />
      {value && !disabled && <ClearButton onClear={clear} />}
    </div>
  )
}

/** Multi-line studio textarea with an inside-right clear button. */
export function ClearableTextarea({
  value, onChange, placeholder, disabled, ariaLabel, rows = 3, maxLength,
}: ClearableProps & { rows?: number }) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const clear = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    onChange('')
    textareaRef.current?.focus()
  }
  return (
    <div className="vs-textarea-wrap">
      <textarea
        ref={textareaRef}
        className="vs-textarea"
        aria-label={ariaLabel}
        rows={rows}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && !disabled && <ClearButton onClear={clear} />}
    </div>
  )
}
