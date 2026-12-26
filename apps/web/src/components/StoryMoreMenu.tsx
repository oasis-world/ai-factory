import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  url: string
  autoNext: boolean
  onToggleAutoNext: () => void
  onShare?: () => void
  /** 'above' for the mobile bottom bar, 'bottom' for the desktop side rail. */
  align?: 'above' | 'bottom'
}

const HINT = '上下滑动或点箭头切换故事书 · 底部左右拖动调整播放进度 · 点封面播放暂停 · 更多里设置自动续播'
const MENU_WIDTH = 220
const TIP_WIDTH = 230

interface Position {
  left: number
  bottom: number
  width: number
}

/** Shared "更多" button, overflow menu and local operation-hint popover. */
export function StoryMoreMenu({ url, autoNext, onToggleAutoNext, onShare, align = 'bottom' }: Props) {
  const [moreOpen, setMoreOpen] = useState(false)
  const [tipOpen, setTipOpen] = useState(false)
  const [menuPos, setMenuPos] = useState<Position | null>(null)
  const [tipPos, setTipPos] = useState<Position | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const portalRef = useRef<HTMLDivElement>(null)

  const positionOf = (width: number, above: boolean): Position => {
    const rect = wrapRef.current?.getBoundingClientRect()
    const w = Math.min(width, window.innerWidth - 16)
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, (rect?.right ?? w) - w))
    const anchor = above ? (rect?.top ?? 0) - 8 : (rect?.bottom ?? 0)
    return { left, bottom: window.innerHeight - anchor, width: w }
  }

  useEffect(() => {
    if (!moreOpen && !tipOpen) return
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (wrapRef.current?.contains(target) || portalRef.current?.contains(target)) return
      setMoreOpen(false)
      setTipOpen(false)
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

  const openMenu = () => {
    setTipOpen(false)
    setMenuPos(positionOf(MENU_WIDTH, align === 'above'))
    setMoreOpen((open) => !open)
  }
  const openTip = () => {
    setMoreOpen(false)
    setTipPos(positionOf(TIP_WIDTH, true))
    setTipOpen(true)
  }

  return (
    <div className="sf-more-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`sf-rail-btn sf-more-btn${moreOpen ? ' is-open' : ''}`}
        aria-label="更多"
        aria-expanded={moreOpen}
        onClick={openMenu}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="19" r="1.7" />
        </svg>
        <small>更多</small>
      </button>
      {(moreOpen || tipOpen) && createPortal(
        <div ref={portalRef}>
          {tipOpen && tipPos && (
            <div
              className="sf-tip-popover"
              role="status"
              style={{ position: 'fixed', left: tipPos.left, bottom: tipPos.bottom, width: tipPos.width }}
              onClick={() => setTipOpen(false)}
            >
              {HINT}
            </div>
          )}
          {moreOpen && menuPos && (
            <div
              className="sf-more-menu"
              role="menu"
              style={{ position: 'fixed', left: menuPos.left, bottom: menuPos.bottom, width: menuPos.width }}
            >
              <button type="button" role="menuitem" className="sf-more-item" onClick={openTip}>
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
        </div>,
        document.body,
      )}
    </div>
  )
}
