import { useEffect, useRef } from 'react'
import { useImeEnter } from '../lib/ime'

interface Props {
  value: string
  onChange: (value: string) => void
  onCommit: () => void
  onCancel: () => void
}

/** Inline rename field with IME-safe Enter and Escape to cancel. */
export function VoiceRenameInput({ value, onChange, onCommit, onCancel }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef(false)
  const ime = useImeEnter()

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const commit = () => {
    if (cancelRef.current) return
    onCommit()
  }

  return (
    <input
      ref={inputRef}
      className="vs-voice-rename-input"
      aria-label="音色名称"
      maxLength={40}
      value={value}
      {...ime.imeProps}
      onChange={(event) => onChange(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (ime.imeConsumesEnter(event)) return
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          cancelRef.current = true
          onCancel()
        }
      }}
    />
  )
}
