import type { PlazaComic } from '../lib/comicPlaza'
import type { ReadingProgress } from '../lib/plazaProgress'
import { Icon } from './Icon'
import { PlazaPageImage } from './PlazaPageImage'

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
  onOpen: (comic: PlazaComic, pageId?: string, origin?: CardOrigin) => void
  onCreate: () => void
}

function readIndex(comic: PlazaComic, pageId?: string): number {
  if (!pageId) return -1
  return comic.pages.findIndex((page) => page.id === pageId)
}

function PlazaCard({ comic, pageId, onOpen }: {
  comic: PlazaComic
  pageId?: string
  onOpen: (comic: PlazaComic, pageId?: string, origin?: CardOrigin) => void
}) {
  const index = readIndex(comic, pageId)
  const percent = index < 0 ? 0 : Math.round(((index + 1) / comic.pages.length) * 100)
  return (
    <button
      type="button"
      className="plaza-card"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect()
        onOpen(comic, pageId, {
          left: rect.left, top: rect.top, width: rect.width, height: rect.height,
        })
      }}
    >
      <span className="plaza-cover">
        <PlazaPageImage
          page={comic.pages[0]}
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
      </span>
    </button>
  )
}

export function PlazaShelf({ comics, progress, onOpen, onCreate }: Props) {
  return (
    <section className="plaza" aria-label="漫画广场">
      <div className="plaza-head">
        <div>
          <h2 className="plaza-title">漫画广场</h2>
          <p className="plaza-sub">
            {comics.length ? `${comics.length} 部作品 · 都是你亲手画出来的` : '你的作品会一页页出现在这里'}
          </p>
        </div>
        <button type="button" className="btn small" onClick={onCreate}>＋ 新建漫画</button>
      </div>

      {comics.length ? (
        <div className="plaza-grid">
          {comics.map((comic) => (
            <PlazaCard
              key={comic.id}
              comic={comic}
              pageId={progress[comic.id]?.pageId}
              onOpen={onOpen}
            />
          ))}
        </div>
      ) : (
        <div className="plaza-empty">
          <span className="plaza-empty-icon"><Icon name="comic" size={34} /></span>
          <h3>广场还在等第一部漫画</h3>
          <p>在 06 卡片通过整页出图后，每一页都会自动收进这里，按页码顺序可连续阅读。</p>
          <button type="button" className="btn" onClick={onCreate}>去创作第一页</button>
        </div>
      )}
    </section>
  )
}
