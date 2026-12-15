import { useEffect, useRef, type RefObject } from 'react'

const WHEEL_STEP = 44
const WHEEL_LOCK_MS = 260

/**
 * Wheel / keyboard page turning for the focused plaza reader. One wheel
 * gesture flips exactly one page; the lock keeps trackpads from skipping.
 */
export function usePlazaReaderInput(
  overlayRef: RefObject<HTMLDivElement | null>,
  go: (delta: number) => void,
  jumpTo: (index: number) => void,
  total: number,
  onClose: () => void,
  wake: () => void,
  paused = false,
) {
  const wheelDelta = useRef(0)
  const wheelAt = useRef(0)

  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return
    const onWheel = (event: WheelEvent) => {
      if (paused) return
      wake()
      event.preventDefault()
      const now = Date.now()
      if (now - wheelAt.current < WHEEL_LOCK_MS) return
      wheelDelta.current += event.deltaY
      if (Math.abs(wheelDelta.current) < WHEEL_STEP) return
      go(wheelDelta.current > 0 ? 1 : -1)
      wheelDelta.current = 0
      wheelAt.current = now
    }
    overlay.addEventListener('wheel', onWheel, { passive: false })
    return () => overlay.removeEventListener('wheel', onWheel)
  }, [go, wake, overlayRef, paused])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (paused) return
      wake()
      if (event.key === 'Escape') { onClose(); return }
      const onControl = (event.target as HTMLElement | null)
        ?.closest('button, input, select, textarea')
      if (event.key === ' ' && onControl) return
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === 'PageDown' || event.key === ' ') {
        event.preventDefault(); go(1)
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault(); go(-1)
      } else if (event.key === 'Home') {
        jumpTo(0)
      } else if (event.key === 'End') {
        jumpTo(total - 1)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, jumpTo, total, onClose, wake, paused])
}
