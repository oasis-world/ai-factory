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
  /** Last read page per comic, so opening a card resumes where you left off. */
  progress: ReadingProgress
  onOpen: (comic: PlazaComic, pageId?: string, origin?: CardOrigin) => void
  onCreate: () => void
}

function originOf(element: HTMLElement): CardOrigin {
  const rect = element.getBoundingClientRect()
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

function PlazaCard({ comic, pageId, onOpen }: {
  comic: PlazaComic
  pageId?: string
  onOpen: (comic: PlazaComic, pageId?: string, origin?: CardOrigin) => void
}) {
  // A story-only cloud page can precede the first image; cover the first drawn page.
  const cover = comic.pages.find((page) => page.url || page.image) ?? comic.pages[0]
  return (
    <button
      type="button" className="plaza-card"
      onClick={(event) => onOpen(comic, pageId, originOf(event.currentTarget))}
    >
      <span className="plaza-cover">
        <PlazaPageImage
          page={cover}
          size={520}
          alt={`《${comic.title}》封面`}
          loading="lazy"
        />
        <span className="plaza-cover-shade" aria-hidden="true" />
      </span>
      <span className="plaza-card-body">
        <strong className="plaza-card-title">{comic.title}</strong>
        <span className="plaza-card-sub">{comic.outline}</span>
      </span>
    </button>
  )
}

export function PlazaShelf({ comics, progress, onOpen, onCreate }: Props) {
  return (
    <section className="plaza" aria-label="漫画广场">
      <div className="plaza-head">
        <h2 className="plaza-title">漫画广场</h2>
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
          <p>整页出图通过后，每一页都会自动收进这里，按页码顺序可连续阅读。</p>
          <button type="button" className="btn" onClick={onCreate}>去创作第一页</button>
        </div>
      )}
    </section>
  )
}
