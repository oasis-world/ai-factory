import { forwardRef, useImperativeHandle, useRef, type RefObject } from 'react'
import { coverUrl } from '../lib/storyCoverVariant'
import { versionVoiceName } from '../lib/storyAudioVersions'
import { formatTime } from '../lib/storyBookExport'
import type { StoryFeedBook } from '../lib/storyFeedTypes'
import { useStoryFeedScrub } from '../lib/useStoryFeedScrub'
import { Icon } from './Icon'
import { RisingNarration } from './RisingNarration'
import { StoryFeedMobileBar } from './StoryFeedMobileBar'
import { StoryFeedRail } from './StoryFeedRail'

export type { StoryFeedBook }

interface Props {
  book: StoryFeedBook
  active: boolean
  playing: boolean
  time: number
  duration: number
  audioRef: RefObject<HTMLAudioElement | null>
  onToggle: () => void
  onSeek: (ratio: number) => void
  onPrepareVersionSwitch: (id: string) => boolean
  autoNext: boolean
  onToggleAutoNext: () => void
  liked: boolean
  saved: boolean
  followed: boolean
  onToggleFollow: () => void
  activeVersionId: string
  onSelectVersion: (id: string) => void
  onToggleLike: () => void
  onToggleSave: () => void
  onComment: () => void
  onShare: () => void
  onPrev: () => void
  onNext: () => void
}

export interface StoryFeedSlideHandle {
  toggle: () => void
}

/** One full-screen TapTap-style storybook slide: cover, rising text, social actions. */
export const StoryFeedSlide = forwardRef<StoryFeedSlideHandle, Props>(function StoryFeedSlide({
  book, active, playing, time, duration, audioRef, onToggle, onSeek, onPrepareVersionSwitch,
  autoNext, onToggleAutoNext, liked, saved, followed, onToggleFollow, activeVersionId, onSelectVersion,
  onToggleLike, onToggleSave, onComment, onShare, onPrev, onNext,
}, ref) {
  const version = book.versions.find((item) => item.id === activeVersionId) ?? book.versions[0]
  const scrubZoneRef = useRef<HTMLDivElement>(null)
  const scrubbing = useStoryFeedScrub(scrubZoneRef, duration, time, onSeek, onToggle)
  useImperativeHandle(ref, () => ({ toggle: onToggle }), [onToggle])

  const handleSelectVersion = (id: string) => {
    if (onPrepareVersionSwitch(id)) onSelectVersion(id)
  }
  const cover = book.cover ? coverUrl(book.cover) : ''
  const progress = duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0
  const paused = active && !playing
  const showProgress = scrubbing || paused

  return (
    <section className={`sf-slide${active ? ' is-active' : ''}${paused ? ' is-paused' : ''}`} aria-label={book.title}>
      <div
        className={`sf-ambient${cover ? ' has-cover' : ''}`}
        style={cover ? { backgroundImage: `url("${cover}")` } : undefined}
        aria-hidden="true"
      />
      <div className="sf-veil" aria-hidden="true" />

      <div className="sf-stage">
        <div className="sf-mobile-head">
          <div className="sf-mobile-title">{book.title}</div>
          <div className="sf-mobile-head-meta">
            {book.siteName && <span>{book.siteName}</span>}
            <a href={book.url} target="_blank" rel="noreferrer">原文链接</a>
          </div>
          <div className="sf-index">选择音色</div>
          <div className="sf-langs" role="group" aria-label="选择音色">
            {book.versions.map((item) => (
              <button type="button" key={item.id}
                className={`sf-lang${item.id === version.id ? ' is-active' : ''}`}
                aria-pressed={item.id === version.id} title={item.voiceLabel}
                onClick={() => handleSelectVersion(item.id)}>
                {versionVoiceName(item)}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className={`sf-cover${playing && active ? ' is-playing' : ''}`}
          onClick={onToggle}
          aria-label={playing && active ? '暂停朗读' : '点击播放故事'}
        >
          {cover ? (
            <img src={cover} alt={book.title} />
          ) : (
            <span className="sf-cover-empty"><Icon name="book" size={42} /></span>
          )}
          <div className="sf-cover-glow" aria-hidden="true" />
          <div className="sf-cover-text">
            <RisingNarration
              audioRef={audioRef}
              narration={version.text}
              duration={active ? duration : 0}
              playing={playing && active}
            />
          </div>
        </button>
      </div>

      <button
        type="button"
        className="sf-center-play"
        onClick={onToggle}
        aria-label="继续播放"
        tabIndex={paused ? 0 : -1}
      >
        <svg viewBox="0 0 24 24" width="44" height="44" fill="currentColor" aria-hidden="true">
          <path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2Z" />
        </svg>
        <span className="sf-center-play-tip">点击继续播放</span>
      </button>

      <StoryFeedRail
        url={book.url}
        liked={liked}
        saved={saved}
        autoNext={autoNext}
        onToggleAutoNext={onToggleAutoNext}
        onToggleLike={onToggleLike}
        onComment={onComment}
        onToggleSave={onToggleSave}
        onShare={onShare}
        onPrev={onPrev}
        onNext={onNext}
      />

      <div className="sf-foot">
        <div className="sf-foot-copy">
          <strong>{book.title}</strong>
          <span className="sf-source">
            {book.siteName && <em>{book.siteName}</em>}
            {book.siteName && (
              <button
                type="button"
                className={`sf-foot-follow${followed ? ' is-followed' : ''}`}
                aria-pressed={followed}
                onClick={onToggleFollow}
              >
                {followed ? '已关注' : '+ 关注'}
              </button>
            )}
            <a href={book.url} target="_blank" rel="noreferrer">原文链接</a>
          </span>
        </div>
        <button type="button" className="sf-foot-play" onClick={onToggle} aria-label={playing ? '暂停' : '播放'}>
          {playing ? '暂停' : '播放'}
        </button>
      </div>
      <StoryFeedMobileBar
        url={book.url}
        siteName={book.siteName}
        followed={followed}
        liked={liked}
        saved={saved}
        autoNext={autoNext}
        onToggleFollow={onToggleFollow}
        onToggleLike={onToggleLike}
        onComment={onComment}
        onToggleSave={onToggleSave}
        onShare={onShare}
        onToggleAutoNext={onToggleAutoNext}
      />
      <div className="sf-scrub-zone" ref={scrubZoneRef} aria-hidden="true" />
      <div
        className={`sf-progress${scrubbing ? ' is-scrubbing' : ''}${showProgress ? ' is-visible' : ''}`}
      >
        <div className="sf-time" aria-label="播放时间">
          {formatTime(active ? time : 0)} / {formatTime(active ? duration : 0)}
        </div>
        <input
          type="range"
          min={0}
          max={1000}
          value={active && duration ? Math.round((time / duration) * 1000) : 0}
          aria-label="播放进度"
          style={{ background: `linear-gradient(to right, #6ed3b4 0%, #6ed3b4 ${progress * 100}%, rgba(255,255,255,.14) ${progress * 100}%, rgba(255,255,255,.14) 100%)` }}
          onChange={(event) => onSeek(Number(event.target.value) / 1000)}
        />
      </div>
    </section>
  )
})
