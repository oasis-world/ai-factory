import {
  useCallback, useEffect, useLayoutEffect, useRef, useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { imageUrl } from '../lib/comfyClient'
import type { PlazaComic, PlazaPage } from '../lib/comicPlaza'
import { usePlazaReaderInput } from '../lib/usePlazaReaderInput'
import { useReaderChrome } from '../lib/useReaderChrome'
import type { CardOrigin } from './PlazaShelf'
import { PlazaPageImage } from './PlazaPageImage'
import { ReaderSideActions } from './ReaderSideActions'
import '../styles/comic-reader.css'

interface Props {
  comic: PlazaComic
  /** Page to resume from; falls back to the first page. */
  startPageId?: string
  /** Rect of the clicked shelf card, so the reader slides out of it. */
  origin?: CardOrigin
  /** A modal (e.g. the novel) is on top: ignore reader-wide input while it is open. */
  paused?: boolean
  onProgress: (pageId: string) => void
  onOpenNovel: (comic: PlazaComic) => void
  onClose: () => void
}

const SWIPE_MIN = 44
const FADE_MS = 1800

/**
 * Focused comic view: the clicked book card slides to the centre, everything
 * else is hidden, and the page is always shown whole. Turning a page crossfades
 * the old one out and the new one in.
 */
export function ComicReader({ comic, startPageId, origin, paused = false, onProgress, onOpenNovel, onClose }: Props) {
  const pages = comic.pages
  const total = pages.length
  const [index, setIndex] = useState(() => {
    const found = pages.findIndex((page) => page.id === startPageId)
    return found < 0 ? 0 : found
  })
  const [leaving, setLeaving] = useState<PlazaPage | null>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const pointerStart = useRef<{ x: number; y: number; t: number } | null>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const progressRef = useRef(onProgress)
  const fadeTimer = useRef(0)
  const { visible, wake, toggle } = useReaderChrome(overlayRef)
  const page = pages[index]

  useEffect(() => { progressRef.current = onProgress })
  useEffect(() => () => window.clearTimeout(fadeTimer.current), [])

  // Set both pages in the same render: an effect here would paint one blank
  // frame before the outgoing page appears, which reads as a flicker.
  const swapTo = useCallback((target: number) => {
    if (target === index || !pages[index]) return
    window.clearTimeout(fadeTimer.current)
    setLeaving(pages[index])
    setIndex(target)
    fadeTimer.current = window.setTimeout(() => setLeaving(null), FADE_MS)
  }, [index, pages])

  const go = useCallback((delta: number) => {
    swapTo(Math.min(total - 1, Math.max(0, index + delta)))
  }, [swapTo, total, index])

  const jumpTo = useCallback((target: number) => swapTo(target), [swapTo])

  useEffect(() => {
    if (page) progressRef.current(page.id)
  }, [page])

  // Grow out of the clicked card, then settle in the middle of the viewport.
  useLayoutEffect(() => {
    const card = cardRef.current
    if (!card || !origin) return
    const final = card.getBoundingClientRect()
    const dx = origin.left + origin.width / 2 - (final.left + final.width / 2)
    const dy = origin.top + origin.height / 2 - (final.top + final.height / 2)
    const scale = Math.max(0.25, Math.min(origin.width / final.width, origin.height / final.height, 1))
    card.style.transition = 'none'
    card.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`
    card.style.opacity = '0.5'
    const frame = requestAnimationFrame(() => {
      card.style.transition = ''
      card.style.transform = ''
      card.style.opacity = ''
    })
    return () => cancelAnimationFrame(frame)
  }, [origin])

  // The surrounding page stays still while the reader owns the screen.
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    previousFocus.current = document.activeElement as HTMLElement | null
    overlayRef.current?.focus()
    return () => {
      document.body.style.overflow = previous
      previousFocus.current?.focus?.()
    }
  }, [])

  usePlazaReaderInput(overlayRef, go, jumpTo, total, onClose, wake, paused)

  // Warm the neighbours so a page turn feels instant.
  useEffect(() => {
    for (const offset of [1, -1]) {
      const neighbour = pages[index + offset]
      if (!neighbour?.image) continue
      const probe = new Image()
      probe.src = imageUrl(neighbour.image)
    }
  }, [index, pages])

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointerStart.current = { x: event.clientX, y: event.clientY, t: Date.now() }
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = pointerStart.current
    pointerStart.current = null
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
      wake()
      go(dx < 0 ? 1 : -1)
    } else if (Math.abs(dy) > SWIPE_MIN && Math.abs(dy) > Math.abs(dx)) {
      // Vertical swipe: up = next page, down = previous page.
      wake()
      go(dy < 0 ? 1 : -1)
    } else if (
      Math.abs(dx) <= SWIPE_MIN && Math.abs(dy) <= 12 && Date.now() - start.t < 600
    ) {
      // A tap (not a swipe or a long press) toggles the reader chrome.
      toggle()
    }
  }

  if (!page) return null

  return createPortal(
    <div
      ref={overlayRef}
      className={`plaza-focus${visible ? '' : ' is-idle'}`}
      role="dialog"
      aria-modal="true"
      aria-label={`阅读《${comic.title}》`}
      tabIndex={-1}
      onClick={(event) => {
        // Backdrop taps (above/below the page) toggle the chrome too; stage
        // taps toggle via pointerup, so only react when the overlay itself
        // was the click target to avoid toggling twice.
        if (event.target === event.currentTarget) toggle()
      }}
    >
      <div ref={cardRef} className="plaza-focus-card">
        <header className="plaza-focus-bar">
          <button type="button" className="plaza-focus-btn" onClick={onClose} aria-label="退出阅读">
            ‹ 返回
          </button>
          <div className="plaza-focus-title"><strong>{comic.title}</strong></div>
          <span className="plaza-focus-count" aria-live="polite">{index + 1} / {total}</span>
        </header>

        <div className="plaza-focus-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
          {leaving && (
            <div className="plaza-focus-leaf is-leaving" aria-hidden="true">
              <PlazaPageImage
                page={leaving}
                size={1236}
                alt=""
                className="plaza-focus-page"
                loading="eager"
              />
            </div>
          )}
          <div key={page.id} className="plaza-focus-leaf is-entering">
            <PlazaPageImage
              page={page}
              size={1236}
              alt={`《${comic.title}》第 ${page.index} 页`}
              className="plaza-focus-page"
              loading="eager"
            />
          </div>
        </div>

        <footer className="plaza-focus-bar plaza-focus-bottom">
          <button
            type="button" className="plaza-focus-btn" disabled={index === 0}
            onClick={() => { wake(); go(-1) }}
          >
            ‹ 上一页
          </button>
          <div className="plaza-focus-progress" aria-hidden="true">
            <span style={{ width: `${((index + 1) / total) * 100}%` }} />
          </div>
          <button
            type="button" className="plaza-focus-btn" disabled={index === total - 1}
            onClick={() => { wake(); go(1) }}
          >
            下一页 ›
          </button>
        </footer>
      </div>

      <ReaderSideActions comic={comic} onOpenNovel={onOpenNovel} wake={wake} />
    </div>,
    document.body,
  )
}
