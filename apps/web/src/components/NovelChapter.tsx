import { useState } from 'react'
import {
  FILLIN_ADOPT_THRESHOLD, type CommunityFillin,
} from '../lib/comicFillins'
import type { PlazaComic, PlazaPage } from '../lib/comicPlaza'
import type { FillinAi } from '../lib/novelFillinAi'
import { Icon } from './Icon'
import { NovelFillinArchive } from './NovelFillinArchive'
import { NovelFillinEditor } from './NovelFillinEditor'
import { NovelFillinList, Paragraphs } from './NovelFillinList'
import { PlazaPageImage } from './PlazaPageImage'

interface ChapterProps {
  comic: PlazaComic
  page: PlazaPage
  draft?: string
  fillins: CommunityFillin[]
  fillinsError: string
  published: boolean
  ai: FillinAi | null
  previousStory?: string
  editing: boolean
  onStartEdit: () => void
  onCancelEdit: () => void
  onSave: (text: string) => Promise<string | null>
  onVote: (fillin: CommunityFillin) => Promise<string | null>
  onDelete: (fillin: CommunityFillin) => Promise<string | null>
  onClearDraft: () => void
}

/** One novel chapter = one comic page: official story, community fill-ins, or a blank. */
export function NovelChapter({
  comic, page, draft, fillins, fillinsError, published, ai, previousStory, editing,
  onStartEdit, onCancelEdit, onSave, onVote, onDelete, onClearDraft,
}: ChapterProps) {
  const [archiveOpen, setArchiveOpen] = useState(false)
  const hasThumb = Boolean(page.url || page.image || page.legacy)
  const winner = fillins.find((fillin) => fillin.status === 'adopted')
  // 「社区投稿（x）」 counts only the not-adopted submissions: the adopted
  // winner is already the chapter text above.
  const othersCount = fillins.filter((fillin) => fillin.status !== 'adopted').length

  return (
    <section className="novel-chapter" aria-label={`第 ${page.index} 页`}>
      <div className="novel-chapter-grid">
        <div className="novel-chapter-media">
          <div className={`novel-thumb${hasThumb ? '' : ' is-empty'}`}>
            {hasThumb ? (
              <PlazaPageImage
                page={page} size={720}
                alt={`《${comic.title}》第 ${page.index} 页`} loading="lazy"
              />
            ) : (
              <span>本页暂无图片</span>
            )}
          </div>
        </div>

        <div className="novel-chapter-main">
          {page.story && page.storySource === 'community' && (
            <div className="novel-adopted-banner">
              <span className="novel-adopted-icon"><Icon name="spark" size={19} /></span>
              <p>
                <strong>恭喜，这篇补写已入选为本页正式故事</strong>
                <span>
                  {winner ? `${winner.authorName} 投稿 · ` : ''}
                  得到 {FILLIN_ADOPT_THRESHOLD} 个点赞
                </span>
              </p>
            </div>
          )}

          {page.story && (
            <div className="novel-body"><Paragraphs text={page.story} /></div>
          )}

          {!page.story && draft && !editing && (
            <>
              <div className="novel-body"><Paragraphs text={draft} /></div>
              <div className="novel-draft-actions">
                <button type="button" className="btn small ghost" onClick={onStartEdit}>编辑补写</button>
                <button type="button" className="btn small ghost" onClick={onClearDraft}>清除草稿</button>
              </div>
            </>
          )}

          {!page.story && fillins.length > 0 && (
            <NovelFillinList
              fillins={fillins}
              pageSettled={Boolean(page.story)}
              onVote={onVote}
              onDelete={onDelete}
            />
          )}

          {page.story && !editing && (
            <div className="novel-chapter-actions">
              <button type="button" className="novel-write-btn" onClick={onStartEdit}>
                <Icon name="spark" size={14} />
                写故事
              </button>
              <button
                type="button" className="btn small ghost novel-archive-btn"
                disabled={othersCount === 0}
                onClick={() => setArchiveOpen(true)}
              >
                社区投稿（{othersCount}）
              </button>
            </div>
          )}

          {page.story && (
            <NovelFillinArchive
              fillins={fillins}
              open={archiveOpen}
              onClose={() => setArchiveOpen(false)}
              onVote={onVote}
            />
          )}

          {!page.story && !draft && !editing && (
            <div className="novel-gap">
              <strong>这一页还没有故事，你来写故事发布到社区，有机会入选。</strong>
              {fillinsError && published && (
                <p className="novel-gap-error">社区投稿暂时无法加载：{fillinsError}</p>
              )}
              <button type="button" className="novel-write-btn" onClick={onStartEdit}>
                <Icon name="spark" size={14} />
                写故事
              </button>
            </div>
          )}

          {editing && (
            <NovelFillinEditor
              comic={comic}
              page={page}
              ai={ai}
              published={published}
              previousStory={previousStory}
              initialText={draft ?? ''}
              onSave={onSave}
              onCancel={onCancelEdit}
            />
          )}
        </div>
      </div>
    </section>
  )
}
