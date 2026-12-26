import { useEffect, useRef, useState } from 'react'

interface Props {
  url: string
  autoNext: boolean
  onToggleAutoNext: () => void
  onShare?: () => void
}

const HINT = '上下滑动或点箭头切换故事书 · 底部左右拖动调整播放进度 · 点封面播放暂停 · 更多里设置自动续播'

/** Shared "更多" button, overflow menu and local operation-hint popover. */
export function StoryMoreMenu({ url, autoNext, onToggleAutoNext, onShare }: Props) {
  const [moreOpen, setMoreOpen] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!moreOpen && !tipOpen) return
    const onDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setMoreOpen(false)
        setTipOpen(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false)
        setTipOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [moreOpen, tipOpen])

  useEffect(() => {
    if (!tipOpen) return
    const timer = window.setTimeout(() => setTipOpen(false), 6000)
    return () => window.clearTimeout(timer)
  }, [tipOpen])

  return (
    <div className="sf-more-wrap" ref={wrapRef}>
      {tipOpen && (
        <div className="sf-tip-popover" role="status" onClick={() => setTipOpen(false)}>
          {HINT}
        </div>
      )}
      <button
        type="button"
        className={`sf-rail-btn sf-more-btn${moreOpen ? ' is-open' : ''}`}
        aria-label="更多"
        aria-expanded={moreOpen}
        onClick={() => { setTipOpen(false); setMoreOpen((open) => !open) }}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="19" r="1.7" />
        </svg>
        <small>更多</small>
      </button>
      {moreOpen && (
        <div className="sf-more-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            className="sf-more-item"
            onClick={() => { setMoreOpen(false); setTipOpen(true) }}
          >
            <span>操作提示</span>
            <span aria-hidden="true">›</span>
          </button>
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={autoNext}
            className="sf-more-item"
            onClick={onToggleAutoNext}
          >
            <span>自动续播</span>
            <i className={`sf-switch${autoNext ? ' is-on' : ''}`} aria-hidden="true" />
          </button>
          {onShare && (
            <button
              type="button"
              role="menuitem"
              className="sf-more-item"
              onClick={() => { setMoreOpen(false); onShare() }}
            >
              <span>分享（即将开放）</span>
              <span aria-hidden="true">›</span>
            </button>
          )}
          {url && (
            <a className="sf-more-item" role="menuitem" href={url} target="_blank" rel="noreferrer">
              <span>原文链接</span>
              <span aria-hidden="true">↗</span>
            </a>
          )}
        </div>
      )}
    </div>
  )
}
