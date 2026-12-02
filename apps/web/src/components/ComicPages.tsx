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
  onGenerate: (project: ComicProject) => void
  onRegenerate: (project: ComicProject) => void
  onApprove: (pageId: string) => void
  onRemove: (pageId: string) => void
  onEditPanel: (pageId: string, panelId: string, patch: Partial<ComicPanel>) => void
  onSetLayout: (pageId: string, layout: string) => void
}

/** S2 body: lay this page's approved story out into panels. Always one page. */
export function ComicPages({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onGenerate, onRegenerate, onApprove, onRemove, onEditPanel, onSetLayout,
}: Props) {
  const approved = approvedPages(project).length
  const regenerate = project.pages.length > 0

  return (
    <div className="comic-pages-body">
      <div className="pages-controls">
        <span className="field-label-text">每条流水线只出一页 · 版式在下方页面卡片里选</span>
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() => regenerate ? onRegenerate(project) : onGenerate(project)}
        >
          {showProgress ? '生成中…' : regenerate ? '重新分格' : '生成本页分格'}
        </button>
      </div>

      {error && !busy && <p className="comic-error-inline">{error}</p>}
      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}

      {project.pages.length === 0 ? (
        <div className="detail-empty pages-empty">
          <p>还没有分页分格</p>
          <span>先在上一卡创作并审核本页故事，再点「生成本页分格」。</span>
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
          本页分格已通过 {approved}/{project.pages.length} · 供 S3 分镜提示词使用
        </p>
      )}
    </div>
  )
}
