import { useState } from 'react'
import type { ComicPage, ComicPanel } from '../lib/comicStore'
import { PanelEditModal } from './PanelEditModal'

interface Props {
  page: ComicPage
  onEditPanel: (panelId: string, patch: Partial<ComicPanel>) => void
}

/** One paginated page: layout preview and per-panel text editing. */
export function ComicPageCard({ page, onEditPanel }: Props) {
  const [editingPanelId, setEditingPanelId] = useState<string | null>(null)
  const editingPanel = page.panels.find((panel) => panel.id === editingPanelId)

  return (
    <li className="comic-page-item">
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
