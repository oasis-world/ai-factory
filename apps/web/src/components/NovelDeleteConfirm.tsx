import { createPortal } from 'react-dom'
import type { CommunityFillin } from '../lib/comicFillins'

interface Props {
  fillin: CommunityFillin
  busy: boolean
  error: string
  onCancel: () => void
  onConfirm: () => void
}

/** Deleting is irreversible: preview the post and require an explicit confirm. */
export function NovelDeleteConfirm({ fillin, busy, error, onCancel, onConfirm }: Props) {
  const preview = fillin.text.trim()
  return createPortal(
    <div
      className="novel-confirm-overlay"
      onClick={(event) => { if (event.target === event.currentTarget && !busy) onCancel() }}
    >
      <div className="novel-confirm-card" role="alertdialog" aria-label="确认删除补写">
        <h3>删除这篇补写？</h3>
        <p className="novel-confirm-preview">
          {preview.length > 100 ? `${preview.slice(0, 100)}…` : preview}
        </p>
        <ul>
          <li>删除后将从社区投稿中移除，其他玩家无法再看到或点赞。</li>
          <li>删除不可恢复。</li>
          {fillin.status === 'adopted' && (
            <li>这篇补写已入选为正式故事，删除投稿不会撤销小说中的正式故事。</li>
          )}
        </ul>
        {error && <p className="novel-confirm-error">{error}</p>}
        <div className="novel-confirm-actions">
          <button
            type="button" className="btn small ghost" disabled={busy}
            autoFocus onClick={onCancel}
          >
            取消
          </button>
          <button
            type="button" className="btn small novel-confirm-danger" disabled={busy}
            onClick={onConfirm}
          >
            {busy ? '删除中…' : '确认删除'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
