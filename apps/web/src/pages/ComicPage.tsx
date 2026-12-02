import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CARD_IDS, CardFocusContext, type CardId, type CardMotion,
} from '../components/CardFocus'
import { Icon } from '../components/Icon'
import { ComicLogPanel } from '../components/ComicLogPanel'
import { ComicPipeline } from '../components/ComicPipeline'
import { RouteLink } from '../components/RouteLink'
import { useComicS1 } from '../lib/useComicS1'
import '../styles/comic.css'

export default function ComicPage() {
  const s1 = useComicS1()
  const [showLogs, setShowLogs] = useState(false)
  const [focusedId, setFocusedId] = useState('')
  const [motion, setMotion] = useState<CardMotion | null>(null)
  const motionTimer = useRef(0)

  useEffect(() => () => window.clearTimeout(motionTimer.current), [])

  // While a card is enlarged, wheel/touch scrolls the card's own body instead
  // of moving the page (and the centred card) away.
  useEffect(() => {
    if (!focusedId) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [focusedId])

  const clearMotion = useCallback(() => {
    window.clearTimeout(motionTimer.current)
    setMotion(null)
  }, [])
  const focus = useCallback((id: string) => {
    clearMotion()
    setFocusedId(id)
  }, [clearMotion])
  const restore = useCallback(() => {
    clearMotion()
    setFocusedId('')
  }, [clearMotion])
  const step = useCallback((delta: 1 | -1) => {
    const index = CARD_IDS.indexOf(focusedId as CardId)
    if (index < 0) return
    const target = CARD_IDS[index + delta]
    if (!target) return
    setMotion({ from: focusedId, to: target, direction: delta })
    setFocusedId(target)
    window.clearTimeout(motionTimer.current)
    motionTimer.current = window.setTimeout(() => setMotion(null), 850)
  }, [focusedId])
  const next = useCallback(() => step(1), [step])
  const prev = useCallback(() => step(-1), [step])

  // Clicking the empty space beside an enlarged card, or pressing Escape,
  // restores it.
  useEffect(() => {
    if (!focusedId) return
    const onClick = (event: MouseEvent) => {
      const element = event.target as HTMLElement | null
      // Delete buttons remove their own DOM node during React's handler. By the
      // time a bubble-phase document listener runs, `event.target` is detached
      // and `closest()` can no longer see the focused card — so use the path
      // captured at dispatch time and listen in the capture phase.
      const insideFocused = event.composedPath().some((node) =>
        node instanceof HTMLElement
        && node.classList.contains('pipeline-card')
        && node.classList.contains('is-focused'))
      if (insideFocused) return
      // Lightbox is portalled to <body>: its clicks must not restore the card.
      if (element?.closest('.render-lightbox')) return
      // Navigation arrows sit outside the card and must not count as blank space.
      if (element?.closest('.pipeline-nav')) return
      if (element?.closest('.pipeline-card.is-focused')) return
      restore()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // An open lightbox owns Escape and the arrow keys; don't move the card.
      if (document.body.classList.contains('has-lightbox')) return
      const element = event.target as HTMLElement | null
      const typing = !!element
        && (/^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) || element.isContentEditable)
      if (event.key === 'ArrowLeft' && !typing) { event.preventDefault(); prev(); return }
      if (event.key === 'ArrowRight' && !typing) { event.preventDefault(); next(); return }
      if (event.key !== 'Escape') return
      // Keyboard interaction makes :focus-visible mark the focused button.
      // Drop focus so the restored card does not keep an outline.
      const active = document.activeElement as HTMLElement | null
      if (active && active !== document.body) active.blur()
      restore()
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('click', onClick, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [focusedId, restore, next, prev])
  const cardFocus = useMemo(
    () => ({ focusedId, motion, focus, restore, next, prev }),
    [focusedId, motion, focus, restore, next, prev],
  )

  return (
    <main className={`page-shell comic-shell${focusedId ? ' has-focused-card' : ''}`}>
      <CardFocusContext.Provider value={cardFocus}>
        <header className="page-head">
          <div>
            <RouteLink className="back-link" to="/">
              <Icon name="back" size={16} /> 返回首页
            </RouteLink>
            <div className="page-kicker">Comic Factory · S1 → S5 · 一次一页</div>
            <h1 className="page-title">漫画工坊 · 一条流水线只出一页</h1>
            <p className="page-subtitle">
              标题与这一页的想法 → 约 240 字的一页故事（03/04 已合并）→ 本页分格 → 每格英文图像提示词 → 本机 ComfyUI 逐格出图 → 合成并导出 PDF / CBZ。
              一个项目就是一页漫画，流程更短、更好检查。
            </p>
          </div>
          <div className="comic-head-actions">
            <span className="hero-badge">S1–S5 · 本地优先</span>
            <button type="button" className="btn small ghost" onClick={() => setShowLogs(true)}>
              查看调用日志
            </button>
          </div>
        </header>

        <ComicPipeline s1={s1} />

        {showLogs && (
          <ComicLogPanel logs={s1.logs} onClear={s1.clearLogs} onClose={() => setShowLogs(false)} />
        )}
      </CardFocusContext.Provider>
    </main>
  )
}
