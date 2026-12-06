import { useEffect, useState } from 'react'
import { composePage, isComposedFresh } from '../lib/comicDeliver'
import type { ComicComposedPage, ComicPage, ComicProject } from '../lib/comicStore'
import { ImageLightbox } from './ImageLightbox'

interface Props {
  project: ComicProject
  page: ComicPage
  composed?: ComicComposedPage
  /** Page number drawn as a circle inside the thumbnail. */
  pageBadge?: number
  /** Placeholder label while the page has no composed image yet. */
  pendingText?: string
  /** Adds a hover "re-edit" button that opens the editing flow. */
  onEdit?: () => void
}

/** Composed-page thumbnail; click to open the full-size lightbox. */
export function PagePreview({
  project, page, composed, pageBadge, pendingText, onEdit,
}: Props) {
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState(false)
  useEffect(() => {
    let cancelled = false
    const task = composed && isComposedFresh(project, composed)
      ? composePage(project, page, 420)
      : Promise.resolve({ dataUrl: '' })
    void task
      .then((result) => { if (!cancelled) setUrl(result.dataUrl) })
      .catch(() => { if (!cancelled) setUrl('') })
    return () => { cancelled = true }
  }, [project, page, composed])

  const editButton = onEdit && (
    <button type="button" className="page-thumb-edit" onClick={onEdit}>重新编辑</button>
  )

  if (!url) {
    if (!pendingText) return <div className="deliver-page-empty">尚未生成预览</div>
    return (
      <div className="page-thumb-wrap">
        <div className="deliver-page-zoom page-thumb-pending">
          <span>＋ {pendingText}</span>
          {pageBadge != null && <span className="page-thumb-badge">{pageBadge}</span>}
        </div>
        {editButton}
      </div>
    )
  }
  return (
    <>
      <div className="page-thumb-wrap">
        <button
          type="button"
          className="deliver-page-zoom"
          title="点击放大查看这一页"
          aria-label={`放大第 ${page.index} 页`}
          onClick={() => setPreview(true)}
        >
          <img className="deliver-page-image" src={url} alt={`第 ${page.index} 页合成预览`} />
          {pageBadge != null && <span className="page-thumb-badge">{pageBadge}</span>}
        </button>
        {editButton}
      </div>
      {preview && (
        <ImageLightbox
          url={url}
          alt={`第 ${page.index} 页合成预览`}
          onClose={() => setPreview(false)}
        />
      )}
    </>
  )
}
