import { useState } from 'react'
import {
  PAGE_SUBMISSION_ADOPT_THRESHOLD, type CommunityPageSubmission,
} from '../lib/comicPageSubmissions'
import { UserAvatar } from './UserAvatar'

function statusLabel(submission: CommunityPageSubmission): string {
  if (submission.status === 'adopted') return `已成为第 ${submission.adoptedPageIndex} 页`
  if (submission.status === 'rejected') return '原作者已拒绝'
  const votes = submission.voteCount >= PAGE_SUBMISSION_ADOPT_THRESHOLD
    ? `已满 ${PAGE_SUBMISSION_ADOPT_THRESHOLD} 票`
    : `还差 ${PAGE_SUBMISSION_ADOPT_THRESHOLD - submission.voteCount} 票`
  const approval = submission.authorApproved ? '作者已确认' : '待作者确认'
  return `征集中 · ${votes} · ${approval}`
}

interface RowProps {
  submission: CommunityPageSubmission
  isComicAuthor: boolean
  busy: boolean
  onVote: (submission: CommunityPageSubmission) => Promise<string | null>
  onApprove: (submission: CommunityPageSubmission) => Promise<string | null>
  onReject: (submission: CommunityPageSubmission) => Promise<string | null>
  onDelete: (submission: CommunityPageSubmission) => Promise<string | null>
}

/** One community page submission: thumb + story, vote, and the approvals
 *  (original author confirms/rejects, contributor withdraws their own). */
export function ComicPageSubmissionRow({ submission, isComicAuthor, busy, onVote, onApprove, onReject, onDelete }: RowProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmReject, setConfirmReject] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: (s: CommunityPageSubmission) => Promise<string | null>) => {
    setError('')
    const message = await action(submission)
    if (message) setError(message)
  }
  const canVote = submission.status === 'pending' && !submission.isMine
  const blurAfterMouse = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (event.detail > 0) event.currentTarget.blur()
  }

  return (
    <article className={`page-sub is-${submission.status}`}>
      {submission.imageUrl ? (
        <a
          className="page-sub-thumb-link"
          href={submission.imageUrl}
          target="_blank"
          rel="noreferrer"
          aria-label="查看投稿新页大图"
        >
          <img className="page-sub-thumb" src={submission.thumbUrl ?? submission.imageUrl} alt="投稿新页缩略图" loading="lazy" />
        </a>
      ) : (
        <div className="page-sub-thumb missing" aria-hidden="true" />
      )}
      <div className="page-sub-body">
        <p className={`page-sub-story${submission.story ? '' : ' is-blank'}`}>
          {submission.story ?? '这一页跳过了故事，只有画面。'}
        </p>
        <div className="page-sub-meta">
          <span className="page-sub-author">
            <UserAvatar uid={submission.authorId} nickname={submission.authorName} size={18} />
            {submission.authorName}{submission.isMine ? '（我）' : ''}
          </span>
          <span className="page-sub-date">
            {new Date(submission.createdAt).toLocaleDateString('zh-CN')} 投稿
          </span>
          <span className={`page-sub-status is-${submission.status}`}>{statusLabel(submission)}</span>
        </div>
        <div className="page-sub-actions">
          <button
            type="button"
            className={`btn small${submission.votedByMe ? '' : ' ghost'}`}
            disabled={!canVote || busy}
            title={submission.isMine ? '不能给自己的投稿点赞' : undefined}
            onClick={(event) => { void run(onVote); blurAfterMouse(event) }}
          >
            {busy ? '处理中…' : `${submission.votedByMe ? '已点赞' : '点赞'} · ${submission.voteCount}`}
          </button>
          {isComicAuthor && submission.status === 'pending' && (
            <>
              <button
                type="button" className="btn small"
                disabled={busy || submission.authorApproved}
                onClick={() => void run(onApprove)}
              >
                {submission.authorApproved ? '已确认 ✓' : '通过'}
              </button>
              {confirmReject ? (
                <button
                  type="button" className="btn small page-sub-danger"
                  disabled={busy}
                  onClick={() => void run(onReject)}
                >
                  确认拒绝？
                </button>
              ) : (
                <button
                  type="button" className="btn small ghost"
                  disabled={busy}
                  onClick={() => setConfirmReject(true)}
                >
                  拒绝
                </button>
              )}
            </>
          )}
          {submission.isMine && submission.status === 'pending' && (
            confirmDelete ? (
              <button
                type="button" className="btn small page-sub-danger"
                disabled={busy}
                onClick={() => void run(onDelete)}
              >
                确认撤回？
              </button>
            ) : (
              <button
                type="button" className="btn small ghost"
                disabled={busy}
                onClick={() => setConfirmDelete(true)}
              >
                撤回投稿
              </button>
            )
          )}
        </div>
        {error && <p className="page-sub-error">{error}</p>}
      </div>
    </article>
  )
}
