import { useCallback, useEffect, useRef, useState } from 'react'
import { audioUrl } from './comfyAudio'
import { claimAudioPlayback, releaseAudioPlayback } from './audioPlayback'
import { clearStoryFeedProgress, getStoryFeedProgress, saveStoryFeedProgress } from './storyFeedProgress'
import {
  rememberedPosition, setAudioSessionPlayback, startPlayback,
} from './storyFeedAudioUtils'
import { registerMediaSession } from './storyFeedMediaSession'
import { useResumeOnVisible } from './useStoryFeedVisibility'
import type { StoryAudioVersion } from './storyTypes'
import type { StoryFeedBook } from './storyFeedTypes'

interface Props {
  books: StoryFeedBook[]
  activeIndex: number
  activeVersionId: string
  autoNext: boolean
  onSelectIndex: (index: number) => void
}

interface Track {
  bookId: string
  versionId: string
}

type LoadTrack = (book: StoryFeedBook, version: StoryAudioVersion, autoplay: boolean) => void

function versionOf(book: StoryFeedBook, versionId?: string): StoryAudioVersion {
  return book.versions.find((item) => item.id === versionId) ?? book.versions[0]
}

/** One persistent audio element + Media Session for lock-screen / background playback. */
export function useStoryFeedPlayer({
  books, activeIndex, activeVersionId, autoNext, onSelectIndex,
}: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  const refs = useRef({ books, activeIndex, activeVersionId, autoNext, onSelectIndex })
  useEffect(() => { refs.current = { books, activeIndex, activeVersionId, autoNext, onSelectIndex } })

  const trackRef = useRef<Track | null>(null)
  const preserveRef = useRef<{ time: number; versionId: string } | null>(null)
  const restoreRef = useRef<number | null>(null)
  const suppressSaveRef = useRef(false)
  const lastSavedRef = useRef(-1)
  const lastTimeRef = useRef(0)
  const manualSeekUntilRef = useRef(0)
  const userPausedRef = useRef(false)

  const savePosition = useCallback((bookId: string, seconds: number) => {
    const whole = Math.floor(seconds)
    if (!bookId || whole === lastSavedRef.current) return
    lastSavedRef.current = whole
    saveStoryFeedProgress(bookId, seconds)
  }, [])

  // Reuse the same element across books: iOS needs the src swap inside a media event.
  const loadTrack: LoadTrack = useCallback((book, version, autoplay) => {
    const element = audioRef.current
    if (!element) return
    const next = { bookId: book.id, versionId: version.id }
    const current = trackRef.current
    if (current?.bookId === next.bookId && current.versionId === next.versionId) {
      if (autoplay && element.paused) startPlayback(element)
      return
    }
    const preserve = preserveRef.current
    preserveRef.current = null
    if (current) savePosition(current.bookId, element.currentTime)
    suppressSaveRef.current = true
    element.pause()
    element.loop = true
    element.src = audioUrl(version.audio)
    element.currentTime = 0
    trackRef.current = next
    const remembered = preserve?.versionId === version.id
      ? preserve.time : getStoryFeedProgress(book.id)
    const position = rememberedPosition(remembered, element.duration || 0)
    restoreRef.current = position > 0 ? position : null
    if (position === 0) { clearStoryFeedProgress(book.id); lastSavedRef.current = -1 }
    if (element.duration) { element.currentTime = position; setTime(position) } else setTime(0)
    setDuration(element.duration || 0)
    lastTimeRef.current = position
    suppressSaveRef.current = false
    if (autoplay) startPlayback(element)
  }, [savePosition])

  const jump = useCallback((delta: number) => {
    const { books: list, activeIndex: idx, activeVersionId: vid, onSelectIndex: select } = refs.current
    const target = idx + delta
    if (target < 0 || target >= list.length) return
    const book = list[target]
    loadTrack(book, versionOf(book, book.id === list[idx]?.id ? vid : undefined), true)
    select(target)
  }, [loadTrack])

  const handleTrackEnd = useCallback(() => {
    const current = trackRef.current
    if (!current) return
    clearStoryFeedProgress(current.bookId)
    lastSavedRef.current = -1
    const { books: list, activeIndex: idx, autoNext: next, onSelectIndex: select } = refs.current
    if (next && idx >= 0 && idx < list.length - 1) {
      const book = list[idx + 1]
      loadTrack(book, versionOf(book), true)
      select(idx + 1)
    } else {
      lastTimeRef.current = 0
    }
  }, [loadTrack])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    const onPlay = () => { userPausedRef.current = false; claimAudioPlayback(element); setPlaying(true) }
    const onPlaying = () => {
      setAudioSessionPlayback()
      registerMediaSession(element, refs.current.books, trackRef.current, jump)
    }
    const onPause = () => {
      setPlaying(false)
      if (!suppressSaveRef.current && trackRef.current) savePosition(trackRef.current.bookId, element.currentTime)
      releaseAudioPlayback(element)
      if (navigator.mediaSession) navigator.mediaSession.playbackState = 'paused'
    }
    const onTime = () => {
      const t = element.currentTime
      const dur = element.duration
      if (dur > 0 && performance.now() > manualSeekUntilRef.current
        && lastTimeRef.current > Math.max(3, dur - 6) && t < 1.5) {
        handleTrackEnd()
        return
      }
      lastTimeRef.current = t
      setTime(t)
      if (!suppressSaveRef.current && trackRef.current) savePosition(trackRef.current.bookId, t)
    }
    const onMeta = () => {
      setDuration(element.duration || 0)
      const saved = restoreRef.current
      if (saved === null) return
      restoreRef.current = null
      const position = rememberedPosition(saved, element.duration || 0)
      element.currentTime = position
      setTime(position)
      lastTimeRef.current = position
    }
    const listeners: Array<[string, EventListener]> = [
      ['play', onPlay], ['playing', onPlaying], ['pause', onPause], ['timeupdate', onTime],
      ['seeked', onTime], ['loadedmetadata', onMeta], ['ended', handleTrackEnd],
    ]
    listeners.forEach(([name, fn]) => element.addEventListener(name, fn))
    return () => {
      if (trackRef.current) savePosition(trackRef.current.bookId, element.currentTime)
      listeners.forEach(([name, fn]) => element.removeEventListener(name, fn))
      releaseAudioPlayback(element)
    }
  }, [handleTrackEnd, jump, loadTrack, savePosition])

  const activeBook = books[activeIndex]
  const expected = activeBook ? versionOf(activeBook, activeVersionId) : null
  const expectedKey = `${activeBook?.id ?? ''}|${expected?.id ?? ''}`
  useEffect(() => {
    if (activeBook && expected) loadTrack(activeBook, expected, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expectedKey, loadTrack])

  useResumeOnVisible(audioRef, trackRef, userPausedRef)

  const toggle = useCallback(() => {
    const element = audioRef.current
    if (!element) return
    if (element.paused) { element.muted = false; startPlayback(element) }
    else { userPausedRef.current = true; element.pause() }
  }, [])

  const seek = useCallback((ratio: number) => {
    const element = audioRef.current
    const duration = element?.duration ?? 0
    if (!element || !Number.isFinite(duration) || duration <= 0 || !trackRef.current) return
    manualSeekUntilRef.current = performance.now() + 2500 // long drags + end-wrap guard
    element.currentTime = Math.max(0, Math.min(1, ratio)) * duration
    lastTimeRef.current = element.currentTime
    setTime(element.currentTime)
    savePosition(trackRef.current.bookId, element.currentTime)
  }, [savePosition])

  const prepareVersionSwitch = useCallback((id: string) => {
    if (trackRef.current?.versionId === id) return false
    preserveRef.current = { time: audioRef.current?.currentTime ?? 0, versionId: id }
    return true
  }, [])

  return {
    audioRef, playing, time, duration, toggle, seek, jump, prepareVersionSwitch,
  }
}
