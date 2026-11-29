import { useState } from 'react'
import { approvedPages, type ComicPanel, type ComicProject } from '../lib/comicStore'
import { GenerationProgress } from './GenerationProgress'
import { ComicPageCard } from './ComicPageCard'
import '../styles/comic-pages.css'

interface Props {
  project: ComicProject
  busy: boolean
  error: string
  runId: number
  estimateMs: number
  operationLabel: string
  showProgress: boolean
  onStop: () => void
  onGenerate: (project: ComicProject, pageCount: number) => void
  onRegenerate: (project: ComicProject, pageCount: number) => void
  onApprove: (pageId: string) => void
  onRemove: (pageId: string) => void
  onEditPanel: (pageId: string, panelId: string, patch: Partial<ComicPanel>) => void
  onSetLayout: (pageId: string, layout: string) => void
}

export function ComicPages({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onGenerate, onRegenerate, onApprove, onRemove, onEditPanel, onSetLayout,
}: Props) {
  const [pageCount, setPageCount] = useState('3')
  const [warning, setWarning] = useState('')
  const approved = approvedPages(project).length

  const run = (regenerate: boolean) => {
    const count = Number(pageCount)
    if (!Number.isInteger(count) || count < 1 || count > 12) {
      setWarning('目标页数需要是 1～12 之间的整数。')
      return
    }
    setWarning('')
    if (regenerate) onRegenerate(project, count)
    else onGenerate(project, count)
  }

  return (
    <div className="comic-pages-body">
      <div className="pages-controls">
        <label className="field-label">目标页数
          <input
            type="number"
            min={1}
            max={12}
            value={pageCount}
            disabled={busy}
            onChange={(event) => { setPageCount(event.target.value); setWarning('') }}
          />
        </label>
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() => run(project.pages.length > 0)}
        >
          {showProgress ? '生成中…' : project.pages.length ? '重新分页' : '生成分页分格'}
        </button>
      </div>

      {warning && <p className="comic-warning">{warning}</p>}
      {error && !busy && <p className="comic-error-inline">{error}</p>}
      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}

      {project.pages.length === 0 ? (
        <div className="detail-empty pages-empty">
          <p>还没有分页分格</p>
          <span>先在 S1 审核通过正文段落，再点「生成分页分格」。</span>
        </div>
      ) : (
        <ol className="page-list">
          {project.pages.map((page) => (
            <ComicPageCard
              key={`${page.id}:${page.version}`}
              page={page}
              busy={busy}
              onApprove={() => onApprove(page.id)}
              onRemove={() => onRemove(page.id)}
              onEditPanel={(panelId, patch) => onEditPanel(page.id, panelId, patch)}
              onSetLayout={(layout) => onSetLayout(page.id, layout)}
            />
          ))}
        </ol>
      )}

      {project.pages.length > 0 && (
        <p className="pages-summary">
          已通过 {approved}/{project.pages.length} 页 · 通过的页面供 S3 分镜提示词使用
        </p>
      )}
    </div>
  )
}
