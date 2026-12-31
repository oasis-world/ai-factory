import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDesktopScreen } from '../lib/storyCoverVariant'
import { navigate, PATHS } from '../lib/router'
import { mergeFeedBooks } from '../lib/storyFeedMerge'
import { parseStoryShare } from '../lib/storyShare'
import { readJson, STORAGE_KEYS, writeJson } from '../lib/storage'
import type { StoryFeedBook } from '../lib/storyFeedTypes'
import { useStoryFeedBooks } from '../lib/useStoryFeedBooks'
import { useStoryFeedPlayer } from '../lib/useStoryFeedPlayer'
import { useStoryFeedWheel } from '../lib/useStoryFeedWheel'
import { Icon } from './Icon'
import { StoryFeedSlide } from './StoryFeedSlide'
import { StoryShareSheet } from './StoryShareSheet'
import '../styles/story-share.css'

/** Full-screen vertical swipe feed for generated audio storybooks. */
export function StoryFeed({ standalone }: { standalone?: boolean }) {
  const desktop = useDesktopScreen()
  const shareTarget = useMemo(() => parseStoryShare(), [])
  const shareFocusedRef = useRef(false)
  const { localBooks, cloudBooks, sharedBook } = useStoryFeedBooks(desktop, shareTarget?.bookId ?? '')
  const cloudList = useMemo(() => sharedBook && !cloudBooks.some((b) => b.id === sharedBook.id)
    ? [sharedBook, ...cloudBooks] : cloudBooks, [cloudBooks, sharedBook])
  const books = useMemo(() => mergeFeedBooks(localBooks, cloudList), [localBooks, cloudList])
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, readJson<number>(STORAGE_KEYS.storyFeedActiveIndex, 0)))
  const initialIndexRef = useRef(activeIndex)
  const [autoNext, setAutoNext] = useState(() => readJson<boolean>(STORAGE_KEYS.storyFeedAutoNext, true) !== false)
  const toggleAutoNext = useCallback(() => setAutoNext((prev) => {
    writeJson(STORAGE_KEYS.storyFeedAutoNext, !prev); return !prev
  }), [])
  const [likes, setLikes] = useState<Record<string, boolean>>({})
  const [saves, setSaves] = useState<Record<string, boolean>>({})
  const [follows, setFollows] = useState<Record<string, boolean>>({})
  const [selectedVersions, setSelectedVersions] = useState<Record<string, string>>({})
  const [shareBook, setShareBook] = useState<StoryFeedBook | null>(null)
  const [toast, setToast] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const showToast = useCallback((message: string) => {
    setToast(message); window.setTimeout(() => setToast((c) => (c === message ? '' : c)), 4000)
  }, [])

  const goCreate = useCallback(() => {
    if (standalone) showToast('此功能敬请期待'); else navigate(PATHS.home)
  }, [standalone, showToast])

  const scrollToIndex = useCallback((index: number) => {
    const container = containerRef.current
    if (container && index >= 0 && index < books.length) container.scrollTo({ top: index * container.clientHeight, behavior: 'smooth' })
  }, [books.length])

  const activeVersionId = books[activeIndex]
    ? (selectedVersions[books[activeIndex].id] || books[activeIndex].activeVersionId) : ''
  const { audioRef, playing, time, duration, toggle, seek, jump, prepareVersionSwitch } = useStoryFeedPlayer({ books, activeIndex, activeVersionId, autoNext, onSelectIndex: scrollToIndex })

  useEffect(() => {
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    const container = containerRef.current
    if (container) {
      const maxIndex = Math.max(0, Math.round(container.scrollHeight / Math.max(1, container.clientHeight)) - 1)
      container.scrollTop = Math.min(initialIndexRef.current, maxIndex) * container.clientHeight
    }
    return () => { window.history.scrollRestoration = previous }
  }, [])

  useEffect(() => { writeJson(STORAGE_KEYS.storyFeedActiveIndex, activeIndex) }, [activeIndex])

  // A shared link lands directly on its storybook (and requested voice version).
  useEffect(() => {
    const target = shareTarget
    if (!target || shareFocusedRef.current) return
    const index = books.findIndex((item) => item.id === target.bookId)
    if (index < 0) return
    shareFocusedRef.current = true
    queueMicrotask(() => {
      initialIndexRef.current = index
      setActiveIndex(index)
      if (target.versionId && books[index]?.versions.some((v) => v.id === target.versionId)) {
        setSelectedVersions((prev) => ({ ...prev, [books[index].id]: target.versionId! }))
      }
      const container = containerRef.current
      if (container) container.scrollTop = index * container.clientHeight
    })
  }, [books, shareTarget])

  // WeChat's webview unlocks audio on this bridge event without a tap.
  useEffect(() => {
    const onBridge = () => { void audioRef.current?.play().catch(() => { /* needs a tap */ }) }
    document.addEventListener('WeixinJSBridgeReady', onBridge, false)
    return () => document.removeEventListener('WeixinJSBridgeReady', onBridge)
  }, [audioRef])

  useEffect(() => {
    const container = containerRef.current
    if (!container || books.length === 0) return
    const sync = () => {
      const raw = Math.round(container.scrollTop / Math.max(1, container.clientHeight))
      setActiveIndex(Math.min(Math.max(raw, 0), books.length - 1))
    }
    container.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => { container.removeEventListener('scroll', sync); window.removeEventListener('resize', sync) }
  }, [books.length])

  useStoryFeedWheel(containerRef, activeIndex, scrollToIndex, books.length)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault()
        if (!event.repeat) toggle()
        return
      }
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (event.key === 'ArrowDown' || event.key === 'PageDown') {
        event.preventDefault(); jump(1)
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault(); jump(-1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, jump])

  const toggleLike = useCallback((id: string) => setLikes((prev) => ({ ...prev, [id]: !prev[id] })), [])
  const toggleSave = useCallback((id: string) => setSaves((prev) => ({ ...prev, [id]: !prev[id] })), [])
  const toggleFollow = useCallback((id: string) => setFollows((prev) => ({ ...prev, [id]: !prev[id] })), [])

  return (
    <div className="sf-page">
      <header className="sf-top">
        <button type="button" className="sf-top-btn" onClick={goCreate}>
          <Icon name="back" size={16} /> 去创作
        </button>
        <div className="sf-tabs" aria-label="推荐与发现">
          <span className="is-active">推荐</span>
          <span>发现</span>
        </div>
      </header>

      {books.length === 0 ? (
        <div className="sf-empty">
          <span className="sf-empty-icon"><Icon name="book" size={42} /></span>
          <h2>还没有有声故事书</h2>
          <p>回到「创作故事」，选「图文版」提炼全文、生成封面并用你的音色配音，就能在这里上下滑动刷书了。</p>
          <button type="button" className="story-btn primary" onClick={goCreate}>
            去创作第一本
          </button>
          <small>生成后可分享到微信，朋友打开链接即可直接收听</small>
        </div>
      ) : (
        <div className="sf-feed" ref={containerRef}>
          {books.map((book, index) => (
            <div key={book.id} data-index={index} className="sf-slot">
              <StoryFeedSlide
                book={book}
                active={index === activeIndex}
                playing={playing}
                time={time}
                duration={duration}
                audioRef={audioRef}
                onToggle={toggle}
                onSeek={seek}
                onPrepareVersionSwitch={prepareVersionSwitch}
                autoNext={autoNext}
                onToggleAutoNext={toggleAutoNext}
                liked={!!likes[book.id]}
                saved={!!saves[book.id]}
                followed={!!follows[book.id]}
                onToggleFollow={() => toggleFollow(book.id)}
                activeVersionId={selectedVersions[book.id] || book.activeVersionId}
                onSelectVersion={(id) => setSelectedVersions((prev) => ({ ...prev, [book.id]: id }))}
                onToggleLike={() => toggleLike(book.id)}
                onToggleSave={() => toggleSave(book.id)}
                onPrev={() => jump(-1)}
                onComment={() => showToast('评论功能已预留，社区上线后开放')}
                onShare={() => setShareBook(book)}
                onNext={() => jump(1)}
              />
            </div>
          ))}
        </div>
      )}

      {/* One shared element keeps iOS/Android background audio sessions alive. */}
      <audio ref={audioRef} preload="metadata" />
      {toast && <div className="sf-toast" role="status">{toast}</div>}
      {shareBook && (
        <StoryShareSheet
          book={shareBook}
          versionId={selectedVersions[shareBook.id] || shareBook.activeVersionId}
          onClose={() => setShareBook(null)}
        />
      )}
    </div>
  )
}
