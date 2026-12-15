import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { CommunityFillin } from '../lib/comicFillins'
import { Paragraphs } from './NovelFillinList'
import '../styles/comic-novel-fillins.css'

interface ItemProps {
  fillin: CommunityFillin
  onVote: (fillin: CommunityFillin) => Promise<string | null>
}

/** One not-adopted submission in the archive window, with its vote button.
 *  Voting works the same as on the inline cards: pending, not my own;
 *  clicking again withdraws the vote. */
function ArchiveItem({ fillin, onVote }: ItemProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const canVote = fillin.status === 'pending' && !fillin.isMine

  const vote = async () => {
    setBusy(true)
    setError('')
    const message = await onVote(fillin)
    if (message) setError(message)
    setBusy(false)
  }

  return (
    <article className="novel-archive-item">
      <div className="novel-archive-meta">
        <strong>{fillin.authorName}{fillin.isMine ? '（我）' : ''}</strong>
        <span>{new Date(fillin.createdAt).toLocaleDateString('zh-CN')}</span>
        <span className={`novel-badge is-${fillin.status}`}>
          {fillin.status === 'closed' ? '已截止' : '征集中'}
        </span>
      </div>
      <div className="novel-body novel-fillin-text">
        <Paragraphs text={fillin.text} />
      </div>
      <div className="novel-archive-actions">
        <button
          type="button"
          className={`btn small novel-vote-btn${fillin.votedByMe ? '' : ' ghost'}`}
          disabled={!canVote || busy}
          title={fillin.isMine ? '不能给自己的投稿点赞' : undefined}
          data-tip={fillin.votedByMe && canVote ? '点击取消点赞' : undefined}
          aria-label={fillin.votedByMe && canVote
            ? `已点赞，点击取消点赞（${fillin.voteCount}）`
            : undefined}
          onClick={() => void vote()}
        >
          {busy ? '处理中…' : `${fillin.votedByMe ? '已点赞' : '点赞'} · ${fillin.voteCount}`}
        </button>
        {fillin.isMine && fillin.status === 'pending' && (
          <span className="novel-archive-hint">自己的投稿不能点赞，分享给朋友来投吧</span>
        )}
      </div>
      {error && <p className="novel-fillin-error">{error}</p>}
    </article>
  )
}

interface Props {
  fillins: CommunityFillin[]
  open: boolean
  onClose: () => void
  onVote: (fillin: CommunityFillin) => Promise<string | null>
}

/**
 * Settled pages: the losing submissions leave the reading flow and stay
 * readable (and votable) in this dark-themed window, opened from the
 * chapter's 「社区投稿（x）」 button at the bottom of the chapter
 * (NovelChapter). The adopted winner is the chapter text itself, so it
 * is excluded here.
 */
export function NovelFillinArchive({ fillins, open, onClose, onVote }: Props) {
  const others = fillins.filter((fillin) => fillin.status !== 'adopted')
  if (!open || !others.length) return null

  return createPortal(
    <div
      className="novel-archive-overlay"
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="novel-archive-card" role="dialog" aria-label="本页的社区投稿">
        <header className="novel-archive-head">
          <h3>本页的社区投稿（{others.length}）</h3>
          <button
            type="button" className="btn small ghost" autoFocus
            onClick={onClose}
          >
            关闭
          </button>
        </header>
        <div className="novel-archive-scroll">
          {others.map((fillin) => (
            <ArchiveItem key={fillin.id} fillin={fillin} onVote={onVote} />
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
