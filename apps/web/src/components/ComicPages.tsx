import { useState } from 'react'
import { S2_LAYOUTS, type ComicPanel, type ComicProject } from '../lib/comicStore'
import { useCardFocus } from './CardFocus'
import { GenerationProgress } from './GenerationProgress'
import { ComicPageCard } from './ComicPageCard'
import { Icon } from './Icon'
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
}

/** S2 body: choose this page's layout, then lay the approved story into panels. */
export function ComicPages({
  project, busy, error, runId, estimateMs, operationLabel, showProgress, onStop,
  onGenerate, onRegenerate, onApprove, onRemove, onEditPanel,
}: Props) {
  const [draft, setDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const cardFocus = useCardFocus()
  const page = project.pages[0]
  const regenerate = !!page
  // Follow the generated layout unless the user just picked a different one.
  // TEMP: default one page / one panel; card 04 is hidden for now.
  const layout = draft || page?.layout || 'single'
  const approved = page?.status === 'approved'

  // Approving the only page opens S3 when this card is enlarged.
  const approve = (pageId: string) => {
    onApprove(pageId)
    if (cardFocus.focusedId === 'pages') cardFocus.advanceTo('prompts')
  }

  // Keep the picked layout while generating: clearing it here would snap the
  // dropdown back to the default (or the previously generated layout) until
  // the async call finishes, and lose the choice entirely if it fails.
  const run = (again: boolean) => {
    if (again) onRegenerate(project, layout)
    else onGenerate(project, layout)
  }

  return (
    <div className="comic-pages-body">
      <div className="pages-controls">
        <div className="pages-controls-left">
          <select
            value={layout}
            disabled={busy}
            aria-label="版式"
            onChange={(event) => setDraft(event.target.value)}
          >
            {S2_LAYOUTS.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
          <button
            type="button"
            className="btn small"
            disabled={busy}
            onClick={() => run(regenerate)}
          >
            {showProgress ? '生成中…' : regenerate ? '重新分格' : '生成本页分格'}
          </button>
        </div>
        {page && (
          <div className="pages-controls-right">
            {confirmDelete ? (
              <div className="segment-delete-confirm">
                <span>确认删除第 {page.index} 页？删除后不可恢复。</span>
                <button type="button" className="btn small ghost" onClick={() => setConfirmDelete(false)}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  disabled={busy}
                  onClick={() => { onRemove(page.id); setConfirmDelete(false) }}
                >
                  确认删除
                </button>
              </div>
            ) : (
              <>
                <strong className="segment-meta page-item-meta">
                  {`v${page.version} · ${page.panels.length} 格`}
                </strong>
                <span className={`pill status-${approved ? 'approved' : 'review'}`}>
                  {approved ? '已通过' : '待审核'}
                </span>
                <div className="item-head-actions">
                  <button
                    type="button"
                    className="btn small"
                    disabled={busy || approved}
                    onClick={() => approve(page.id)}
                  >
                    下一步
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`删除第 ${page.index} 页`}
                    disabled={busy}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {error && !busy && <p className="comic-error-inline">{error}</p>}
      {showProgress && (
        <GenerationProgress
          key={runId} label={operationLabel} estimateMs={estimateMs} onStop={onStop}
        />
      )}

      {!page ? (
        <div className="detail-empty pages-empty">
          <p>还没有分页分格</p>
          <span>先在上一卡创作并审核本页故事，选好版式再点「生成本页分格」。</span>
        </div>
      ) : (
        <ol className="page-list">
          <ComicPageCard
            key={`${page.id}:${page.version}`}
            page={page}
            onEditPanel={(panelId, patch) => onEditPanel(page.id, panelId, patch)}
          />
        </ol>
      )}
    </div>
  )
}
