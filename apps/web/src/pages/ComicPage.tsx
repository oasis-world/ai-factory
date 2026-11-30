import { useCallback, useEffect, useMemo, useState } from 'react'
import { CardFocusContext } from '../components/CardFocus'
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

  // Lock page scrolling while a card is enlarged: wheel events then scroll the
  // card's own content instead of moving the page (and the card) away.
  useEffect(() => {
    if (!focusedId) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [focusedId])

  const focus = useCallback((id: string) => setFocusedId(id), [])
  const restore = useCallback(() => setFocusedId(''), [])

  // Clicking the empty space beside an enlarged card, or pressing Escape,
  // restores it.
  useEffect(() => {
    if (!focusedId) return
    const onClick = (event: MouseEvent) => {
      const element = event.target as HTMLElement | null
      if (element?.closest('.pipeline-card.is-focused')) return
      restore()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Keyboard interaction makes :focus-visible mark the focused button.
      // Drop focus so the restored card does not keep an outline.
      const active = document.activeElement as HTMLElement | null
      if (active && active !== document.body) active.blur()
      restore()
    }
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('click', onClick)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [focusedId, restore])
  const cardFocus = useMemo(
    () => ({ focusedId, focus, restore }),
    [focusedId, focus, restore],
  )

  return (
    <main className={`page-shell comic-shell${focusedId ? ' has-focused-card' : ''}`}>
      <CardFocusContext.Provider value={cardFocus}>
        <header className="page-head">
          <div>
            <RouteLink className="back-link" to="/">
              <Icon name="back" size={16} /> 返回首页
            </RouteLink>
            <div className="page-kicker">Comic Factory · S1 → S4</div>
            <h1 className="page-title">漫画工坊 · 正文、分镜与逐格出图</h1>
            <p className="page-subtitle">
              中文大纲 → 中文小说正文 → 分页分格 → 每格英文图像提示词 → 本机 ComfyUI 逐格出图。
              出图阶段可直接把对白写进气泡，S4 支持 Qwen-Image-2.1 路线（PE-T2I 改写 + Font / Manga LoRA），也可切换其它工作流。
            </p>
          </div>
          <div className="comic-head-actions">
            <span className="hero-badge">S1–S4 · 本地优先</span>
            <button type="button" className="btn small ghost" onClick={() => setShowLogs(true)}>
              查看调用日志
            </button>
          </div>
        </header>

        <ComicPipeline s1={s1} />

        <p className="pipeline-next">
          后续阶段：S5 分页合成 / S6 整册导出（暂未启用）
        </p>

        {showLogs && (
          <ComicLogPanel logs={s1.logs} onClear={s1.clearLogs} onClose={() => setShowLogs(false)} />
        )}
      </CardFocusContext.Provider>
    </main>
  )
}
