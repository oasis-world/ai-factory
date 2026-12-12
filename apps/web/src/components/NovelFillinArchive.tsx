import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { CommunityFillin } from '../lib/comicFillins'
import { Paragraphs } from './NovelFillinList'
import '../styles/comic-novel-fillins.css'

interface Props {
  fillins: CommunityFillin[]
}

/**
 * After a page settles, the losing submissions leave the reading flow and sit
 * behind this discreet entry; they stay readable in their own window.
 */
export function NovelFillinArchive({ fillins }: Props) {
  const [open, setOpen] = useState(false)
  const others = fillins.filter((fillin) => fillin.status !== 'adopted')
  if (!others.length) return null

  return (
    <>
      <button
        type="button" className="btn small ghost novel-archive-btn"
        onClick={() => setOpen(true)}
      >
        其他投稿（{others.length}）
      </button>
      {open && createPortal(
        <div
          className="novel-archive-overlay"
          onClick={(event) => { if (event.target === event.currentTarget) setOpen(false) }}
        >
          <div className="novel-archive-card" role="dialog" aria-label="本页的其他投稿">
            <header className="novel-archive-head">
              <h3>本页的其他投稿（{others.length}）</h3>
              <button
                type="button" className="btn small ghost" autoFocus
                onClick={() => setOpen(false)}
              >
                关闭
              </button>
            </header>
            <div className="novel-archive-scroll">
              {others.map((fillin) => (
                <article key={fillin.id} className="novel-archive-item">
                  <div className="novel-archive-meta">
                    <strong>{fillin.authorName}{fillin.isMine ? '（我）' : ''}</strong>
                    <span>{new Date(fillin.createdAt).toLocaleDateString('zh-CN')}</span>
                    <span>点赞 · {fillin.voteCount}</span>
                    <span className={`novel-badge is-${fillin.status}`}>
                      {fillin.status === 'closed' ? '已截止' : '征集中'}
                    </span>
                  </div>
                  <div className="novel-body novel-fillin-text">
                    <Paragraphs text={fillin.text} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
