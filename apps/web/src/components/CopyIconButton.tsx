import { useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import '../styles/copy-button.css'

interface Props {
  /** Reads the latest text at click time, so edits are always copied fresh. */
  getText: () => string
  label: string
  disabled?: boolean
  className?: string
}

/** Icon-only copy button: swaps to a checkmark, then animates back. */
export function CopyIconButton({ getText, label, disabled, className = 'copy-btn' }: Props) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const handleClick = async () => {
    try {
      await navigator.clipboard.writeText(getText())
    } catch {
      return
    }
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <button
      type="button"
      className={`${className} copy-icon-btn${copied ? ' is-copied' : ''}`}
      disabled={disabled}
      onClick={handleClick}
      aria-label={copied ? `已复制${label}` : label}
      title={copied ? '已复制' : label}
    >
      <span key={copied ? 'check' : 'copy'} className="copy-icon-swap">
        <Icon name={copied ? 'check' : 'copy'} size={14} />
      </span>
    </button>
  )
}
