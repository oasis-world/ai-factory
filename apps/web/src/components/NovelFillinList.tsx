import { useState } from 'react'
import { createPortal } from 'react-dom'
import {
  FILLIN_ADOPT_THRESHOLD, type CommunityFillin,
} from '../lib/comicFillins'
import { UserAvatar } from './UserAvatar'

export function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n+/).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </>
  )
}

/** Fill-ins longer than this start collapsed; a few lines stay visible. */
const COLLAPSE_LIMIT = 200

function statusLabel(fillin: CommunityFillin): string {
  if (fillin.status === 'adopted') return '已入选正式故事'
  if (fillin.status === 'closed') return '已截止'
  const remaining = FILLIN_ADOPT_THRESHOLD - fillin.voteCount
  return remaining > 0 ? `还差 ${remaining} 票入选` : '征集中'
}

interface ConfirmProps {
  fillin: CommunityFillin
  busy: boolean
  error: string
  onCancel: () => void
  onConfirm: () => void
}

/** Deleting is irreversible: preview the post and require an explicit confirm. */
function DeleteConfirm({ fillin, busy, error, onCancel, onConfirm }: ConfirmProps) {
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

interface CardProps {
  fillin: CommunityFillin
  pageSettled: boolean
  onVote: (fillin: CommunityFillin) => Promise<string | null>
  onDelete: (fillin: CommunityFillin) => Promise<string | null>
}

function FillinCard({ fillin, pageSettled, onVote, onDelete }: CardProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const canVote = fillin.status === 'pending' && !pageSettled && !fillin.isMine
  const longText = fillin.text.trim().length > COLLAPSE_LIMIT
  const shownText = expanded || !longText
    ? fillin.text
    : `${fillin.text.trim().slice(0, COLLAPSE_LIMIT).trimEnd()}……`

  const vote = async () => {
    setBusy(true)
    setError('')
    const message = await onVote(fillin)
    if (message) setError(message)
    setBusy(false)
  }

  const confirmDelete = async () => {
    setDeleting(true)
    setError('')
    const message = await onDelete(fillin)
    setDeleting(false)
    if (message) setError(message)
    else setConfirmOpen(false)
  }

  return (
    <article className={`novel-fillin is-${fillin.status}`}>
      <div className="novel-fillin-meta">
        <span className="novel-fillin-author">
          <UserAvatar uid={fillin.authorId} nickname={fillin.authorName} size={20} />
          {fillin.authorName}{fillin.isMine ? '（我）' : ''}
        </span>
        <span>{new Date(fillin.createdAt).toLocaleDateString('zh-CN')}</span>
        <span className={`novel-badge is-${fillin.status}`}>
          {statusLabel(fillin)}
        </span>
      </div>
      <div className="novel-body novel-fillin-text">
        <Paragraphs text={shownText} />
      </div>
      {fillin.status === 'pending' && (
        <div className="novel-fill-progress" aria-hidden="true">
          <span style={{
            width: `${Math.min(100, (fillin.voteCount / FILLIN_ADOPT_THRESHOLD) * 100)}%`,
          }} />
        </div>
      )}
      <div className="novel-fillin-actions">
        <button
          type="button"
          className={`btn small${fillin.votedByMe ? '' : ' ghost'}`}
          disabled={!canVote || busy}
          title={fillin.isMine ? '不能给自己的投稿点赞' : undefined}
          onClick={() => void vote()}
        >
          {busy ? '处理中…' : `${fillin.votedByMe ? '已点赞' : '点赞'} · ${fillin.voteCount}`}
        </button>
        {longText && (
          <button
            type="button" className="btn small ghost"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? '收起' : '展开全文'}
          </button>
        )}
        {fillin.isMine && (
          <button
            type="button" className="btn small ghost novel-delete-btn"
            disabled={busy || deleting}
            onClick={() => { setError(''); setConfirmOpen(true) }}
          >
            删除
          </button>
        )}
        {fillin.isMine && fillin.status === 'pending' && (
          <span className="novel-fillin-hint">自己的投稿不能点赞，分享给朋友来投吧</span>
        )}
        {pageSettled && fillin.status === 'pending' && (
          <span className="novel-fillin-hint">这一页已有正式故事，投稿已截止</span>
        )}
      </div>
      {error && !confirmOpen && <p className="novel-fillin-error">{error}</p>}
      {confirmOpen && (
        <DeleteConfirm
          fillin={fillin}
          busy={deleting}
          error={error}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => void confirmDelete()}
        />
      )}
    </article>
  )
}

interface ListProps {
  fillins: CommunityFillin[]
  pageSettled: boolean
  onVote: (fillin: CommunityFillin) => Promise<string | null>
  onDelete: (fillin: CommunityFillin) => Promise<string | null>
}

/** Community submissions for one blank page, best-voted first. */
export function NovelFillinList({ fillins, pageSettled, onVote, onDelete }: ListProps) {
  const sorted = [...fillins].sort((a, b) =>
    (b.status === 'adopted' ? 1 : 0) - (a.status === 'adopted' ? 1 : 0)
    || b.voteCount - a.voteCount
    || a.createdAt.localeCompare(b.createdAt))
  return (
    <div className="novel-fillins" aria-label="社区补写投稿">
      <h4>社区投稿（{fillins.length}）</h4>
      {sorted.map((fillin) => (
        <FillinCard
          key={fillin.id} fillin={fillin} pageSettled={pageSettled}
          onVote={onVote} onDelete={onDelete}
        />
      ))}
    </div>
  )
}
