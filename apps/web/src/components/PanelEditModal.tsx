import { useState } from 'react'
import type { ComicPanel } from '../lib/comicStore'

interface Props {
  panel: ComicPanel
  panelIndex: number
  pageIndex: number
  onSave: (patch: Partial<ComicPanel>) => void
  onClose: () => void
}

/** Compact modal for editing one panel's text, dialogue and visual note. */
export function PanelEditModal({ panel, panelIndex, pageIndex, onSave, onClose }: Props) {
  const [text, setText] = useState(panel.text)
  const [dialogue, setDialogue] = useState(panel.dialogue)
  const [note, setNote] = useState(panel.note)

  return (
    <div className="panel-modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="panel-modal"
        role="dialog"
        aria-label={`编辑第 ${pageIndex} 页第 ${panelIndex} 格`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-modal-head">
          <div>
            <h3>编辑分格文案</h3>
            <p>第 {pageIndex} 页 · 第 {panelIndex} 格</p>
          </div>
          <button type="button" className="btn small ghost" onClick={onClose}>关闭</button>
        </div>

        <label className="field-label">旁白
          <textarea rows={4} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <label className="field-label">对白
          <input value={dialogue} placeholder="没有对白可留空" onChange={(event) => setDialogue(event.target.value)} />
        </label>
        <label className="field-label">画面提示
          <textarea rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>

        <div className="panel-modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>取消</button>
          <button
            type="button"
            className="btn"
            onClick={() => { onSave({ text, dialogue, note }); onClose() }}
          >
            保存文案
          </button>
        </div>
      </section>
    </div>
  )
}
