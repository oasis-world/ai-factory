import type { AnonymousIdentity } from '../lib/anonymousIdentity'
import {
  FILLIN_ADOPT_THRESHOLD, type CommunityFillin,
} from '../lib/comicFillins'
import type { PlazaComic, PlazaPage } from '../lib/comicPlaza'
import type { FillinAi } from '../lib/novelFillinAi'
import { Icon } from './Icon'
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
  identity: AnonymousIdentity | null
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
  comic, page, draft, fillins, fillinsError, published, ai, identity, previousStory, editing,
  onStartEdit, onCancelEdit, onSave, onVote, onDelete, onClearDraft,
}: ChapterProps) {
  const hasThumb = Boolean(page.url || page.image || page.legacy)
  const winner = fillins.find((fillin) => fillin.status === 'adopted')

  return (
    <section className="novel-chapter" aria-label={`第 ${page.index} 页`}>
      <header className="novel-chapter-head">
        <h3>第 {page.index} 页</h3>
        {page.story ? (
          <span className={`novel-badge${page.storySource === 'community' ? ' is-draft' : ''}`}>
            {page.storySource === 'community' ? '社区补写已入选' : '本页故事'}
          </span>
        ) : draft ? (
          <span className="novel-badge is-draft">社区补写 · 本地草稿</span>
        ) : fillins.some((fillin) => fillin.status === 'pending') ? (
          <span className="novel-badge is-draft">社区征集中</span>
        ) : (
          <span className="novel-badge is-gap">故事留白</span>
        )}
      </header>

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

          {(page.prompt || page.workflowName) && (
            <details className="novel-geninfo">
              <summary>生成信息{page.workflowName ? ` · ${page.workflowName}` : ''}</summary>
              {page.prompt && (
                <div className="novel-body">
                  <p><strong>提示词</strong></p>
                  <p>{page.prompt}</p>
                </div>
              )}
              {page.negativePrompt && (
                <div className="novel-body">
                  <p><strong>负面提示词</strong></p>
                  <p>{page.negativePrompt}</p>
                </div>
              )}
            </details>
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

          {fillins.length > 0 && (
            <NovelFillinList
              fillins={fillins}
              pageSettled={Boolean(page.story)}
              onVote={onVote}
              onDelete={onDelete}
            />
          )}

          {!page.story && !draft && !editing && (
            <div className="novel-gap">
              <strong>
                {fillins.length
                  ? '这一页还没有正式故事，正在征集社区补写。'
                  : '这一页没有故事，章节先留白。'}
              </strong>
              <p>
                {fillins.length
                  ? `已有 ${fillins.length} 篇投稿，最先得到 ${FILLIN_ADOPT_THRESHOLD} 个点赞的将成为本页正式故事。你也可以写下自己的版本。`
                  : `作者跳过了本页故事，只留下了这一页的画面。来补写这一页的故事，得到 ${FILLIN_ADOPT_THRESHOLD} 个点赞即可入选为正式故事。`}
              </p>
              {fillinsError && published && (
                <p className="novel-gap-error">社区投稿暂时无法加载：{fillinsError}</p>
              )}
              <button type="button" className="btn small" onClick={onStartEdit}>
                {fillins.length ? '我来投稿' : '补写这一页'}
              </button>
            </div>
          )}

          {editing && (
            <NovelFillinEditor
              comic={comic}
              page={page}
              ai={ai}
              identity={identity}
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
