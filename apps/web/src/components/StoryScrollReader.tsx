import { useRef } from 'react'
import { audioUrl } from '../lib/comfyAudio'
import { imageUrl } from '../lib/comfyClient'
import { formatTime } from '../lib/storyBookExport'
import { versionVoiceName } from '../lib/storyAudioVersions'
import type { ComfyOutputImage } from '../lib/comfyTypes'
import type { StoryAudioVersion } from '../lib/storyTypes'
import { STORY_READER_SPEEDS, useStoryReaderAudio } from '../lib/useStoryReaderAudio'
import { useConfirmPopover } from '../lib/useConfirmPopover'
import { ConfirmPopover } from './ConfirmPopover'
import { Icon } from './Icon'
import { RisingNarration } from './RisingNarration'

interface Props {
  title: string
  versions: StoryAudioVersion[]
  activeId: string
  onSelectVersion: (id: string) => void
  onDeleteVersion?: (id: string) => void
  onRateVersion?: (id: string, rating: number | undefined) => void
  cover?: ComfyOutputImage | null
}

/** Distraction-free storybook: blurred cover ambience + language versions + rising text. */
export function StoryScrollReader({
  title, versions, activeId, onSelectVersion, onDeleteVersion, onRateVersion, cover,
}: Props) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const confirm = useConfirmPopover()
  const active = versions.find((item) => item.id === activeId) ?? versions[0]
  const {
    playing, time, duration, speed, volume, muted,
    setSpeedIndex, setVolume, setMuted, toggle, seek,
  } = useStoryReaderAudio(audioRef, active?.id ?? '')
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
              <div className="story-reader-lang-item" key={version.id}>
                <button
                  type="button"
                  className={`story-reader-lang${version.id === active.id ? ' is-active' : ''}`}
                  aria-pressed={version.id === active.id}
                  title={version.voiceLabel}
                  onClick={() => onSelectVersion(version.id)}
                >
                  {versionVoiceName(version)}
                  {version.rating ? <b className="story-reader-lang-rate">★{version.rating}</b> : null}
                </button>
                {onDeleteVersion && (
                  <button
                    type="button"
                    className="story-reader-lang-del confirm-trigger"
                    aria-label={`删除${versionVoiceName(version)}音色`}
                    title="删除这个音色版本"
                    onClick={(event) => confirm.toggle(event, version.id)}
                  >
                    <Icon name="close" size={10} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <h3>{title}</h3>
        <small>
          朗读 · {active.voiceLabel}
          {active.audioFormat ? ` · ${active.audioFormat}` : ''}
        </small>
        {active.narrationOptions && (
          <div className="story-reader-options" aria-label="这条配音的参数">
            {active.narrationOptions.engineLabel && (
              <span>长文工程引擎：{active.narrationOptions.engineLabel}</span>
            )}
            {active.narrationOptions.chunkLabel && (
              <span>每段字数：{active.narrationOptions.chunkLabel}</span>
            )}
            {active.narrationOptions.speedLabel && (
              <span>朗读节奏：{active.narrationOptions.speedLabel}</span>
            )}
          </div>
        )}
        {onRateVersion && (
          <div className="story-reader-rating" role="group" aria-label="给这条配音打分">
            <span>打分</span>
            {[1, 2, 3, 4, 5].map((score) => (
              <button
                type="button"
                key={score}
                className={`story-reader-star${(active.rating ?? 0) >= score ? ' is-on' : ''}`}
                aria-label={`打 ${score} 分`}
                aria-pressed={(active.rating ?? 0) === score}
                title={active.rating === score ? '点击取消打分' : `打 ${score} 分`}
                onClick={() => onRateVersion(active.id, active.rating === score ? undefined : score)}
              >
                ★
              </button>
            ))}
            <em>{active.rating ? `${active.rating} / 5` : '未打分'}</em>
          </div>
        )}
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
          onClick={() => setSpeedIndex((index) => (index + 1) % STORY_READER_SPEEDS.length)}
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
      <ConfirmPopover
        state={confirm.confirm}
        message="删除这个音色版本？"
        onCancel={confirm.close}
        onConfirm={(id) => { confirm.close(); onDeleteVersion?.(id) }}
      />
    </div>
  )
}
