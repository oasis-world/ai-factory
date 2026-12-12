import { useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import type { ComicRenderImage } from '../lib/comicStore'
import { getCachedImage } from '../lib/imageCache'
import type { RenderProgress as ProgressState } from '../lib/useComicS4'
import { ImageLightbox } from './ImageLightbox'
import { LocalImageUploadButton } from './LocalImageUploadButton'
import { RenderProgress } from './RenderProgress'

interface Props {
  image: ComicRenderImage
  label: string
  busy: boolean
  error: string
  rendering: boolean
  online: boolean
  progress: ProgressState | null
  operationLabel: string
  onStop: () => void
  onApprove: () => void
  onRegenerate: () => void
  onUploadLocal: (file: File) => void
  uploading: boolean
}

/** One generated page image: flat, reviewable and regenerable. */
export function ComicRenderImageCard({
  image, label, busy, error, rendering, online, progress, operationLabel,
  onStop, onApprove, onRegenerate, onUploadLocal, uploading,
}: Props) {
  const [preview, setPreview] = useState(false)
  const approved = image.status === 'approved'
  const primary = image.images[0]
  const uploaded = Boolean(primary?.dataUrl)
  const remote = primary ? imageUrl(primary) : ''
  const cached = primary ? getCachedImage(primary) : undefined
  const [remoteFailed, setRemoteFailed] = useState(false)
  // Prefer the live ComfyUI file; fall back to the local data URL when offline.
  const usingCache = cached ? (!online || remoteFailed) : false
  const src = usingCache && cached ? cached : remote
  const onImageError = () => {
    if (cached && !remoteFailed) setRemoteFailed(true)
  }

  return (
    <li className="render-image-item">
      <div className="render-image-meta">
        <span className={`pill status-${approved ? 'approved' : 'review'}`}>
          {approved ? '已通过' : '待审核'}
        </span>
        <span className="render-image-meta-text">
          v{image.version} · {uploaded ? '本地上传' : `${(image.durationMs / 1000).toFixed(1)}s`} · {image.images.length} 张{usingCache ? ' · 离线缓存' : ''}
        </span>
      </div>

      <div className="render-image-frame">
        {src ? (
          <button
            type="button"
            className="render-image-zoom"
            aria-label={`放大查看${label}`}
            title="点击放大查看原图"
            onClick={() => setPreview(true)}
          >
            <img src={src} alt={uploaded ? `${label}（本地上传）` : `${label} 的生成结果`} loading="lazy" onError={onImageError} />
          </button>
        ) : (
          <span className="render-image-empty">没有可用的图片文件</span>
        )}
      </div>
      <div className="render-image-actions">
        <button type="button" className="btn small ghost" disabled={busy} onClick={onRegenerate}>
          重新生成
        </button>
        <LocalImageUploadButton
          label={uploading ? '处理中…' : '上传替换'}
          ghost
          disabled={busy || uploading}
          onFile={onUploadLocal}
        />
        <button type="button" className="btn small" disabled={busy || approved} onClick={onApprove}>
          通过
        </button>
      </div>
      {rendering && progress && (
        <RenderProgress label={operationLabel} progress={progress} onStop={onStop} />
      )}
      {error && <p className="comic-error-inline">{error}</p>}
      {preview && src && (
        <ImageLightbox
          url={src}
          alt={`${label} 的生成结果`}
          onClose={() => setPreview(false)}
        />
      )}
    </li>
  )
}
