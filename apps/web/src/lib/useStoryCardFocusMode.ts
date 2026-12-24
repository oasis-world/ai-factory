import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Story Studio enlarged-card mode: one card centred while the others hide,
 * body scroll lock, and Escape / arrow-key navigation (same as Comic Factory).
 */
export function useStoryCardFocusMode(visibleIds: readonly string[]) {
  const [rawFocusedId, setRawFocusedId] = useState('')
  const [focusSize, setFocusSize] = useState<{ id: string; width: number } | null>(null)
  const focusedId = rawFocusedId && visibleIds.includes(rawFocusedId) ? rawFocusedId : ''
  const scrollLockY = useRef(0)
  const widths = useRef<Record<string, number>>({})

  // A focused card can disappear (e.g. deleting the last saved page).
  if (rawFocusedId && !focusedId) setRawFocusedId('')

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
  useEffect(() => {
    if (!focusedId) unlockScroll()
  }, [focusedId, unlockScroll])

  const captureWidths = useCallback(() => {
    const map: Record<string, number> = {}
    document.querySelectorAll<HTMLElement>('.story-card[data-card-id]').forEach((element) => {
      const id = element.dataset.cardId
      if (id) map[id] = Math.round(element.getBoundingClientRect().width)
    })
    widths.current = map
    return map
  }, [])

  const focus = useCallback((id: string) => {
    const map = captureWidths()
    setFocusSize({ id, width: map[id] ?? 0 })
    lockScroll()
    setRawFocusedId(id)
  }, [captureWidths, lockScroll])
  const restore = useCallback(() => {
    unlockScroll()
    setRawFocusedId('')
    setFocusSize(null)
  }, [unlockScroll])

  const step = useCallback((delta: 1 | -1) => {
    const index = visibleIds.indexOf(focusedId)
    if (index < 0) return
    const target = visibleIds[index + delta]
    if (!target) return
    setFocusSize({ id: target, width: widths.current[target] ?? 0 })
    lockScroll()
    setRawFocusedId(target)
  }, [focusedId, visibleIds, lockScroll])
  const next = useCallback(() => step(1), [step])
  const prev = useCallback(() => step(-1), [step])

  useEffect(() => {
    if (!focusedId) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector('.story-modal')) return
      const element = event.target as HTMLElement | null
      const typing = !!element
        && (/^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) || element.isContentEditable)
      if (event.key === 'ArrowLeft' && !typing) { event.preventDefault(); prev(); return }
      if (event.key === 'ArrowRight' && !typing) { event.preventDefault(); next(); return }
      if (event.key !== 'Escape') return
      if (document.querySelector('.story-img-confirm, .story-recent-confirm')) return
      const active = document.activeElement as HTMLElement | null
      if (active && active !== document.body) active.blur()
      restore()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [focusedId, restore, next, prev])

  const focusWidth = focusSize && focusSize.id === focusedId ? focusSize.width : 0
  return { focusedId, focusWidth, visibleIds, focus, restore, next, prev }
}
