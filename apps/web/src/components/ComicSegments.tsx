import { useState } from 'react'
import type { ComicProject, ComicSegment } from '../lib/comicStore'
import { novelText } from '../lib/comicStore'
import { GenerationProgress } from './GenerationProgress'
import { Icon } from './Icon'

interface Props {
  project: ComicProject
  busy: boolean
  error: string
  runId: number
  estimateMs: number
  operationLabel: string
  showProgress: boolean
  onStop: () => void
  activeSegmentId: string | null
  onApprove: (segmentId: string) => void
  onEdit: (segmentId: string, text: string) => void
  onRegenerate: (segmentId: string) => void
  onRemove: (segmentId: string) => void
}

function SegmentCard({
  segment, index, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onApprove, onEdit, onRegenerate, onRemove,
}: {
  segment: ComicSegment
  index: number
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
}) {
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
      <button
        type="button"
        className={`segment-head segment-head-toggle${expanded ? '' : ' is-collapsed'}`}
        aria-expanded={expanded}
        title={expanded ? '点击收起本段' : '点击展开本段'}
        onClick={() => setExpanded((value) => !value)}
      >
        <strong>第 {index + 1} 段</strong>
        <span className="segment-meta">v{segment.version} · {segment.model}</span>
        <span className={`pill status-${approved ? 'done' : 'review'}`}>
          {approved ? '已通过' : '待审核'}
        </span>
        <span className={`collapse-arrow${expanded ? ' collapsed' : ''}`}>
          <Icon name="arrow" size={16} />
        </span>
      </button>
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

export function ComicSegments({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  activeSegmentId, onApprove, onEdit, onRegenerate, onRemove,
}: Props) {
  const novel = novelText(project)
  return (
    <div className="comic-segments-body">
      {error && !activeSegmentId && <p className="comic-error-inline">{error}</p>}
      {project.segments.length === 0 ? (
        <div className="detail-empty">
          <span className="empty-icon"><Icon name="comic" size={30} /></span>
          <p>还没有正文段落</p>
          <span>在第 3 步点击「生成开篇正文」，S1 会把大纲扩写成中文小说。</span>
        </div>
      ) : (
        <ol className="segments">
          {project.segments.map((segment, index) => (
            <SegmentCard
              key={`${segment.id}:${segment.version}`}
              segment={segment}
              index={index}
              busy={busy}
              error={segment.id === activeSegmentId ? error : ''}
              runId={runId}
              estimateMs={estimateMs}
              operationLabel={operationLabel}
              showProgress={showProgress && segment.id === activeSegmentId}
              onStop={onStop}
              onApprove={onApprove}
              onEdit={onEdit}
              onRegenerate={onRegenerate}
              onRemove={onRemove}
            />
          ))}
        </ol>
      )}

      {novel && (
        <details className="novel-preview">
          <summary>小说全文（{novel.length} 字）· 供 S2 分镜使用</summary>
          <pre>{novel}</pre>
        </details>
      )}
    </div>
  )
}
