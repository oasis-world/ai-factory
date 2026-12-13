import { useState } from 'react'
import type { AnonymousIdentity } from '../lib/anonymousIdentity'
import type { PlazaComic } from '../lib/comicPlaza'
import type { ReadingProgress } from '../lib/plazaProgress'
import { ExpandedComic } from './ExpandedComic'
import { Icon } from './Icon'
import { PlazaPageImage } from './PlazaPageImage'
import { UserAvatar } from './UserAvatar'

/** Screen rect of the clicked card, used to slide the reader out of it. */
export interface CardOrigin {
  left: number
  top: number
  width: number
  height: number
}

interface Props {
  comics: PlazaComic[]
  progress: ReadingProgress
  /** Current visitor's identity, credited on local-only comics (no cloud owner). */
  currentAuthor: AnonymousIdentity | null
  onOpen: (comic: PlazaComic, pageId?: string, origin?: CardOrigin) => void
  onOpenNovel: (comic: PlazaComic) => void
  onCreatePage: (comic: PlazaComic) => void
  onProgress: (comicId: string, pageId: string) => void
  onCreate: () => void
}

const PLAY_STEPS = [
  { title: '画漫画', text: '在创作台里一页一页生成整页漫画' },
  { title: '读小说', text: '每页通过的故事自动拼成整本小说，点开任意漫画的「小说」连贯读' },
  { title: '留白共创', text: '跳过故事的页面会空出一章，等你来补写属于你的版本' },
] as const

/** 玩法介绍：让第一次逛广场的人一眼看懂「看漫画 → 读小说 → 留白补写」。 */
function PlazaPlayBanner() {
  return (
    <section className="plaza-play" aria-label="漫画广场的创作玩法">
      <div className="plaza-play-head">
        <h3>漫画还能这样玩</h3>
        <p>一页漫画不止看图：故事会拼成小说，留白的一页等社区玩家来续。</p>
      </div>
      <ol className="plaza-play-steps">
        {PLAY_STEPS.map((step, index) => (
          <li key={step.title} className="plaza-play-step">
            <span className="plaza-play-step-no">{index + 1}</span>
            <span className="plaza-play-step-text">
              <strong>{step.title}</strong>
              <span>{step.text}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function readIndex(comic: PlazaComic, pageId?: string): number {
  if (!pageId) return -1
  return comic.pages.findIndex((page) => page.id === pageId)
}

function PlazaCard({ comic, pageId, currentAuthor, onExpand }: {
  comic: PlazaComic
  pageId?: string
  currentAuthor: AnonymousIdentity | null
  onExpand: () => void
}) {
  const index = readIndex(comic, pageId)
  const percent = index < 0 ? 0 : Math.round(((index + 1) / comic.pages.length) * 100)
  // A story-only cloud page can precede the first image; cover the first drawn page.
  const cover = comic.pages.find((page) => page.url || page.image) ?? comic.pages[0]
  // Creator byline (bottom-left of the card): the cloud owner when known,
  // else the current visitor's own local work, else a neutral placeholder.
  const authorUid = comic.author?.uid ?? currentAuthor?.uid ?? ''
  const authorName = comic.author?.nickname ?? currentAuthor?.nickname ?? '匿名作者'
  return (
    <button type="button" className="plaza-card" onClick={onExpand}>
      <span className="plaza-cover">
        <PlazaPageImage
          page={cover}
          size={520}
          alt={`《${comic.title}》封面`}
          loading="lazy"
        />
        <span className="plaza-cover-shade" aria-hidden="true" />
        <span className="plaza-cover-badge">{comic.pages.length} 页</span>
      </span>
      <span className="plaza-card-body">
        <strong className="plaza-card-title">{comic.title}</strong>
        <span className="plaza-card-sub">{comic.outline}</span>
        <span className="plaza-card-meta">
          {index >= 0 ? `读到第 ${comic.pages[index].index} 页 · ${percent}%` : '开始阅读'}
        </span>
        {index >= 0 && (
          <span className="plaza-card-progress" aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </span>
        )}
        <span className="plaza-card-author" title={`作者：${authorName}`}>
          <UserAvatar uid={authorUid} nickname={authorName} size={20} />
          <span className="plaza-card-author-name">{authorName}</span>
        </span>
      </span>
    </button>
  )
}

export function PlazaShelf({ comics, progress, currentAuthor, onOpen, onOpenNovel, onCreatePage, onProgress, onCreate }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const expanded = comics.find((comic) => comic.id === expandedId)

  return (
    <section className="plaza" aria-label="漫画广场">
      <div className="plaza-head">
        <div>
          <h2 className="plaza-title">漫画广场</h2>
        </div>
        <button type="button" className="btn small" onClick={onCreate}>＋ 新建漫画</button>
      </div>

      <PlazaPlayBanner />

      {comics.length ? (
        <div className="plaza-grid">
          {comics.map((comic) => comic.id === expandedId && expanded ? (
            <ExpandedComic
              key={comic.id}
              comic={comic}
              startPageId={progress[comic.id]?.pageId}
              currentAuthor={currentAuthor}
              onCollapse={() => setExpandedId(null)}
              onRead={onOpen}
              onOpenNovel={onOpenNovel}
              onCreatePage={onCreatePage}
              onProgress={onProgress}
            />
          ) : (
            <PlazaCard
              key={comic.id}
              comic={comic}
              pageId={progress[comic.id]?.pageId}
              currentAuthor={currentAuthor}
              onExpand={() => setExpandedId(comic.id)}
            />
          ))}
        </div>
      ) : (
        <div className="plaza-empty">
          <span className="plaza-empty-icon"><Icon name="comic" size={34} /></span>
          <h3>广场还在等第一部漫画</h3>
          <p>整页出图通过后，每一页都会自动收进这里，按页码顺序可连续阅读。</p>
          <button type="button" className="btn" onClick={onCreate}>去创作第一页</button>
        </div>
      )}
    </section>
  )
}
