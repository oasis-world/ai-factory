import { useState } from 'react'
import type { ComicPage, ComicPanel } from '../lib/comicStore'
import { Icon } from './Icon'
import { PanelEditModal } from './PanelEditModal'

interface Props {
  page: ComicPage
  busy: boolean
  onApprove: () => void
  onRemove: () => void
  onEditPanel: (panelId: string, patch: Partial<ComicPanel>) => void
}

/** One paginated page: static header, layout preview and review actions. */
export function ComicPageCard({ page, busy, onApprove, onRemove, onEditPanel }: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editingPanelId, setEditingPanelId] = useState<string | null>(null)
  const approved = page.status === 'approved'
  const editingPanel = page.panels.find((panel) => panel.id === editingPanelId)

  return (
    <li className="comic-page-item">
      <div className="item-head-row">
        <strong className="segment-meta page-item-meta">
          {`v${page.version} · ${page.panels.length} 格`}
        </strong>
        <span className={`pill status-${approved ? 'approved' : 'review'}`}>
          {approved ? '已通过' : '待审核'}
        </span>
        <div className="item-head-actions">
          <button type="button" className="btn small" disabled={busy || approved} onClick={onApprove}>
            通过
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
      </div>

      {confirmDelete ? (
        <div className="segment-delete-confirm">
          <span>确认删除第 {page.index} 页？删除后不可恢复。</span>
          <button type="button" className="btn small ghost" onClick={() => setConfirmDelete(false)}>
            取消
          </button>
          <button type="button" className="btn small danger" disabled={busy} onClick={onRemove}>
            确认删除
          </button>
        </div>
      ) : (
        <div className={`page-preview layout-${page.layout}`}>
          {page.panels.map((panel, index) => (
            <div key={panel.id} className={`page-panel shape-${panel.shape}`}>
              <span className="panel-index">格 {index + 1}</span>
              <span className="panel-note">{panel.note || '（无画面提示）'}</span>
              <button
                type="button"
                className="panel-edit-fab"
                onClick={() => setEditingPanelId(panel.id)}
              >
                编辑文案
              </button>
            </div>
          ))}
        </div>
      )}

      {editingPanel && (
        <PanelEditModal
          panel={editingPanel}
          panelIndex={page.panels.findIndex((panel) => panel.id === editingPanel.id) + 1}
          pageIndex={page.index}
          onSave={(patch) => onEditPanel(editingPanel.id, patch)}
          onClose={() => setEditingPanelId(null)}
        />
      )}
    </li>
  )
}
