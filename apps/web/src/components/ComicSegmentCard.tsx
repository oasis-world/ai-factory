import { useState } from 'react'
import type { ComicSegment } from '../lib/comicStore'
import { GenerationProgress } from './GenerationProgress'
import { Icon } from './Icon'
import { ItemHead } from './ItemHead'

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
  onStop: () => void
  onApprove: (id: string) => void
  onEdit: (id: string, text: string) => void
  onRegenerate: (id: string) => void
  onRemove: (id: string) => void
}

/** One approved-or-pending prose segment with inline review actions. */
export function ComicSegmentCard({
  segment, index, label, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onApprove, onEdit, onRegenerate, onRemove,
}: Props) {
  const [text, setText] = useState(segment.text)
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(true)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const approved = segment.status === 'approved'

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <li className="comic-segment">
      <ItemHead
        expanded={expanded}
        onToggle={() => setExpanded((value) => !value)}
        title={<strong>{label ?? `第 ${index + 1} 段`}</strong>}
        meta={`v${segment.version} · ${segment.model}`}
        status={
          <span className={`pill status-${approved ? 'done' : 'review'}`}>
            {approved ? '已通过' : '待审核'}
          </span>
        }
      />
      {expanded && (
        <>
          <textarea rows={7} value={text} onChange={(event) => setText(event.target.value)} />
          {confirmDelete ? (
            <div className="segment-delete-confirm">
              <span>确认删除第 {index + 1} 段？删除后不可恢复。</span>
              <button type="button" className="btn small ghost" onClick={() => setConfirmDelete(false)}>
                取消
              </button>
              <button
                type="button"
                className="btn small danger"
                disabled={busy}
                onClick={() => onRemove(segment.id)}
              >
                确认删除
              </button>
            </div>
          ) : (
            <div className="segment-actions">
              <button
                type="button"
                className="copy-btn"
                disabled={!text}
                onClick={copy}
                aria-label="复制本段正文"
              >
                <Icon name={copied ? 'check' : 'copy'} size={14} /> {copied ? '已复制' : '复制'}
              </button>
              <button
                type="button"
                className="btn small ghost"
                disabled={busy || text.trim() === segment.text}
                onClick={() => onEdit(segment.id, text.trim())}
              >
                保存为新版本
              </button>
              <button
                type="button"
                className="btn small ghost"
                disabled={busy}
                onClick={() => onRegenerate(segment.id)}
              >
                重新生成
              </button>
              <button
                type="button"
                className="btn small"
                disabled={busy || approved || !text.trim()}
                onClick={() => { if (text.trim() !== segment.text) onEdit(segment.id, text.trim()); onApprove(segment.id) }}
              >
                通过
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="删除本段"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                <Icon name="trash" size={16} />
              </button>
            </div>
          )}
          {error && <p className="comic-error-inline">{error}</p>}
          {showProgress && (
            <GenerationProgress
              key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
            />
          )}
        </>
      )}
    </li>
  )
}
