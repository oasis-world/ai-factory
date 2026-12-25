import { useEffect, useRef, useState } from 'react'
import { claimAudioPlayback, releaseAudioPlayback } from '../lib/audioPlayback'
import { audioUrl } from '../lib/comfyAudio'
import { imageUrl } from '../lib/comfyClient'
import { formatTime } from '../lib/storyBookExport'
import type { ComicAudioRef } from '../lib/comicVoiceTypes'
import type { ComfyOutputImage } from '../lib/comfyTypes'
import { Icon } from './Icon'
import { RisingNarration } from './RisingNarration'

export interface StoryFeedBook {
  id: string
  title: string
  narration: string
  cover: ComfyOutputImage | null
  audio: ComicAudioRef
  voiceLabel: string
  createdAt: number
}

interface Props {
  book: StoryFeedBook
  index: number
  active: boolean
  muted: boolean
  liked: boolean
  saved: boolean
  onToggleLike: () => void
  onToggleSave: () => void
  onComment: () => void
  onShare: () => void
  onNext: () => void
  onActivePlayChange?: (playing: boolean) => void
}

/** One full-screen TapTap-style storybook slide: cover, rising text, social rail. */
export function StoryFeedSlide({
  book, index, active, muted, liked, saved,
  onToggleLike, onToggleSave, onComment, onShare, onNext, onActivePlayChange,
}: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    const onPlay = () => { claimAudioPlayback(element); setPlaying(true); onActivePlayChange?.(true) }
    const onPause = () => { setPlaying(false); releaseAudioPlayback(element); onActivePlayChange?.(false) }
    const onTime = () => setTime(element.currentTime)
    const onMeta = () => setDuration(element.duration || 0)
    element.addEventListener('play', onPlay)
    element.addEventListener('pause', onPause)
    element.addEventListener('timeupdate', onTime)
    element.addEventListener('loadedmetadata', onMeta)
    return () => {
      element.removeEventListener('play', onPlay)
      element.removeEventListener('pause', onPause)
      element.removeEventListener('timeupdate', onTime)
      element.removeEventListener('loadedmetadata', onMeta)
      releaseAudioPlayback(element)
    }
  }, [onActivePlayChange])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    element.muted = muted
  }, [muted])

  useEffect(() => {
    if (active || !audioRef.current) return
    audioRef.current.pause()
    audioRef.current.currentTime = 0
    setTime(0)
  }, [active])

  const toggle = () => {
    const element = audioRef.current
    if (!element) return
    if (element.paused) {
      if (element.ended) element.currentTime = 0
      void element.play().catch(() => { /* autoplay blocked until user taps */ })
    } else {
      element.pause()
    }
  }

  const cover = book.cover ? imageUrl(book.cover) : ''
  const progress = duration ? Math.min(1, time / duration) : 0

  return (
    <section className={`sf-slide${active ? ' is-active' : ''}`} aria-label={book.title}>
      <div
        className={`sf-ambient${cover ? ' has-cover' : ''}`}
        style={cover ? { backgroundImage: `url("${cover}")` } : undefined}
        aria-hidden="true"
      />
      <div className="sf-veil" aria-hidden="true" />

      <div className="sf-stage">
        <div className="sf-index">{String(index + 1).padStart(2, '0')} · 有声故事书</div>
        <button
          type="button"
          className={`sf-cover${playing ? ' is-playing' : ''}`}
          onClick={toggle}
          aria-label={playing ? '暂停朗读' : '点击播放故事'}
        >
          {cover ? (
            <img src={cover} alt={book.title} />
          ) : (
            <span className="sf-cover-empty"><Icon name="book" size={42} /></span>
          )}
          <div className="sf-cover-glow" aria-hidden="true" />
          {!playing && (
            <span className="sf-cover-play"><Icon name="play" size={24} /></span>
          )}
          <div className="sf-cover-text" onClick={(event) => event.stopPropagation()}>
            <RisingNarration
              audioRef={audioRef}
              narration={book.narration}
              duration={duration}
              playing={playing && active}
            />
          </div>
        </button>
      </div>

      <div className="sf-rail">
        <span className="sf-avatar" title="我的书架">我</span>
        <button
          type="button"
          className={`sf-rail-btn${liked ? ' is-liked' : ''}`}
          aria-label={liked ? '取消点赞' : '点赞'}
          onClick={onToggleLike}
        >
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
            <path d="M12 20.5s-7.5-4.7-9.3-9C1.4 8 3.6 4.6 7.2 4.6c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.6 0 5.8 3.4 4.5 6.9-1.8 4.3-9.3 9-9.3 9Z"
              fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" />
          </svg>
          <small>{liked ? '已赞' : '点赞'}</small>
        </button>
        <button type="button" className="sf-rail-btn" aria-label="评论（即将开放）" onClick={onComment}>
          <svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M20 11.5a7.5 7.5 0 0 1-10.9 6.7L4 20l1.4-4.6A7.5 7.5 0 1 1 20 11.5Z" />
          </svg>
          <small>评论</small>
        </button>
        <button
          type="button"
          className={`sf-rail-btn${saved ? ' is-saved' : ''}`}
          aria-label={saved ? '取消收藏' : '收藏'}
          onClick={onToggleSave}
        >
          <Icon name="download" size={23} />
          <small>收藏</small>
        </button>
        <button type="button" className="sf-rail-btn" aria-label="分享（即将开放）" onClick={onShare}>
          <Icon name="share" size={23} />
          <small>分享</small>
        </button>
        <button type="button" className="sf-rail-btn" aria-label="下一本" onClick={onNext}>
          <span className="sf-next-arrow">↓</span>
          <small>下一个</small>
        </button>
      </div>

      <div className="sf-foot">
        <div className="sf-foot-copy">
          <strong>{book.title}</strong>
          <span>{book.voiceLabel} · {formatTime(duration)}</span>
        </div>
        <button type="button" className="sf-foot-play" onClick={toggle} aria-label={playing ? '暂停' : '播放'}>
          {playing ? '暂停' : '播放'}
        </button>
      </div>
      <div className="sf-progress" aria-hidden="true"><i style={{ width: `${progress * 100}%` }} /></div>

      <audio ref={audioRef} src={audioUrl(book.audio)} preload="metadata" />
    </section>
  )
}
