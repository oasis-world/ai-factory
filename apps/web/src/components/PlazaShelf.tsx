import type { PlazaComic } from '../lib/comicPlaza'
import type { ReadingMark, ReadingProgress } from '../lib/plazaProgress'
import { Icon } from './Icon'
import { PlazaPageImage } from './PlazaPageImage'

interface Props {
  comics: PlazaComic[]
  progress: ReadingProgress
  onOpen: (comic: PlazaComic, pageId?: string) => void
  onCreate: () => void
}

function pageIndex(comic: PlazaComic, mark?: ReadingMark): number {
  if (!mark) return -1
  return comic.pages.findIndex((page) => page.id === mark.pageId)
}

function ContinueBanner({ comic, mark, onOpen }: {
  comic: PlazaComic
  mark: ReadingMark
  onOpen: () => void
}) {
  const index = pageIndex(comic, mark)
  const current = index < 0 ? 0 : index
  return (
    <button type="button" className="plaza-continue" onClick={onOpen}>
      <span className="plaza-continue-cover">
        <PlazaPageImage page={comic.pages[0]} size={260} alt="" loading="lazy" />
      </span>
      <span className="plaza-continue-text">
        <span className="plaza-continue-kicker">继续阅读</span>
        <strong>{comic.title}</strong>
        <span>第 {comic.pages[current].index} 页 · 共 {comic.pages.length} 页</span>
      </span>
      <span className="plaza-continue-go">
        翻到第 {comic.pages[current].index} 页
        <Icon name="arrow" size={14} />
      </span>
    </button>
  )
}

function PlazaCard({ comic, mark, onOpen }: {
  comic: PlazaComic
  mark?: ReadingMark
  onOpen: () => void
}) {
  const index = pageIndex(comic, mark)
  const percent = index < 0 ? 0 : Math.round(((index + 1) / comic.pages.length) * 100)
  return (
    <button type="button" className="plaza-card" onClick={onOpen}>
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
  const continuing = comics
    .map((comic) => ({ comic, mark: progress[comic.id] }))
    .filter((item): item is { comic: PlazaComic; mark: ReadingMark } =>
      !!item.mark && pageIndex(item.comic, item.mark) >= 0)
    .sort((a, b) => b.mark.at - a.mark.at)[0]

  return (
    <section className="plaza" aria-label="漫画广场">
      {continuing && (
        <ContinueBanner
          comic={continuing.comic}
          mark={continuing.mark}
          onOpen={() => onOpen(continuing.comic, continuing.mark.pageId)}
        />
      )}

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
              mark={progress[comic.id]}
              onOpen={() => onOpen(comic, progress[comic.id]?.pageId)}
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
