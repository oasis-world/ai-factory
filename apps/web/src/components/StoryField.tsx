import { useRef, type MouseEvent } from 'react'
import { useImeEnter } from '../lib/ime'

interface InputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  ariaLabel: string
  maxLength?: number
  autoFocus?: boolean
  onEnter?: () => void
}

/** Single-line input with an inside-right clear button and IME-safe Enter. */
export function StoryClearableInput({
  value, onChange, placeholder, disabled, ariaLabel, maxLength, autoFocus, onEnter,
}: InputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const ime = useImeEnter()
  const clear = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    onChange('')
    inputRef.current?.focus()
  }
  return (
    <div className="story-input-wrap">
      <input
        ref={inputRef}
        type="text"
        className="story-input"
        aria-label={ariaLabel}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        autoFocus={autoFocus}
        {...ime.imeProps}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (ime.imeConsumesEnter(event)) return
          if (event.key !== 'Enter' || !onEnter) return
          event.preventDefault()
          onEnter()
        }}
      />
      {value && !disabled && (
        <button
          type="button"
          className="story-clear-btn"
          aria-label="清空内容"
          title="清空内容"
          onMouseDown={(event) => event.preventDefault()}
          onClick={clear}
        >
          ×
        </button>
      )}
    </div>
  )
}

interface TextareaProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  ariaLabel: string
  rows?: number
  maxLength?: number
  clearable?: boolean
}

/** Multi-line input with an inside-right clear button (opt-out via `clearable`). */
export function StoryClearableTextarea({
  value, onChange, placeholder, disabled, ariaLabel, rows = 4, maxLength, clearable = true,
}: TextareaProps) {
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const clear = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    onChange('')
    areaRef.current?.focus()
  }
  return (
    <div className={`story-textarea-wrap${clearable ? '' : ' is-no-clear'}`}>
      <textarea
        ref={areaRef}
        className="story-textarea"
        aria-label={ariaLabel}
        rows={rows}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
      />
      {clearable && value && !disabled && (
        <button
          type="button"
          className="story-clear-btn"
          aria-label="清空内容"
          title="清空内容"
          onMouseDown={(event) => event.preventDefault()}
          onClick={clear}
        >
          ×
        </button>
      )}
    </div>
  )
}
