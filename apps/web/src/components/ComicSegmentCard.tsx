import { useState } from 'react'
import type { ComicSegment } from '../lib/comicStore'
import { GenerationProgress } from './GenerationProgress'

interface Props {
  segment: ComicSegment
  index: number
  /** Overrides the default "第 N 段" title in the merged one-page card. */
  label?: string
  busy: boolean
  error: string
  runId: number
  estimateMs: number
  operationLabel: string
  showProgress: boolean
  /** Only ask before wiping downstream work when 04/05 actually have content. */
  needsRegenConfirm?: boolean
  onStop: () => void
  /** Approve and save the textarea's current text in one step. */
  onApprove: (id: string, text: string) => void
  onRegenerate: (id: string) => void
}

/** One approved-or-pending prose segment with inline review actions. */
export function ComicSegmentCard({
  segment, index, label, busy, error, runId, estimateMs, operationLabel, showProgress,
  needsRegenConfirm = false, onStop, onApprove, onRegenerate,
}: Props) {
  const [text, setText] = useState(segment.text)
  const [confirmRegen, setConfirmRegen] = useState(false)
  const approved = segment.status === 'approved'
  // Re-editing an approved story: the textarea starts from the approved text,
  // so 下一步 stays disabled until the text actually differs — then it
  // re-approves the edit and advances, same as a first approval.
  const dirty = text !== segment.text

  return (
    <li className="comic-segment">
      <div className="item-head-row">
        <strong className="segment-static-title">{label ?? `第 ${index + 1} 段`}</strong>
      </div>
      <textarea rows={7} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="segment-actions">
        <button
          type="button"
          className="btn small ghost segment-action-equal"
          disabled={busy}
          onClick={() => needsRegenConfirm ? setConfirmRegen(true) : onRegenerate(segment.id)}
        >
          重新生成
        </button>
        <button
          type="button" className="btn small segment-action-equal"
          disabled={busy || !text.trim() || (approved && !dirty)}
          onClick={() => onApprove(segment.id, text.trim())}
        >
          下一步
        </button>
      </div>
      {confirmRegen && (
        <div className="regen-confirm" role="alert">
          <span>重新生成将清空本页下游的提示词和已生成图片，其他页面不受影响，确定继续吗？</span>
          <button type="button" className="btn small ghost" disabled={busy} onClick={() => setConfirmRegen(false)}>
            取消
          </button>
          <button
            type="button" className="btn small danger" disabled={busy}
            onClick={() => { setConfirmRegen(false); onRegenerate(segment.id) }}
          >
            确认
          </button>
        </div>
      )}
      {error && <p className="comic-error-inline">{error}</p>}
      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}
    </li>
  )
}
