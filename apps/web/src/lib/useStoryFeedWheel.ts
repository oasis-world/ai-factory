import { useEffect, useRef, type RefObject } from 'react'

interface WheelState {
  accum: number
  dir: number
  until: number
}

/** Turn small wheel/trackpad gestures into one-slide steps; CSS snap alone swallows them on desktop. */
export function useStoryFeedWheel(
  containerRef: RefObject<HTMLDivElement | null>,
  activeIndex: number,
  scrollToIndex: (index: number) => void,
  total: number,
): void {
  const stateRef = useRef<WheelState>({ accum: 0, dir: 0, until: 0 })

  useEffect(() => {
    const container = containerRef.current
    if (!container || total < 2) return
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      const dir = Math.sign(event.deltaY)
      if (!dir) return
      event.preventDefault()
      const now = performance.now()
      const state = stateRef.current
      if (state.dir !== dir || now > state.until) {
        state.accum = 0
        state.dir = dir
        state.until = now + 650
      }
      state.accum += Math.abs(event.deltaY)
      const threshold = Math.min(120, Math.max(40, container.clientHeight * 0.08))
      if (state.accum < threshold) return
      state.accum = 0
      state.until = now + 700
      const target = activeIndex + dir
      if (target >= 0 && target < total) scrollToIndex(target)
    }
    container.addEventListener('wheel', onWheel, { passive: false })
    return () => container.removeEventListener('wheel', onWheel)
  }, [containerRef, activeIndex, scrollToIndex, total])
}
