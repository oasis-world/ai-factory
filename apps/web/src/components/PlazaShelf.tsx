import { useState } from 'react'
import type { PlazaComic } from '../lib/comicPlaza'
import type { ReadingProgress } from '../lib/plazaProgress'
import { ExpandedComic } from './ExpandedComic'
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
  onProgress: (comicId: string, pageId: string) => void
  onCreate: () => void
}

function readIndex(comic: PlazaComic, pageId?: string): number {
  if (!pageId) return -1
  return comic.pages.findIndex((page) => page.id === pageId)
}

function PlazaCard({ comic, pageId, onExpand }: {
  comic: PlazaComic
  pageId?: string
  onExpand: () => void
}) {
  const index = readIndex(comic, pageId)
  const percent = index < 0 ? 0 : Math.round(((index + 1) / comic.pages.length) * 100)
  return (
    <button type="button" className="plaza-card" onClick={onExpand}>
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

export function PlazaShelf({ comics, progress, onOpen, onProgress, onCreate }: Props) {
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

      {comics.length ? (
        <div className="plaza-grid">
          {comics.map((comic) => comic.id === expandedId && expanded ? (
            <ExpandedComic
              key={comic.id}
              comic={comic}
              startPageId={progress[comic.id]?.pageId}
              onCollapse={() => setExpandedId(null)}
              onRead={onOpen}
              onProgress={onProgress}
            />
          ) : (
            <PlazaCard
              key={comic.id}
              comic={comic}
              pageId={progress[comic.id]?.pageId}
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
