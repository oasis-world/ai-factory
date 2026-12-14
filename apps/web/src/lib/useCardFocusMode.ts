import { useCallback, useEffect, useRef, useState } from 'react'
import type { CardMotion } from '../components/CardFocus'

/**
 * Enlarged-card mode for the comic pipeline: which card is focused, the
 * slide motion between cards, body scroll locking and the global
 * click/Escape/arrow handling that belongs to the comic page.
 */
export function useCardFocusMode(visibleIds: readonly string[]) {
  const [rawFocusedId, setRawFocusedId] = useState('')
  const [motion, setMotion] = useState<CardMotion | null>(null)
  const motionTimer = useRef(0)
  const scrollLockY = useRef(0)

  // A card that becomes hidden is treated as restored without an extra render.
  const focusedId = rawFocusedId && visibleIds.includes(rawFocusedId) ? rawFocusedId : ''

  useEffect(() => () => window.clearTimeout(motionTimer.current), [])

  // `overflow: hidden` makes the browser roll the page back when the scrollbar
  // disappears, which visibly shifts the centred card. Freezing the body with
  // a negative top keeps the exact scroll position instead.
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
  }, [focusedId, visibleIds, lockScroll])
  // Approval inside an enlarged card advances with the same slow slide as the
  // next arrow: current card exits left, incoming card enters from the right.
  const advanceTo = useCallback((targetId: string) => {
    if (!focusedId || focusedId === targetId) return
    lockScroll()
    setMotion({ from: focusedId, to: targetId, direction: 1 })
    setRawFocusedId(targetId)
    window.clearTimeout(motionTimer.current)
    motionTimer.current = window.setTimeout(() => setMotion(null), 850)
  }, [focusedId, lockScroll])
  const next = useCallback(() => step(1), [step])
  const prev = useCallback(() => step(-1), [step])

  // Clicking the empty space beside an enlarged card used to restore it;
  // that behaviour is temporarily disabled below. Pressing Escape still
  // restores it.
  useEffect(() => {
    if (!focusedId) return
    /* Temporarily disabled: clicking blank space no longer restores the card.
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
      // Exporting clicks a temporary <a download> appended to <body>; that
      // synthetic click is outside the card but must not restore it.
      if (element?.closest('a[download]')) return
      if (element?.closest('.pipeline-card.is-focused')) return
      restore()
    }
    */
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
    // document.addEventListener('click', onClick, true) // temporarily disabled
    document.addEventListener('keydown', onKeyDown)
    return () => {
      // document.removeEventListener('click', onClick, true) // temporarily disabled
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [focusedId, restore, next, prev])

  return { focusedId, motion, focus, advanceTo, restore, next, prev }
}
