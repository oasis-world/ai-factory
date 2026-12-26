import { useEffect, type MutableRefObject, type RefObject } from 'react'
import { startPlayback } from './storyFeedAudioUtils'

/** Resume audio on return from background / lock screen unless the user paused. */
export function useResumeOnVisible<T>(
  audioRef: RefObject<HTMLAudioElement | null>,
  trackRef: MutableRefObject<T | null>,
  userPausedRef: MutableRefObject<boolean>,
): void {
  useEffect(() => {
    const resume = () => {
      const element = audioRef.current
      if (document.visibilityState === 'visible' && element && !userPausedRef.current
        && trackRef.current && element.paused) startPlayback(element)
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    return () => {
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
    }
  }, [audioRef, trackRef, userPausedRef])
}
