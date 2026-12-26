import { useCallback, useEffect, useRef, useState } from 'react'
import { claimAudioPlayback, releaseAudioPlayback } from './audioPlayback'
import {
  clearStoryFeedProgress, getStoryFeedProgress, saveStoryFeedProgress,
} from './storyFeedProgress'
import { rememberedPosition, shouldSkipNextToggle, startPlayback } from './storyFeedAudioUtils'

interface Props {
  bookId: string
  active: boolean
  autoNext: boolean
  hasNext: boolean
  versionId: string
  onNext: () => void
  onActivePlayChange?: (playing: boolean) => void
}

/** Feed audio: autoplay, per-book progress, loop vs auto-next, seamless voice switch. */
export function useStoryFeedAudio({
  bookId, active, autoNext, hasNext, versionId, onNext, onActivePlayChange,
}: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const preserveRef = useRef<{ time: number; id: string } | null>(null)
  const restoreRef = useRef<number | null>(null)
  const suppressSaveRef = useRef(false)
  const lastSavedRef = useRef(-1)
  const versionIdRef = useRef(versionId)
  const activeRef = useRef(active)
  const bookIdRef = useRef(bookId)
  const autoNextRef = useRef(autoNext)
  const hasNextRef = useRef(hasNext)
  const onNextRef = useRef(onNext)

  useEffect(() => {
    versionIdRef.current = versionId
    activeRef.current = active
    bookIdRef.current = bookId
    autoNextRef.current = autoNext
    hasNextRef.current = hasNext
    onNextRef.current = onNext
  }, [versionId, active, bookId, autoNext, hasNext, onNext])

  const savePosition = useCallback((seconds: number) => {
    const whole = Math.floor(seconds)
    if (whole === lastSavedRef.current) return
    lastSavedRef.current = whole
    saveStoryFeedProgress(bookIdRef.current, seconds)
  }, [])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    const onPlay = () => { claimAudioPlayback(element); setPlaying(true); onActivePlayChange?.(true) }
    const onPause = () => {
      setPlaying(false)
      if (!suppressSaveRef.current) savePosition(element.currentTime)
      releaseAudioPlayback(element)
    }
    const onTime = () => {
      setTime(element.currentTime)
      if (suppressSaveRef.current) {
        if (element.currentTime === 0) suppressSaveRef.current = false
        return
      }
      savePosition(element.currentTime)
    }
    const onMeta = () => {
      setDuration(element.duration || 0)
      const saved = preserveRef.current
      if (saved && saved.id === versionIdRef.current) {
        preserveRef.current = null
        const position = Math.min(saved.time, element.duration || saved.time)
        element.currentTime = position
        setTime(position)
        savePosition(position)
        if (activeRef.current) startPlayback(element)
        return
      }
      if (activeRef.current && restoreRef.current !== null) {
        const position = rememberedPosition(restoreRef.current, element.duration || 0)
        restoreRef.current = null
        element.currentTime = position
        setTime(position)
      }
    }
    const onEnded = () => {
      setPlaying(false)
      clearStoryFeedProgress(bookIdRef.current)
      lastSavedRef.current = -1
      // Muted autoplay fallback hasn't been unlocked by a gesture yet; don't skip the feed.
      if (activeRef.current && autoNextRef.current && hasNextRef.current && !element.muted) onNextRef.current()
      else setTime(element.duration || 0)
    }
    const onDuration = () => setDuration(element.duration || 0)
    element.addEventListener('play', onPlay)
    element.addEventListener('pause', onPause)
    element.addEventListener('timeupdate', onTime)
    element.addEventListener('seeked', onTime)
    element.addEventListener('durationchange', onDuration)
    element.addEventListener('loadedmetadata', onMeta)
    element.addEventListener('ended', onEnded)
    // Cached audio can fire loadedmetadata before React attaches listeners.
    if (element.readyState >= HTMLMediaElement.HAVE_METADATA) onMeta()
    setTime(element.currentTime)
    if (!element.paused) onPlay()
    return () => {
      savePosition(element.currentTime)
      element.removeEventListener('play', onPlay)
      element.removeEventListener('pause', onPause)
      element.removeEventListener('timeupdate', onTime)
      element.removeEventListener('seeked', onTime)
      element.removeEventListener('durationchange', onDuration)
      element.removeEventListener('loadedmetadata', onMeta)
      element.removeEventListener('ended', onEnded)
      releaseAudioPlayback(element)
    }
  }, [onActivePlayChange, savePosition])

  // Keep the progress label moving smoothly between browser timeupdate ticks.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const tick = () => {
      const element = audioRef.current
      if (element) setTime(element.currentTime)
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [playing])

  // Autoplay the active book at its remembered position; save & stop when leaving.
  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    if (!active) {
      savePosition(element.currentTime)
      suppressSaveRef.current = true
      element.pause()
      element.currentTime = 0
      return
    }
    suppressSaveRef.current = false
    const remembered = getStoryFeedProgress(bookIdRef.current)
    if (remembered > 0) {
      const position = rememberedPosition(remembered, element.duration || 0)
      if (position > 0) {
        restoreRef.current = position
        if (element.duration) element.currentTime = position
      } else {
        clearStoryFeedProgress(bookIdRef.current)
        lastSavedRef.current = -1
      }
    }
    if (element.paused) startPlayback(element)
  }, [active, savePosition])

  const toggle = useCallback(() => {
    if (shouldSkipNextToggle()) return
    const element = audioRef.current
    if (!element) return
    if (element.paused) {
      element.muted = false
      if (element.ended) element.currentTime = 0
      startPlayback(element)
    } else {
      element.pause()
    }
  }, [])

  /** Remember the current clock just before switching to another voice/language. */
  const prepareVersionSwitch = useCallback((id: string, currentId: string) => {
    if (id === currentId) return false
    const element = audioRef.current
    preserveRef.current = element ? { time: element.currentTime, id } : null
    return true
  }, [])

  const seek = useCallback((ratio: number) => {
    const element = audioRef.current
    if (!element || !element.duration) return
    element.currentTime = Math.max(0, Math.min(1, ratio)) * element.duration
    setTime(element.currentTime)
    savePosition(element.currentTime)
  }, [savePosition])

  return { audioRef, playing, time, duration, toggle, seek, prepareVersionSwitch }
}
