import { coverImageFor, coverUrl, useDesktopScreen } from '../lib/storyCoverVariant'
import type { StoryCoverImage } from '../lib/storyCoverPrompt'
import { Icon } from './Icon'

interface Props {
  cover: StoryCoverImage
  candidates: StoryCoverImage[]
  onSelect: (item: StoryCoverImage) => void
}

/** Selected cover preview plus switchable candidate thumbnails. */
export function StoryCoverResult({ cover, candidates, onSelect }: Props) {
  const preview = coverImageFor(cover, useDesktopScreen())
  return (
    <div className="story-cover-result">
      <figure className="story-cover-frame">
        {preview && <img src={coverUrl(preview)} alt={`封面 · ${cover.idea}`} />}
      </figure>
      <div className="story-cover-meta">
        <span className="story-cover-badge"><Icon name="check" size={12} /> 已选封面</span>
        <span>手机 720×1280 · 电脑 1920×1080 · {cover.styleLabel} · 按屏幕自动切换</span>
      </div>
      {candidates.length > 1 && (
        <div className="story-cover-candidates" role="group" aria-label="切换候选封面">
          {candidates.map((item, index) => (
            <button
              key={item.id}
              type="button"
              className={`story-cover-thumb${cover.id === item.id ? ' is-active' : ''}`}
              aria-label={`使用第 ${candidates.length - index} 张封面`}
              onClick={() => onSelect(item)}
            >
              <img src={coverUrl(item.image)} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
