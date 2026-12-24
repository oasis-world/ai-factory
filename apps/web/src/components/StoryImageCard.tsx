import { useEffect, useRef, useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import { isBlankStoryImage, storyImageSrc } from '../lib/storyPage'
import { STORY_STYLES, storyStyleOf } from '../lib/storyStyles'
import { Icon } from './Icon'
import { StorySpinner } from './StoryLoader'
import { StoryProgressBar } from './StoryProgressBar'
import type {
  StoryPageImage, StoryProgress, StoryStyleImage, StoryStylePreset,
} from '../lib/storyTypes'

interface Props {
  index: number
  image: StoryPageImage
  caption?: string
  results: StoryStyleImage[]
  activeId: string
  busy: boolean
  progress: StoryProgress | null
  disabled: boolean
  onGenerate: (style: StoryStylePreset) => void
  onSelect: (image: StoryStyleImage) => void
  onDelete: () => void
  onInvalid: () => void
  onStop: () => void
}

/** One extracted web image: preview, style picker, delete and generated variations. */
export function StoryImageCard({
  index, image, caption, results, activeId, busy, progress, disabled,
  onGenerate, onSelect, onDelete, onInvalid, onStop,
}: Props) {
  const [styleId, setStyleId] = useState(STORY_STYLES[0].id)
  const [confirming, setConfirming] = useState(false)
  const deleteWrapRef = useRef<HTMLDivElement>(null)
  const style = storyStyleOf(styleId) ?? STORY_STYLES[0]
  const activeHere = results.some((item) => item.id === activeId)

  useEffect(() => {
    if (!confirming) return
    const onPointerDown = (event: PointerEvent) => {
      if (deleteWrapRef.current?.contains(event.target as Node)) return
      setConfirming(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirming(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [confirming])

  const goVideo = () => {
    document.getElementById('story-video')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <article className={`story-img-card${busy ? ' is-busy' : ''}`}>
      <div className="story-img-head">
        <span className="story-img-index">#{index + 1}</span>
        <span className="story-img-alt" title={image.alt || image.src}>
          {image.alt || '网页图片'}
        </span>
        <div className="story-img-delete-wrap" ref={deleteWrapRef}>
          <button
            type="button"
            className={`story-img-delete${confirming ? ' is-open' : ''}`}
            aria-label={`删除图片 ${index + 1}`}
            title="删除这张图片"
            aria-haspopup="dialog"
            aria-expanded={confirming}
            disabled={busy}
            onClick={() => setConfirming((value) => !value)}
          >
            <Icon name="trash" size={13} />
          </button>
          {confirming && (
            <div className="story-img-confirm" role="dialog" aria-label={`确认删除图片 ${index + 1}`}>
              <span>删除这张图片？</span>
              <div className="story-img-confirm-actions">
                <button
                  type="button"
                  className="story-confirm-btn cancel"
                  onClick={() => setConfirming(false)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="story-confirm-btn danger"
                  onClick={() => {
                    setConfirming(false)
                    onDelete()
                  }}
                >
                  删除
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      <figure className="story-img-frame">
        <img
          src={storyImageSrc(image.src)}
          alt={image.alt || `网页图片 ${index + 1}`}
          loading="lazy"
          onLoad={(event) => {
            if (isBlankStoryImage(event.currentTarget)) onInvalid()
          }}
          onError={onInvalid}
        />
      </figure>
      {caption && <p className="story-img-caption">{caption}</p>}

      <div className="story-style-row">
        <select
          className="story-select"
          aria-label={`图片 ${index + 1} 的风格`}
          value={styleId}
          disabled={disabled}
          onChange={(event) => setStyleId(event.target.value)}
        >
          {STORY_STYLES.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
        <button
          type="button"
          className="story-btn small primary"
          disabled={disabled}
          onClick={() => onGenerate(style)}
        >
          {busy && <StorySpinner size={12} light />}
          {busy ? '生成中…' : results.length ? '再生成一张' : '生成风格图'}
        </button>
      </div>

      {busy && (
        <StoryProgressBar label={`正在生成「${style.label}」风格图…`} progress={progress} onStop={onStop} />
      )}

      {results.length > 0 && (
        <>
          <div className="story-results" aria-label={`图片 ${index + 1} 的风格图`}>
            {results.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`story-result${item.id === activeId ? ' is-active' : ''}`}
                title="点击设为视频素材"
                onClick={() => onSelect(item)}
              >
                <img src={imageUrl(item.image)} alt={`${item.styleLabel} 风格图`} loading="lazy" />
                <span>{item.styleLabel}</span>
                {item.id === activeId && <i>已选</i>}
              </button>
            ))}
          </div>
          {activeHere && (
            <button type="button" className="story-next-link" onClick={goVideo}>
              用这张风格图生成视频 <Icon name="arrow" size={13} />
            </button>
          )}
        </>
      )}
    </article>
  )
}
