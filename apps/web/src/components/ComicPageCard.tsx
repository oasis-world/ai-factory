import { useState } from 'react'
import { S2_LAYOUTS, type ComicPage, type ComicPanel } from '../lib/comicStore'
import { Icon } from './Icon'
import { PanelEditModal } from './PanelEditModal'

interface Props {
  page: ComicPage
  busy: boolean
  onApprove: () => void
  onRemove: () => void
  onEditPanel: (panelId: string, patch: Partial<ComicPanel>) => void
  onSetLayout: (layout: string) => void
}

export function ComicPageCard({
  page, busy, onApprove, onRemove, onEditPanel, onSetLayout,
}: Props) {
  const [expanded, setExpanded] = useState(true)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editingPanelId, setEditingPanelId] = useState<string | null>(null)
  const approved = page.status === 'approved'
  const editingPanel = page.panels.find((panel) => panel.id === editingPanelId)

  return (
    <li className="comic-page-item">
      <div className="page-item-head">
        <button
          type="button"
          className="page-collapse"
          aria-expanded={expanded}
          aria-label={expanded ? `收起第 ${page.index} 页` : `展开第 ${page.index} 页`}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className={`collapse-arrow${expanded ? '' : ' collapsed'}`}>
            <Icon name="arrow" size={16} />
          </span>
        </button>
        <strong>第 {page.index} 页</strong>
        <span className="segment-meta">v{page.version} · {page.panels.length} 格</span>
        <select
          className="page-layout-select"
          value={page.layout}
          disabled={busy || approved}
          aria-label={`第 ${page.index} 页版式`}
          onChange={(event) => onSetLayout(event.target.value)}
        >
          {S2_LAYOUTS.map((layout) => (
            <option key={layout.id} value={layout.id}>{layout.label}</option>
          ))}
        </select>
        <span className={`pill status-${approved ? 'done' : 'review'}`}>
          {approved ? '已通过' : '待审核'}
        </span>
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
      ) : expanded ? (
        <>
          <div className={`page-preview layout-${page.layout}`}>
            {page.panels.map((panel, index) => (
              <div key={panel.id} className={`page-panel shape-${panel.shape}`}>
                <span className="panel-index">格 {index + 1}</span>
                <span className="panel-note">{panel.note || '（无画面提示）'}</span>
                {panel.dialogue && <span className="panel-dialogue">「{panel.dialogue}」</span>}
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
        </>
      ) : null}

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
