import { useCallback, useEffect, useState, type RefObject } from 'react'
import { claimAudioPlayback, releaseAudioPlayback } from './audioPlayback'

export const STORY_READER_SPEEDS = [1, 1.25, 1.5, 0.75]

/** Audio player state for the card-03 storybook reader. */
export function useStoryReaderAudio(
  audioRef: RefObject<HTMLAudioElement | null>, activeId: string,
) {
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speedIndex, setSpeedIndex] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    const onPlay = () => { claimAudioPlayback(element); setPlaying(true) }
    const onPause = () => { setPlaying(false); releaseAudioPlayback(element) }
    const onEnded = () => { setPlaying(false); setTime(element.duration || 0) }
    const onTime = () => setTime(element.currentTime)
    const onMeta = () => setDuration(element.duration || 0)
    element.addEventListener('play', onPlay)
    element.addEventListener('pause', onPause)
    element.addEventListener('ended', onEnded)
    element.addEventListener('timeupdate', onTime)
    element.addEventListener('loadedmetadata', onMeta)
    element.addEventListener('durationchange', onMeta)
    return () => {
      element.removeEventListener('play', onPlay)
      element.removeEventListener('pause', onPause)
      element.removeEventListener('ended', onEnded)
      element.removeEventListener('timeupdate', onTime)
      element.removeEventListener('loadedmetadata', onMeta)
      element.removeEventListener('durationchange', onMeta)
      releaseAudioPlayback(element)
    }
  }, [audioRef])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    element.pause()
    element.currentTime = 0
    setTime(0)
    setDuration(0)
    setPlaying(false)
  }, [audioRef, activeId])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    element.playbackRate = STORY_READER_SPEEDS[speedIndex]
    element.volume = muted ? 0 : volume
  }, [audioRef, speedIndex, muted, volume])

  const toggle = useCallback(() => {
    const element = audioRef.current
    if (!element) return
    if (element.paused) {
      if (element.ended) element.currentTime = 0
      void element.play().catch(() => { /* browser blocked playback */ })
    } else element.pause()
  }, [audioRef])

  const seek = useCallback((value: number) => {
    const element = audioRef.current
    if (!element || !duration) return
    element.currentTime = (value / 1000) * duration
    setTime(element.currentTime)
  }, [audioRef, duration])

  return {
    playing, time, duration, speed: STORY_READER_SPEEDS[speedIndex], volume, muted,
    setSpeedIndex, setVolume, setMuted, toggle, seek,
  }
}
