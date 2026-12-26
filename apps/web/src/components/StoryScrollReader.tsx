import { useEffect, useRef, useState } from 'react'
import { claimAudioPlayback, releaseAudioPlayback } from '../lib/audioPlayback'
import { audioUrl } from '../lib/comfyAudio'
import { imageUrl } from '../lib/comfyClient'
import { versionShortLabel } from '../lib/storyAudioVersions'
import { formatTime } from '../lib/storyBookExport'
import type { ComfyOutputImage } from '../lib/comfyTypes'
import type { StoryAudioVersion } from '../lib/storyTypes'
import { Icon } from './Icon'
import { RisingNarration } from './RisingNarration'

interface Props {
  title: string
  versions: StoryAudioVersion[]
  activeId: string
  onSelectVersion: (id: string) => void
  cover?: ComfyOutputImage | null
}

const SPEEDS = [1, 1.25, 1.5, 0.75]

/** Distraction-free storybook: blurred cover ambience + language versions + rising text. */
export function StoryScrollReader({ title, versions, activeId, onSelectVersion, cover }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speedIndex, setSpeedIndex] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)

  const active = versions.find((item) => item.id === activeId) ?? versions[0]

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
  }, [])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    element.pause()
    element.currentTime = 0
    setTime(0)
    setDuration(0)
    setPlaying(false)
  }, [active.id])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    element.playbackRate = SPEEDS[speedIndex]
    element.volume = muted ? 0 : volume
  }, [speedIndex, muted, volume])

  const toggle = () => {
    const element = audioRef.current
    if (!element) return
    if (element.paused) {
      if (element.ended) element.currentTime = 0
      void element.play().catch(() => { /* browser blocked playback */ })
    } else {
      element.pause()
    }
  }

  const seek = (value: number) => {
    const element = audioRef.current
    if (!element || !duration) return
    element.currentTime = (value / 1000) * duration
    setTime(element.currentTime)
  }

  const speed = SPEEDS[speedIndex]
  const background = cover ? imageUrl(cover) : undefined
  if (!active) return null

  return (
    <div className={`story-scroll-reader${playing ? ' is-playing' : ''}`}>
      <div
        className={`story-blur-bg${cover ? ' has-cover' : ''}`}
        style={background ? { backgroundImage: `url("${background}")` } : undefined}
        aria-hidden="true"
      />
      <div className="story-blur-veil" aria-hidden="true" />
      <header className="story-reader-head">
        {cover && <img className="story-reader-thumb" src={background} alt="封面" />}
        <span className="story-reader-kicker">✦ 有声故事书</span>
        {versions.length > 1 && (
          <div className="story-reader-langs" role="group" aria-label="选择播放语种">
            {versions.map((version) => (
              <button
                type="button"
                key={version.id}
                className={`story-reader-lang${version.id === active.id ? ' is-active' : ''}`}
                aria-pressed={version.id === active.id}
                title={`${versionShortLabel(version)} · ${version.voiceLabel}`}
                onClick={() => onSelectVersion(version.id)}
              >
                {versionShortLabel(version)}
              </button>
            ))}
          </div>
        )}
        <h3>{title}</h3>
        <small>
          朗读 · {active.voiceLabel}
          {active.audioFormat ? ` · ${active.audioFormat}` : ''}
        </small>
      </header>

      <RisingNarration
        audioRef={audioRef}
        narration={active.text}
        duration={duration}
        playing={playing}
      />

      <footer className="story-reader-bar">
        <button
          type="button"
          className="story-reader-play"
          aria-label={playing ? '暂停朗读' : '开始朗读'}
          onClick={toggle}
        >
          {playing
            ? <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z" fill="currentColor" /></svg>
            : <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true"><path d="M8 5l11 7-11 7V5z" fill="currentColor" /></svg>}
        </button>
        <div className="story-reader-progress">
          <div className="story-reader-time">
            <span>{playing ? '正在朗读' : '边听边读'}</span>
            <span>{formatTime(time)} / {formatTime(duration)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1000}
            value={duration ? Math.round((time / duration) * 1000) : 0}
            aria-label="播放进度"
            onChange={(event) => seek(Number(event.target.value))}
          />
        </div>
        <button
          type="button"
          className="story-reader-speed"
          title="切换播放速度"
          aria-label={`播放速度 ${speed} 倍`}
          onClick={() => setSpeedIndex((index) => (index + 1) % SPEEDS.length)}
        >
          {speed}×
        </button>
      </footer>

      <div className="story-reader-volume">
        <button
          type="button"
          className="story-reader-mute"
          aria-label={muted ? '取消静音' : '静音'}
          onClick={() => setMuted((value) => !value)}
        >
          <Icon name="wave" size={14} />
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={muted ? 0 : volume}
          aria-label="音量"
          onChange={(event) => { setVolume(Number(event.target.value)); setMuted(false) }}
        />
      </div>

      <audio ref={audioRef} src={audioUrl(active.audio)} preload="metadata" />
    </div>
  )
}
