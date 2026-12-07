import {
  useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { imageUrl } from '../lib/comfyClient'
import type { PlazaComic } from '../lib/comicPlaza'
import { PlazaPageImage } from './PlazaPageImage'
import '../styles/comic-reader.css'

interface Props {
  comic: PlazaComic
  /** Page to resume from; falls back to the first page. */
  startPageId?: string
  onProgress: (pageId: string) => void
  onClose: () => void
}

const TAP_ZONE = 0.28
const SWIPE_MIN = 44

/** Full-screen, immersive page reader: tap zones, swipe, keys, fullscreen. */
export function ComicReader({ comic, startPageId, onProgress, onClose }: Props) {
  const pages = comic.pages
  const total = pages.length
  const [index, setIndex] = useState(() => {
    const found = pages.findIndex((page) => page.id === startPageId)
    return found < 0 ? 0 : found
  })
  const [chrome, setChrome] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const overlayRef = useRef<HTMLDivElement>(null)
  const pointerStart = useRef<{ x: number; y: number } | null>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const page = pages[index]

  const go = useCallback((next: number) => {
    const target = Math.min(total - 1, Math.max(0, next))
    setIndex(target)
  }, [total])

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await overlayRef.current?.requestFullscreen()
    } catch { /* fullscreen is a bonus, never a blocker */ }
  }, [])

  useEffect(() => { onProgress(page.id) }, [page.id, onProgress])

  // Keep the surrounding page still while the reader owns the screen.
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

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (!document.fullscreenElement) onClose()
        return
      }
      // Space activates a focused button natively; don't turn the page twice.
      const onControl = (event.target as HTMLElement | null)
        ?.closest('button, input, select, textarea')
      if (event.key === ' ' && onControl) return
      if (event.key === 'ArrowRight' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault(); go(index + 1)
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault(); go(index - 1)
      } else if (event.key === 'Home') {
        go(0)
      } else if (event.key === 'End') {
        go(total - 1)
      } else if (event.key === 'f' || event.key === 'F') {
        void toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index, total, onClose, toggleFullscreen])

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  // Controls fade away while reading; any pointer move or page turn brings them back.
  useEffect(() => {
    if (!chrome) return
    const timer = window.setTimeout(() => setChrome(false), 3600)
    return () => window.clearTimeout(timer)
  }, [chrome, index])

  // Warm the neighbours so a page turn feels instant.
  useEffect(() => {
    for (const offset of [1, -1]) {
      const neighbour = pages[index + offset]
      // Legacy pages are composed on demand; don't build them twice.
      if (!neighbour?.image) continue
      const probe = new Image()
      probe.src = imageUrl(neighbour.image)
    }
  }, [index, pages])

  const onPointerDown = (event: ReactPointerEvent) => {
    pointerStart.current = { x: event.clientX, y: event.clientY }
    setChrome(true)
  }
  const onPointerUp = (event: ReactPointerEvent) => {
    const start = pointerStart.current
    pointerStart.current = null
    if (!start) return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > SWIPE_MIN && Math.abs(dx) > Math.abs(dy)) {
      go(index + (dx < 0 ? 1 : -1))
      return
    }
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) return
    const ratio = event.clientX / window.innerWidth
    if (ratio < TAP_ZONE) go(index - 1)
    else if (ratio > 1 - TAP_ZONE) go(index + 1)
    else setChrome((value) => !value)
  }

  const fullscreenAvailable = typeof document !== 'undefined' && document.fullscreenEnabled

  return createPortal(
    <div
      ref={overlayRef}
      className={`comic-reader${chrome ? '' : ' is-immersive'}`}
      role="dialog"
      aria-modal="true"
      aria-label={`阅读《${comic.title}》`}
      tabIndex={-1}
    >
      <div
        className="comic-reader-stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        <PlazaPageImage
          key={page.id}
          page={page}
          size={1236}
          alt={`《${comic.title}》第 ${page.index} 页`}
          className="reader-page"
          loading="eager"
        />
      </div>

      <header className="reader-chrome reader-top">
        <button type="button" className="reader-btn" onClick={onClose} aria-label="退出阅读">
          ‹ 返回
        </button>
        <div className="reader-title">
          <strong>{comic.title}</strong>
          <span>第 {page.index} 页 · 共 {total} 页</span>
        </div>
        <div className="reader-tools">
          {fullscreenAvailable && (
            <button type="button" className="reader-btn" onClick={() => void toggleFullscreen()}>
              {fullscreen ? '退出全屏' : '全屏'}
            </button>
          )}
        </div>
      </header>

      <footer className="reader-chrome reader-bottom">
        <button
          type="button" className="reader-btn" disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          上一页
        </button>
        <div className="reader-progress" aria-hidden="true">
          <span style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
        <span className="reader-count">{index + 1} / {total}</span>
        <button
          type="button" className="reader-btn" disabled={index === total - 1}
          onClick={() => go(index + 1)}
        >
          下一页
        </button>
      </footer>
    </div>,
    document.body,
  )
}
