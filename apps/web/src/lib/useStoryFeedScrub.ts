import { useEffect, useRef, useState, type RefObject } from 'react'

interface Gesture {
  startX: number
  startY: number
  startRatio: number
  mode: '' | 'x' | 'y'
}

/** Horizontal drag along the bottom strip scrubs audio, like WeChat Channels / Douyin. */
export function useStoryFeedScrub(
  targetRef: RefObject<HTMLElement | null>,
  duration: number,
  time: number,
  seek: (ratio: number) => void,
  onTap?: () => void,
): boolean {
  const gesture = useRef<Gesture | null>(null)
  const latest = useRef({ duration, time, seek, onTap })
  const [scrubbing, setScrubbing] = useState(false)

  useEffect(() => {
    latest.current = { duration, time, seek, onTap }
  }, [duration, time, seek, onTap])

  useEffect(() => {
    const element = targetRef.current
    if (!element) return
    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return
      const { duration: dur, time: current } = latest.current
      const touch = event.touches[0]
      gesture.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        startRatio: dur ? current / dur : 0,
        mode: '',
      }
    }
    const onMove = (event: TouchEvent) => {
      const g = gesture.current
      if (!g || event.touches.length !== 1) return
      const touch = event.touches[0]
      const dx = touch.clientX - g.startX
      const dy = touch.clientY - g.startY
      if (!g.mode) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        g.mode = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
        if (g.mode === 'x') setScrubbing(true)
      }
      if (g.mode !== 'x') return
      // Roughly one full-width drag covers the whole track.
      const span = Math.max(1, element.clientWidth * 0.85)
      seek(Math.min(1, Math.max(0, g.startRatio + dx / span)))
    }
    const onEnd = (event: TouchEvent) => {
      const g = gesture.current
      if (g?.mode === 'x') setScrubbing(false)
      else if (g?.mode === '') {
        // The gesture overlay sits above the bottom buttons: forward taps to
        // the button underneath, otherwise tap toggles play/pause.
        const touch = event.changedTouches[0]
        const zone = targetRef.current
        const previous = zone?.style.pointerEvents
        if (zone) zone.style.pointerEvents = 'none'
        const under = touch ? document.elementFromPoint(touch.clientX, touch.clientY) : null
        if (zone) zone.style.pointerEvents = previous ?? ''
        const control = under?.closest('button, a') as HTMLElement | null
        if (control && zone?.parentElement?.contains(control)) control.click()
        else latest.current.onTap?.()
      }
      gesture.current = null
    }
    element.addEventListener('touchstart', onStart, { passive: true })
    element.addEventListener('touchmove', onMove, { passive: true })
    element.addEventListener('touchend', onEnd, { passive: true })
    element.addEventListener('touchcancel', onEnd, { passive: true })
    return () => {
      element.removeEventListener('touchstart', onStart)
      element.removeEventListener('touchmove', onMove)
      element.removeEventListener('touchend', onEnd)
      element.removeEventListener('touchcancel', onEnd)
    }
  }, [targetRef, seek])

  return scrubbing
}
