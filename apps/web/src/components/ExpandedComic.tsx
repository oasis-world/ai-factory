import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { AnonymousIdentity } from '../lib/anonymousIdentity'
import type { PlazaComic, PlazaPage } from '../lib/comicPlaza'
import type { CardOrigin } from './PlazaShelf'
import { ComicExtensions } from './ComicExtensions'
import { Icon } from './Icon'
import { PlazaPageImage } from './PlazaPageImage'
import '../styles/plaza-expand.css'

interface Props {
  comic: PlazaComic
  startPageId?: string
  currentAuthor: AnonymousIdentity | null
  onCollapse: () => void
  onRead: (comic: PlazaComic, pageId: string, origin: CardOrigin) => void
  onOpenNovel: (comic: PlazaComic) => void
  onCreatePage: (comic: PlazaComic) => void
  onProgress: (comicId: string, pageId: string) => void
}

const FADE_MS = 1800

function rectOf(element: HTMLElement): CardOrigin {
  const rect = element.getBoundingClientRect()
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
}

/**
 * The first-level view: the book opens where it sits, still in the light plaza
 * theme. Flip pages with the side arrows; click the page for the dark reader.
 */
export function ExpandedComic({ comic, startPageId, currentAuthor, onCollapse, onRead, onOpenNovel, onCreatePage, onProgress }: Props) {
  const [index, setIndex] = useState(() => {
    const found = comic.pages.findIndex((page) => page.id === startPageId)
    return found < 0 ? 0 : found
  })
  const [leaving, setLeaving] = useState<PlazaPage | null>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const fadeTimer = useRef(0)
  const total = comic.pages.length
  const page = comic.pages[index]

  useEffect(() => {
    if (page) onProgress(comic.id, page.id)
  }, [page, comic.id, onProgress])
  useEffect(() => () => window.clearTimeout(fadeTimer.current), [])

  const go = (delta: number) => {
    const target = Math.min(total - 1, Math.max(0, index + delta))
    if (target === index || !page) return
    window.clearTimeout(fadeTimer.current)
    setLeaving(page)
    setIndex(target)
    fadeTimer.current = window.setTimeout(() => setLeaving(null), FADE_MS)
  }
  const openReader = () => {
    if (page && pageRef.current) onRead(comic, page.id, rectOf(pageRef.current))
  }
  const onPageKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    openReader()
  }

  return (
    <article className="plaza-expanded" aria-label={`《${comic.title}》展开浏览`}>
      <header className="plaza-expanded-head">
        <div className="plaza-expanded-intro">
          <span className="plaza-expanded-kicker">正在浏览 · {total} 页</span>
          <h3>{comic.title}</h3>
          <p className="plaza-expanded-desc">{comic.outline}</p>
        </div>
        <div className="plaza-expanded-actions">
          <button type="button" className="btn ghost small" onClick={onCollapse}>
            <Icon name="back" size={14} /> 收起
          </button>
          <button type="button" className="btn small" onClick={openReader}>沉浸阅读</button>
        </div>
      </header>

      <div className="plaza-expanded-body">
        <div className="plaza-viewer">
          <button
            type="button" className="plaza-viewer-nav prev" aria-label="上一页"
            disabled={index === 0} onClick={() => go(-1)}
          >
            <Icon name="back" size={18} />
          </button>

          <div className="plaza-viewer-page">
            {leaving && (
              <div className="plaza-viewer-leaf is-leaving" aria-hidden="true">
                <PlazaPageImage page={leaving} size={1236} alt="" className="plaza-viewer-image" />
              </div>
            )}
            <div
              key={page.id}
              ref={pageRef} className="plaza-viewer-leaf is-entering" role="button" tabIndex={0}
              aria-label={`阅读第 ${page.index} 页，点击进入全屏浏览`}
              onClick={openReader} onKeyDown={onPageKey}
            >
              <PlazaPageImage
                page={page}
                size={1236}
                alt={`《${comic.title}》第 ${page.index} 页`}
                className="plaza-viewer-image"
                loading="eager"
              />
            </div>
          </div>

          <button
            type="button" className="plaza-viewer-nav next" aria-label="下一页"
            disabled={index === total - 1} onClick={() => go(1)}
          >
            <Icon name="back" size={18} />
          </button>
          <span className="plaza-viewer-count">{page.index} / {total}</span>
          <span className="plaza-viewer-hint">点击画面进入全屏</span>
        </div>

        <ComicExtensions
          comic={comic}
          currentAuthor={currentAuthor}
          onOpenNovel={onOpenNovel}
          onCreatePage={onCreatePage}
        />
      </div>
    </article>
  )
}
