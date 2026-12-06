import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CardFocusContext, type CardMotion } from '../components/CardFocus'
import { Icon } from '../components/Icon'
import { ComicLogPanel } from '../components/ComicLogPanel'
import { ComicPipeline } from '../components/ComicPipeline'
import { ModelPickerProvider } from '../components/ModelPicker'
import { RouteLink } from '../components/RouteLink'
import { currentPageIndex } from '../lib/comicStore'
import { useComicS1 } from '../lib/useComicS1'
import '../styles/comic.css'

export default function ComicPage() {
  const s1 = useComicS1()
  const selected = s1.selected
  const [showLogs, setShowLogs] = useState(false)
  const [rawFocusedId, setRawFocusedId] = useState('')
  const [motion, setMotion] = useState<CardMotion | null>(null)
  // Which project is in edit mode. Only that project reveals the later cards;
  // selecting another project resets back to the overview-only view.
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null)
  const [seenSelectedId, setSeenSelectedId] = useState(selected?.id)
  const motionTimer = useRef(0)

  // Switching projects closes the editor. Adjusting state during render keeps
  // the old project's edit flag from leaking into the newly selected one.
  if (selected?.id !== seenSelectedId) {
    setSeenSelectedId(selected?.id)
    setEditingProjectId(null)
  }
  const storyOpen = !!selected && editingProjectId === selected.id
  const pageLabel = useMemo(() => {
    if (!selected) return ''
    return `「${selected.title}」第 ${currentPageIndex(selected)} 页`
  }, [selected])
  const storyApproved = !!selected?.segments.some((item) => item.status === 'approved')
  const pageApproved = !!selected?.pages.some((page) => page.status === 'approved')
  const promptApproved = !!selected?.prompts.some((prompt) => prompt.status === 'approved')
  const imageApproved = !!selected?.images.some((image) => image.status === 'approved')

  // Cards appear only when their input is ready; prev/next arrows follow this list.
  const visibleIds = useMemo(() => {
    const ids = ['project']
    if (!selected) return ids
    ids.push('overview')
    if (!storyOpen) return ids
    ids.push('story')
    if (storyApproved) ids.push('pages')
    if (pageApproved) ids.push('prompts')
    if (promptApproved) ids.push('images')
    if (imageApproved) ids.push('deliver')
    return ids
  }, [selected, storyOpen, storyApproved, pageApproved, promptApproved, imageApproved])

  // A card that becomes hidden is treated as restored without an extra render.
  const focusedId = rawFocusedId && visibleIds.includes(rawFocusedId) ? rawFocusedId : ''

  useEffect(() => () => window.clearTimeout(motionTimer.current), [])

  // `overflow: hidden` makes the browser roll the page back when the scrollbar
  // disappears, which visibly shifts the centred card. Freezing the body with
  // a negative top keeps the exact scroll position instead.
  const scrollLockY = useRef(0)
  const lockScroll = useCallback(() => {
    if (document.body.style.position === 'fixed') return
    scrollLockY.current = window.scrollY
    document.body.style.position = 'fixed'
    document.body.style.top = `-${scrollLockY.current}px`
    document.body.style.left = '0'
    document.body.style.right = '0'
  }, [])
  const unlockScroll = useCallback(() => {
    if (document.body.style.position !== 'fixed') return
    document.body.style.position = ''
    document.body.style.top = ''
    document.body.style.left = ''
    document.body.style.right = ''
    window.scrollTo(0, scrollLockY.current)
  }, [])
  useEffect(() => () => unlockScroll(), [unlockScroll])

  const clearMotion = useCallback(() => {
    window.clearTimeout(motionTimer.current)
    setMotion(null)
  }, [])
  const focus = useCallback((id: string) => {
    clearMotion()
    lockScroll()
    setRawFocusedId(id)
  }, [clearMotion, lockScroll])
  const restore = useCallback(() => {
    clearMotion()
    unlockScroll()
    setRawFocusedId('')
  }, [clearMotion, unlockScroll])

  const step = useCallback((delta: 1 | -1) => {
    const index = visibleIds.indexOf(focusedId)
    if (index < 0) return
    const target = visibleIds[index + delta]
    if (!target) return
    lockScroll()
    setMotion({ from: focusedId, to: target, direction: delta })
    setRawFocusedId(target)
    window.clearTimeout(motionTimer.current)
    motionTimer.current = window.setTimeout(() => setMotion(null), 850)
  }, [focusedId, visibleIds])
  // Approval inside an enlarged card advances with the same slow slide as the
  // next arrow: current card exits left, incoming card enters from the right.
  const advanceTo = useCallback((targetId: string) => {
    if (!focusedId || focusedId === targetId) return
    lockScroll()
    setMotion({ from: focusedId, to: targetId, direction: 1 })
    setRawFocusedId(targetId)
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
      // An open image lightbox owns backdrop clicks: closing the preview must
      // not also restore the card. The lightbox is portaled to <body>, so its
      // clicks never match the focused-card checks below.
      if (document.body.classList.contains('has-lightbox')) return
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
      // Modals are fixed overlays; their clicks must not restore the card.
      if (element?.closest('.comic-modal')) return
      // Navigation arrows sit outside the card and must not count as blank space.
      if (element?.closest('.pipeline-nav')) return
      if (element?.closest('.pipeline-card.is-focused')) return
      restore()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      // An open lightbox owns Escape and the arrow keys; don't move the card.
      if (document.body.classList.contains('has-lightbox')) return
      if (document.querySelector('.comic-modal')) return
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
    () => ({ focusedId, motion, visibleIds, pageLabel, focus, advanceTo, restore, next, prev }),
    [focusedId, motion, visibleIds, pageLabel, focus, advanceTo, restore, next, prev],
  )

  return (
    <main className={`page-shell comic-shell${focusedId ? ' has-focused-card' : ''}`}>
      <ModelPickerProvider s1={s1}>
        <CardFocusContext.Provider value={cardFocus}>
          <header className="page-head">
            <div>
              <RouteLink className="back-link" to="/">
                <Icon name="back" size={16} /> 返回首页
              </RouteLink>
              <div className="page-kicker">Comic Factory · 一次只做一页</div>
              <h1 className="page-title">漫画工坊 · 先建项目，再写一页</h1>
              <p className="page-subtitle">
                建好漫画项目 → 创建第一页 → 写下这一页的故事。后面的分格、提示词、出图与导出（PDF / CBZ / PNG）会按审核进度逐张出现；模型设置集中在弹窗里，默认 qwen4:35b。
              </p>
            </div>
            <div className="comic-head-actions">
              <span className="hero-badge">S1–S5 · 本地优先</span>
              <button type="button" className="btn small ghost" onClick={() => setShowLogs(true)}>
                查看调用日志
              </button>
            </div>
          </header>

          <ComicPipeline
            s1={s1}
            visibleIds={visibleIds}
            onOpenEditor={() => { if (selected) setEditingProjectId(selected.id) }}
            onStartNewPage={() => {
              if (selected) {
                s1.startNewPage(selected.id)
                setEditingProjectId(selected.id)
              }
            }}
          />

          {showLogs && (
            <ComicLogPanel logs={s1.logs} onClear={s1.clearLogs} onClose={() => setShowLogs(false)} />
          )}
        </CardFocusContext.Provider>
      </ModelPickerProvider>
    </main>
  )
}
