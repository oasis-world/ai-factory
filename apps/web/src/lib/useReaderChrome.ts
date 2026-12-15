import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const IDLE_MS = 3000

/**
 * Reader chrome fades away after 3s without interaction; pointer movement,
 * wheel and keyboard activity bring it back. Tapping the page toggles it
 * immediately. Only the comic page stays visible while the chrome is hidden.
 */
export function useReaderChrome(overlayRef: RefObject<HTMLDivElement | null>) {
  const [visible, setVisible] = useState(true)
  const visibleRef = useRef(true)
  const timer = useRef(0)

  const wake = useCallback(() => {
    visibleRef.current = true
    setVisible(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      visibleRef.current = false
      setVisible(false)
    }, IDLE_MS)
  }, [])

  const hide = useCallback(() => {
    visibleRef.current = false
    setVisible(false)
    window.clearTimeout(timer.current)
  }, [])

  const toggle = useCallback(() => {
    if (visibleRef.current) hide()
    else wake()
  }, [hide, wake])

  useEffect(() => {
    const overlay = overlayRef.current
    // No pointerdown wake: a tap must be able to hide the chrome again.
    // Taps are handled by the stage (toggle), swipes wake on pointerup.
    overlay?.addEventListener('pointermove', wake)
    // Start idle immediately; visible already starts as true on mount.
    timer.current = window.setTimeout(() => {
      visibleRef.current = false
      setVisible(false)
    }, IDLE_MS)
    return () => {
      window.clearTimeout(timer.current)
      overlay?.removeEventListener('pointermove', wake)
    }
  }, [wake, overlayRef])

  return { visible, wake, toggle }
}
