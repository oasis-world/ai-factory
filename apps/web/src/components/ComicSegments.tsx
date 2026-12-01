import { useState } from 'react'
import type { ComicProject } from '../lib/comicStore'
import { novelText } from '../lib/comicStore'
import { ComicSegmentCard } from './ComicSegmentCard'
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
  onGenerate: (project: ComicProject, mode: 'start' | 'continue') => void
}

/** S1 body: generate the first / next prose segment, then review each one. */
export function ComicSegments({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  activeSegmentId, onApprove, onEdit, onRegenerate, onRemove, onGenerate,
}: Props) {
  const [warning, setWarning] = useState('')
  const novel = novelText(project)
  const pendingNumbers = project.segments
    .map((segment, index) => segment.status === 'approved' ? null : index + 1)
    .filter((value): value is number => value !== null)
  // Once any segment exists the next action is a continuation, even if the
  // newly generated segment is still waiting for review.
  const mode = project.segments.length > 0 ? 'continue' : 'start'

  const handleGenerate = () => {
    if (pendingNumbers.length) {
      setWarning(`请先审核通过第 ${pendingNumbers.join('、')} 段正文，再续写下一段。`)
      return
    }
    setWarning('')
    onGenerate(project, mode)
  }

  return (
    <div className="comic-segments-body">
      {project.segments.length === 0 ? (
        <div className="detail-empty">
          <span className="empty-icon"><Icon name="comic" size={30} /></span>
          <p>还没有正文段落</p>
          <span>点击下方「生成开篇正文」，S1 会把大纲扩写成中文小说。</span>
        </div>
      ) : (
        <ol className="segments">
          {project.segments.map((segment, index) => (
            <ComicSegmentCard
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

      <div className="comic-actions is-centered">
        <button
          type="button"
          className="btn"
          disabled={busy || !project.outline.trim()}
          onClick={handleGenerate}
        >
          {showProgress && !activeSegmentId
            ? '生成中…'
            : mode === 'start' ? '生成开篇正文' : '续写下一段'}
        </button>
      </div>
      {warning && <p className="comic-warning">{warning}</p>}
      {error && !activeSegmentId && <p className="comic-error-inline">{error}</p>}
      {showProgress && !activeSegmentId && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}
    </div>
  )
}
