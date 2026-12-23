import { useEffect, useState } from 'react'
import { imageUrl } from '../lib/comfyClient'
import { isPlayableVideo } from '../lib/comfyVideo'
import { getVideoBlob } from '../lib/videoBlobStore'
import type { ComicVideo } from '../lib/comicVideoTypes'
import { Icon } from './Icon'

interface Props {
  video: ComicVideo
}

interface BlobSource { key: string; url: string }

/** The clip: native player for mp4/webm, <img> for animated files. Uploaded
 *  replacements resolve their IndexedDB blob to an object URL on mount. */
export function ComicVideoPlayer({ video }: Props) {
  const primary = video.videos[0]
  const blobKey = primary?.blobKey
  const [blobSource, setBlobSource] = useState<BlobSource | null>(null)

  useEffect(() => {
    if (!blobKey) return
    let gone = false
    let createdUrl = ''
    void getVideoBlob(blobKey).then((blob) => {
      if (blob && !gone) {
        createdUrl = URL.createObjectURL(blob)
        setBlobSource({ key: blobKey, url: createdUrl })
      }
    })
    return () => { gone = true; if (createdUrl) URL.revokeObjectURL(createdUrl) }
  }, [blobKey])

  if (!primary) return null
  const fromBlob = blobKey && blobSource?.key === blobKey ? blobSource.url : ''
  const src = fromBlob || (primary.blobKey ? '' : imageUrl(primary))
  const playable = isPlayableVideo(primary.filename)
  const uploaded = video.workflowName === '本地上传'
  return (
    <figure className="video-result">
      <div className="video-frame">
        {!src ? (
          <span className="render-image-empty">本地视频加载中…</span>
        ) : playable ? (
          <video src={src} controls playsInline loop preload="metadata" />
        ) : (
          <img src={src} alt="生成的动画" loading="lazy" />
        )}
        <span className="render-image-duration">
          {uploaded ? '本地上传' : `${(video.durationMs / 1000).toFixed(1)}s`}
        </span>
        {src && (
          <a
            className="video-download-btn" href={src} download={primary.filename}
            title="下载视频" aria-label="下载视频"
          >
            <Icon name="download" size={16} />
          </a>
        )}
      </div>
    </figure>
  )
}
