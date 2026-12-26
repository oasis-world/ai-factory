import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toAudioVersion } from '../lib/storyAudioVersions'
import { coverImageFor, useDesktopScreen } from '../lib/storyCoverVariant'
import { navigate, PATHS } from '../lib/router'
import { loadStoryProjects } from '../lib/storyStore'
import { readJson, STORAGE_KEYS, writeJson } from '../lib/storage'
import { useStoryFeedWheel } from '../lib/useStoryFeedWheel'
import { Icon } from './Icon'
import { StoryFeedSlide, type StoryFeedBook, type StoryFeedSlideHandle } from './StoryFeedSlide'

function collectBooks(desktop: boolean): StoryFeedBook[] {
  return loadStoryProjects()
    .filter((item) => item.mode === 'book')
    .map((item) => {
      const versions = item.voiceClips.map(toAudioVersion)
      if (!versions.length) return null
      let host = ''
      try { host = new URL(item.url || item.page.url).hostname.replace(/^www\./, '') } catch { /* ignore */ }
      return {
        id: item.id,
        title: item.analysis.title || item.page.title,
        url: item.url || item.page.url,
        siteName: item.page.siteName || host,
        versions,
        activeVersionId: item.activeVoiceId || versions[0].id,
        cover: coverImageFor(item.coverImage, desktop),
        createdAt: item.updatedAt,
      }
    })
    .filter((item): item is StoryFeedBook => item !== null)
}

/** Full-screen vertical swipe feed prototype for generated audio storybooks. */
export function StoryFeed() {
  const desktop = useDesktopScreen()
  const books = useMemo(() => collectBooks(desktop), [desktop])
  const [activeIndex, setActiveIndex] = useState(0)
  const [autoNext, setAutoNext] = useState(() =>
    readJson<boolean>(STORAGE_KEYS.storyFeedAutoNext, true) !== false)
  const toggleAutoNext = useCallback(() => {
    setAutoNext((prev) => {
      writeJson(STORAGE_KEYS.storyFeedAutoNext, !prev)
      return !prev
    })
  }, [])
  const [likes, setLikes] = useState<Record<string, boolean>>({})
  const [saves, setSaves] = useState<Record<string, boolean>>({})
  const [follows, setFollows] = useState<Record<string, boolean>>({})
  const [selectedVersions, setSelectedVersions] = useState<Record<string, string>>({})
  const [toast, setToast] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const activeSlideRef = useRef<StoryFeedSlideHandle>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast((current) => (current === message ? '' : current)), 4000)
  }, [])

  const scrollToIndex = useCallback((index: number) => {
    const container = containerRef.current
    if (!container || index < 0 || index >= books.length) return
    container.scrollTo({ top: index * container.clientHeight, behavior: 'smooth' })
  }, [books.length])

  // Always start on the first book; ignore browser scroll restoration on reload.
  useEffect(() => {
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    if (containerRef.current) containerRef.current.scrollTop = 0
    return () => { window.history.scrollRestoration = previous }
  }, [])

  // Derive the active slide directly from scroll offset so it always matches the visible slot.
  useEffect(() => {
    const container = containerRef.current
    if (!container || books.length === 0) return
    const sync = () => {
      const raw = Math.round(container.scrollTop / Math.max(1, container.clientHeight))
      setActiveIndex(Math.min(Math.max(raw, 0), books.length - 1))
    }
    container.addEventListener('scroll', sync, { passive: true })
    window.addEventListener('resize', sync)
    return () => {
      container.removeEventListener('scroll', sync)
      window.removeEventListener('resize', sync)
    }
  }, [books.length])

  useStoryFeedWheel(containerRef, activeIndex, scrollToIndex, books.length)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault()
        if (!event.repeat) activeSlideRef.current?.toggle()
        return
      }
      const tag = (event.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (event.key === 'ArrowDown' || event.key === 'PageDown') {
        event.preventDefault(); scrollToIndex(activeIndex + 1)
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault(); scrollToIndex(activeIndex - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [activeIndex, scrollToIndex])

  const toggleLike = useCallback((id: string) => {
    setLikes((prev) => ({ ...prev, [id]: !prev[id] }))
  }, [])
  const toggleSave = useCallback((id: string) => {
    setSaves((prev) => ({ ...prev, [id]: !prev[id] }))
  }, [])
  const toggleFollow = useCallback((id: string) => {
    setFollows((prev) => ({ ...prev, [id]: !prev[id] }))
  }, [])

  return (
    <div className="sf-page">
      <header className="sf-top">
        <button type="button" className="sf-top-btn" onClick={() => navigate(PATHS.home)}>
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
          <button type="button" className="story-btn primary" onClick={() => navigate(PATHS.home)}>
            去创作第一本
          </button>
          <small>社区点赞、评论、分享与关注功能已预留</small>
        </div>
      ) : (
        <div className="sf-feed" ref={containerRef}>
          {books.map((book, index) => (
            <div key={book.id} data-index={index} className="sf-slot">
              <StoryFeedSlide
                ref={index === activeIndex ? activeSlideRef : undefined}
                book={book}
                index={index}
                active={index === activeIndex}
                autoNext={autoNext}
                hasNext={index < books.length - 1}
                onToggleAutoNext={toggleAutoNext}
                liked={!!likes[book.id]}
                saved={!!saves[book.id]}
                followed={!!follows[book.id]}
                onToggleFollow={() => toggleFollow(book.id)}
                activeVersionId={selectedVersions[book.id] || book.activeVersionId}
                onSelectVersion={(id) => setSelectedVersions((prev) => ({ ...prev, [book.id]: id }))}
                onToggleLike={() => toggleLike(book.id)}
                onToggleSave={() => toggleSave(book.id)}
                onPrev={() => scrollToIndex(index - 1)}
                onComment={() => showToast('评论功能已预留，社区上线后开放')}
                onShare={() => showToast('分享功能已预留，社区上线后开放')}
                onNext={() => scrollToIndex(index + 1)}
              />
            </div>
          ))}
        </div>
      )}

      {toast && <div className="sf-toast" role="status">{toast}</div>}
    </div>
  )
}
