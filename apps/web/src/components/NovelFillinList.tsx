import { useState } from 'react'
import {
  FILLIN_ADOPT_THRESHOLD, type CommunityFillin,
} from '../lib/comicFillins'
import { NovelDeleteConfirm } from './NovelDeleteConfirm'
import { NovelFillinArchive } from './NovelFillinArchive'
import '../styles/comic-novel-fillins.css'

export function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n+/).map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </>
  )
}

/** Fill-ins longer than this start collapsed; only the first few lines stay visible. */
const COLLAPSE_LIMIT = 200
const COLLAPSE_LINES = 3

/** Preview of a long post: first few lines, capped in length, ellipsis when cut. */
function previewOf(text: string): string {
  const trimmed = text.trim()
  const lines = trimmed.split('\n')
  let head = lines.slice(0, COLLAPSE_LINES).join('\n')
  if (head.length > COLLAPSE_LIMIT) head = head.slice(0, COLLAPSE_LIMIT).trimEnd()
  return head.length < trimmed.length ? `${head}……` : head
}

function statusLabel(fillin: CommunityFillin): string {
  if (fillin.status === 'adopted') return '已入选正式故事'
  if (fillin.status === 'closed') return '已截止'
  const remaining = FILLIN_ADOPT_THRESHOLD - fillin.voteCount
  return remaining > 0 ? `还差 ${remaining} 票入选` : '征集中'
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
    || fillin.text.trim().split('\n').length > COLLAPSE_LINES
  const shownText = expanded || !longText ? fillin.text : previewOf(fillin.text)

  const vote = async () => {
    setBusy(true)
    setError('')
    const message = await onVote(fillin)
    if (message) setError(message)
    setBusy(false)
  }

  // A mouse click leaves focus on the button, which would keep the card in
  // its revealed :focus-within state after the pointer leaves. Keyboard
  // activation (detail 0) keeps focus so keyboard users stay oriented.
  const blurAfterMouse = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (event.detail > 0) event.currentTarget.blur()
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
      <div className={`novel-body novel-fillin-text${longText && !expanded ? ' is-collapsed' : ''}`}>
        <Paragraphs text={shownText} />
      </div>
      <div className="novel-fillin-reveal">
        <div className="novel-fillin-head">
          <span className="novel-fillin-author">
            {fillin.authorName}{fillin.isMine ? '（我）' : ''}
          </span>
          <span className="novel-fillin-date">
            {new Date(fillin.createdAt).toLocaleDateString('zh-CN')} 投稿
          </span>
          <span className={`novel-badge is-${fillin.status}`}>
            {statusLabel(fillin)}
          </span>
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
          className={`btn small novel-vote-btn${fillin.votedByMe ? '' : ' ghost'}`}
          disabled={!canVote || busy}
          title={fillin.isMine ? '不能给自己的投稿点赞' : undefined}
          data-tip={fillin.votedByMe && canVote ? '点击取消点赞' : undefined}
          aria-label={fillin.votedByMe && canVote
            ? `已点赞，点击取消点赞（${fillin.voteCount}）`
            : undefined}
          onClick={(event) => { void vote(); blurAfterMouse(event) }}
        >
          {busy ? '处理中…' : `${fillin.votedByMe ? '已点赞' : '点赞'} · ${fillin.voteCount}`}
        </button>
        {longText && (
          <button
            type="button" className="btn small ghost"
            onClick={(event) => { setExpanded(!expanded); blurAfterMouse(event) }}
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
      </div>
      {confirmOpen && (
        <NovelDeleteConfirm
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

/** Community submissions for one blank page, best-voted first. Once the page
 *  has an official story the cards retire behind the discreet archive entry. */
export function NovelFillinList({ fillins, pageSettled, onVote, onDelete }: ListProps) {
  if (pageSettled) return <NovelFillinArchive fillins={fillins} />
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
