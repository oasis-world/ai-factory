import { createPortal } from 'react-dom'
import type { ConfirmState } from '../lib/useConfirmPopover'

interface Props {
  state: ConfirmState | null
  message: string
  confirmLabel?: string
  onCancel: () => void
  onConfirm: (id: string) => void
}

/** Body-portal confirmation popover shared by Voice Studio delete buttons. */
export function ConfirmPopover({
  state, message, confirmLabel = '删除', onCancel, onConfirm,
}: Props) {
  if (!state) return null
  return createPortal(
    <div
      className={`confirm-popover${state.above ? ' is-above' : ''}`}
      style={{ left: state.left, top: state.top }}
      role="dialog"
      aria-label={message}
    >
      <span>{message}</span>
      <div className="confirm-popover-actions">
        <button type="button" className="confirm-popover-btn" onClick={onCancel}>
          取消
        </button>
        <button
          type="button"
          className="confirm-popover-btn danger"
          onClick={() => onConfirm(state.id)}
        >
          {confirmLabel}
        </button>
      </div>
    </div>,
    document.body,
  )
}
