import { useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import type { ComicRenderImage } from '../lib/comicStore'
import type { RenderProgress as ProgressState } from '../lib/useComicS4'
import { Icon } from './Icon'
import { ImageLightbox } from './ImageLightbox'
import { RenderProgress } from './RenderProgress'

interface Props {
  image: ComicRenderImage
  label: string
  busy: boolean
  rendering: boolean
  error: string
  progress: ProgressState | null
  operationLabel: string
  onStop: () => void
  onApprove: () => void
  onRegenerate: () => void
}

/** One generated panel image: collapsible, reviewable and regenerable. */
export function ComicRenderImageCard({
  image, label, busy, rendering, error, progress, operationLabel,
  onStop, onApprove, onRegenerate,
}: Props) {
  const [expanded, setExpanded] = useState(true)
  const [preview, setPreview] = useState(false)
  const approved = image.status === 'approved'
  const primary = image.images[0]
  const url = primary ? imageUrl(primary) : ''

  return (
    <li className={`render-image-item${expanded ? '' : ' is-collapsed'}`}>
      <div className="render-image-head">
        <button
          type="button"
          className="prompt-collapse"
          aria-expanded={expanded}
          aria-label={expanded ? `收起${label}` : `展开${label}`}
          onClick={() => setExpanded((value) => !value)}
        >
          <span className={`collapse-arrow${expanded ? '' : ' collapsed'}`}>
            <Icon name="arrow" size={16} />
          </span>
        </button>
        <strong>{label}</strong>
        <span className="segment-meta">
          v{image.version} · {(image.durationMs / 1000).toFixed(1)}s · {image.images.length} 张
        </span>
        <span className={`pill status-${approved ? 'done' : 'review'}`}>
          {approved ? '已通过' : '待审核'}
        </span>
      </div>

      {expanded && (
        <>
          <div className="render-image-frame">
            {url ? (
              <button
                type="button"
                className="render-image-zoom"
                aria-label={`放大查看${label}`}
                title="点击放大查看原图"
                onClick={() => setPreview(true)}
              >
                <img src={url} alt={`${label} 的生成结果`} loading="lazy" />
              </button>
            ) : (
              <span className="render-image-empty">没有可用的图片文件</span>
            )}
          </div>
          <div className="render-image-actions">
            <button type="button" className="btn small ghost" disabled={busy} onClick={onRegenerate}>
              重新生成
            </button>
            <button type="button" className="btn small" disabled={busy || approved} onClick={onApprove}>
              通过
            </button>
          </div>
          {error && <p className="comic-error-inline">{error}</p>}
          {rendering && progress && (
            <RenderProgress
              compact label={operationLabel} progress={progress} onStop={onStop}
            />
          )}
          <details className="render-prompt-detail">
            <summary>使用的提示词</summary>
            <pre>{image.prompt || '（无提示词）'}</pre>
            {image.negativePrompt && <p>负面词：{image.negativePrompt}</p>}
          </details>
          {preview && url && (
            <ImageLightbox
              url={url}
              alt={`${label} 的生成结果`}
              onClose={() => setPreview(false)}
            />
          )}
        </>
      )}
    </li>
  )
}
