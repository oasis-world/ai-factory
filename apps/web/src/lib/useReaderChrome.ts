import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const IDLE_MS = 3000

/**
 * Reader chrome fades away after a few seconds of inactivity; any pointer or
 * keyboard activity brings it back. Only the comic page stays visible.
 */
export function useReaderChrome(overlayRef: RefObject<HTMLDivElement | null>) {
  const [visible, setVisible] = useState(true)
  const timer = useRef(0)

  const wake = useCallback(() => {
    setVisible(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setVisible(false), IDLE_MS)
  }, [])

  useEffect(() => {
    const overlay = overlayRef.current
    overlay?.addEventListener('pointermove', wake)
    overlay?.addEventListener('pointerdown', wake)
    // Start idle immediately; visible already starts as true on mount.
    timer.current = window.setTimeout(() => setVisible(false), IDLE_MS)
    return () => {
      window.clearTimeout(timer.current)
      overlay?.removeEventListener('pointermove', wake)
      overlay?.removeEventListener('pointerdown', wake)
    }
  }, [wake, overlayRef])

  return { visible, wake }
}
