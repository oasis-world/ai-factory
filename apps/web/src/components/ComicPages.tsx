import { useState } from 'react'
import { approvedPages, S2_LAYOUTS, type ComicPanel, type ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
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
  onGenerate: (project: ComicProject, layout: string) => void
  onRegenerate: (project: ComicProject, layout: string) => void
  onApprove: (pageId: string) => void
  onRemove: (pageId: string) => void
  onEditPanel: (pageId: string, panelId: string, patch: Partial<ComicPanel>) => void
  onSetLayout: (pageId: string, layout: string) => void
}

/** S2 body: choose this page's layout, then lay the approved story into panels. */
export function ComicPages({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onGenerate, onRegenerate, onApprove, onRemove, onEditPanel, onSetLayout,
}: Props) {
  const [draft, setDraft] = useState('')
  const cardFocus = useCardFocus()
  const approved = approvedPages(project).length
  const regenerate = project.pages.length > 0
  // Follow the generated layout unless the user just picked a different one.
  const layout = draft || project.pages[0]?.layout || 'grid4'

  // Approving the only page opens S3 when this card is enlarged.
  const approve = (pageId: string) => {
    onApprove(pageId)
    if (cardFocus.focusedId === 'pages') cardFocus.advanceTo('prompts')
  }

  const run = (again: boolean) => {
    if (again) onRegenerate(project, layout)
    else onGenerate(project, layout)
    setDraft('')
  }

  return (
    <div className="comic-pages-body">
      <div className="pages-controls">
        <label className="field-label">本页版式
          <select value={layout} disabled={busy} onChange={(event) => setDraft(event.target.value)}>
            {S2_LAYOUTS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="btn small"
          disabled={busy}
          onClick={() => run(regenerate)}
        >
          {showProgress ? '生成中…' : regenerate ? '重新分格' : '生成本页分格'}
        </button>
      </div>
      <p className="deliver-note">每条流水线只出一页 · 改动版式后重新分格即可生效</p>

      {error && !busy && <p className="comic-error-inline">{error}</p>}
      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}

      {project.pages.length === 0 ? (
        <div className="detail-empty pages-empty">
          <p>还没有分页分格</p>
          <span>先在上一卡创作并审核本页故事，选好版式再点「生成本页分格」。</span>
        </div>
      ) : (
        <ol className="page-list">
          {project.pages.map((page) => (
            <ComicPageCard
              key={`${page.id}:${page.version}`}
              page={page}
              busy={busy}
              onApprove={() => approve(page.id)}
              onRemove={() => onRemove(page.id)}
              onEditPanel={(panelId, patch) => onEditPanel(page.id, panelId, patch)}
              onSetLayout={(value) => onSetLayout(page.id, value)}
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
